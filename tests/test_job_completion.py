import json
import os
from pathlib import Path
import signal
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest

SCRIPTS = Path(__file__).resolve().parents[1] / "scripts"
THREAD = "11111111-1111-4111-8111-111111111111"


class CompletionTests(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.tmp = Path(directory.name)
        self.calls = self.tmp / "calls"
        fake = self.tmp / "codex"
        fake.write_text(
            "#!" + sys.executable + "\nimport json, os, sys\n"
            "with open(os.environ['CALLS'], 'a') as out: print(json.dumps(sys.argv[1:]), file=out)\n"
            "if os.environ.get('REJECT_WORKER'):\n"
            "    print('direct app-server input is not allowed for multi-agent v2 sub-agents (code -32600)', file=sys.stderr)\n"
            "    sys.exit(1)\n"
            "if os.environ.get('WARN'): print('warning: failed to resume')\n"
        )
        fake.chmod(0o755)
        self.env = dict(os.environ, PATH=str(self.tmp) + os.pathsep + os.environ["PATH"],
                        CODEX_THREAD_ID=THREAD, CALLS=str(self.calls))
        self.env.pop("WARN", None)

    def verify_notice(self, expected):
        calls = [json.loads(line) for line in self.calls.read_text().splitlines()]
        self.assertEqual(len(calls), 1)
        args, = calls
        self.assertEqual(args[:4], ["queue", "--thread", THREAD, "--message"])
        self.assertEqual(args[5:], ["--resume"])
        self.assertIn(expected, args[4])

    def notice(self, **extra):
        return subprocess.run([sys.executable, str(SCRIPTS / "codex-job-completion.py"),
                               "notify", "--job", "demo", "--exit-code", "7"],
                              env=self.env | extra, capture_output=True, text=True, timeout=10)

    def test_callback_records_failure_and_targets_origin_thread(self):
        self.assertEqual(self.notice().returncode, 0)
        self.verify_notice("exit 7")

    def test_invalid_thread_never_queues(self):
        self.assertNotEqual(self.notice(CODEX_THREAD_ID="").returncode, 0)
        self.assertFalse(self.calls.exists())

    def test_refused_worker_queue_names_the_terminal_owner_recovery(self):
        result = self.notice(REJECT_WORKER="1")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("reap the original terminal in its owning worker", result.stderr)
        self.verify_notice("exit 7")

    def test_resume_warning_is_reported_and_never_retried(self):
        result = self.notice(WARN="1")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("uncertain", result.stderr)
        self.verify_notice("exit 7")

    def test_wrapper_preserves_exit_status_even_if_delivery_fails(self):
        for code in (0, 7):
            with self.subTest(code=code):
                result = subprocess.run(["/bin/sh", str(SCRIPTS / "codex-run-notify.sh"), "sample", "--",
                                         sys.executable, "-c", "import sys; print(sys.argv[1]); sys.exit("+str(code)+")",
                                         'one argument with $ and spaces'], env=self.env | {"WARN":"1"},
                                        capture_output=True,text=True,timeout=10)
                self.assertEqual(result.returncode,code)
                self.assertEqual(result.stdout.strip(),'one argument with $ and spaces')
                self.assertIn("uncertain",result.stderr)
                self.verify_notice("exit "+str(code))
                self.calls.unlink()

    def test_waiting_job_is_silent_until_its_owner_receives_the_exit(self):
        import select
        child = "import sys; print('ready', flush=True); sys.stdin.readline(); sys.exit(7)"
        with subprocess.Popen(
            ["/bin/sh", str(SCRIPTS / "codex-run-notify.sh"), "owner job", "--",
             sys.executable, "-c", child],
            env=self.env, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
            stderr=subprocess.PIPE, text=True,
        ) as wrapper:
            try:
                self.assertTrue(select.select([wrapper.stdout], [], [], 5)[0])
                self.assertEqual(wrapper.stdout.readline(), "ready\n")
                self.assertTrue(select.select([wrapper.stderr], [], [], 1)[0], "no owner at launch")
                self.assertIn(f"Completion target: {THREAD}", wrapper.stderr.readline())
                self.assertFalse(self.calls.exists())
                _, errors = wrapper.communicate(input="finish\n", timeout=5)
                self.assertEqual(wrapper.returncode, 7, errors)
                self.verify_notice("exit 7")
            finally:
                if wrapper.poll() is None:
                    wrapper.stdin.close()
                    wrapper.wait(timeout=5)

    def test_checked_launch_binds_the_expected_terminal_owner(self):
        other = "22222222-2222-4222-8222-222222222222"
        for expected, actual, starts in [(THREAD, THREAD, True), (other, THREAD, False),
                                         (THREAD, "", False), ("", THREAD, False)]:
            with self.subTest(expected=expected, actual=actual):
                marker = self.tmp / "started"
                result = subprocess.run(
                    ["/bin/sh", str(SCRIPTS / "codex-run-notify.sh"), "--expect-thread",
                     expected, "owner job", "--", "/bin/sh", "-c", 'touch "$1"; exit 7', "sh", str(marker)],
                    env=self.env | {"CODEX_THREAD_ID": actual}, capture_output=True, text=True, timeout=5,
                )
                self.assertEqual(marker.exists(), starts)
                self.assertEqual(result.returncode, 7 if starts else 2)
                if starts:
                    self.verify_notice("exit 7")
                    marker.unlink()
                    self.calls.unlink()
                else:
                    self.assertFalse(self.calls.exists())

    def test_delivery_diagnostic_cannot_replace_job_status(self):
        result = subprocess.run(
            ["/bin/sh", "-c", 'exec 2>&-; exec "$@"', "sh",
             str(SCRIPTS / "codex-run-notify.sh"), "example", "--",
             "/bin/sh", "-c", "exit 7"],
            env=self.env | {"CODEX_THREAD_ID": ""}, timeout=10,
        )
        self.assertEqual(result.returncode, 7)
        self.assertFalse(self.calls.exists())

    @unittest.skipUnless(sys.platform == "darwin", "macOS process event")
    def test_attached_watch_notifies_once_for_all_exit_kinds(self):
        import select
        for outcome in (0, 7, "signal"):
            with self.subTest(outcome=outcome), subprocess.Popen(
                [sys.executable, "-c", "import sys; print(1, flush=True); sys.stdin.read(); sys.exit(int(sys.argv[1]))",str(0 if outcome == "signal" else outcome)],
                stdin=subprocess.PIPE, stdout=subprocess.PIPE) as job:
                self.assertTrue(select.select([job.stdout], [], [], 5)[0])
                self.assertEqual(job.stdout.readline(), b"1\n")
                cmd = subprocess.check_output(["/bin/ps","-ww","-p",str(job.pid),"-o","command="],text=True).strip()
                argv = [sys.executable,str(SCRIPTS / "codex-job-completion.py"),"watch","--job","original terminal 44",
                        "--thread", THREAD, "--pid",str(job.pid),"--expect-command",cmd]
                with subprocess.Popen(argv, env=self.env | {"CODEX_THREAD_ID": "22222222-2222-4222-8222-222222222222"},stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True) as watch:
                    try:
                        self.assertTrue(select.select([watch.stdout],[],[],5)[0], "watch failed to arm")
                        armed = watch.stdout.readline()
                        if not armed:
                            self.fail(watch.stderr.read())
                        self.assertIn("Armed", armed)
                        if outcome=="signal":
                            job.send_signal(signal.SIGTERM)
                        job.stdin.close()
                        job.wait(timeout=5)
                        _, err=watch.communicate(timeout=5)
                        self.assertEqual(watch.returncode,0,err)
                    finally:
                        if watch.poll() is None: watch.kill()
                self.verify_notice("original terminal 44")
                self.calls.unlink()

    @unittest.skipUnless(sys.platform == "darwin", "macOS process identity")
    def test_refuses_wrong_process(self):
        result = subprocess.run([sys.executable,str(SCRIPTS / "codex-job-completion.py"),"watch","--job","demo",
                                 "--thread", THREAD, "--pid",str(os.getpid()),"--expect-command","a different command"],
                                env=self.env,capture_output=True,text=True,timeout=5)
        self.assertNotEqual(result.returncode,0)
        self.assertFalse(self.calls.exists())


if __name__ == "__main__":
    unittest.main()
