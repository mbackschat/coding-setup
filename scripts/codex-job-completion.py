#!/usr/bin/env python3
"""Queue one completion notice for the Codex thread that owns a job."""
import argparse
from contextlib import closing
import os
import select
import shutil
import subprocess
import sys
from uuid import UUID


def process_identity(pid):
    result = subprocess.run(
        ["/bin/ps", "-ww", "-p", str(pid), "-o", "lstart=", "-o", "command="],
        env={**os.environ, "LC_ALL": "C"}, capture_output=True, text=True, check=False,
    )
    if result.returncode == 1 and not result.stdout.strip() and not result.stderr.strip():
        return None
    result.check_returncode()
    fields = result.stdout.strip().split(None, 5)
    if len(fields) != 6:
        raise ValueError("could not read process start time and command")
    return fields[:5], fields[5]


def wait_for_job(pid, expected_command):
    if sys.platform != "darwin":
        raise ValueError("watch requires macOS; use the job's completion hook on this platform")
    before = process_identity(pid)
    if before is None or before[1] != expected_command:
        raise ValueError("original command is absent or differs; inspect its terminal")
    with closing(select.kqueue()) as events:
        subscription = select.kevent(pid, filter=select.KQ_FILTER_PROC,
                                     flags=select.KQ_EV_ADD | select.KQ_EV_ONESHOT,
                                     fflags=select.KQ_NOTE_EXIT)
        try:
            events.control([subscription], 0, 0)
        except ProcessLookupError:
            # The observed job exited between the identity check and registration.
            return
        after = process_identity(pid)
        if after is not None and after != before:
            raise ValueError("process identity changed during registration; inspect its terminal")
        print(f"Armed one-shot exit notification for PID {pid}.", flush=True)
        event, = events.control([], 1, None)
        if (event.ident != pid or event.filter != select.KQ_FILTER_PROC
                or not event.fflags & select.KQ_NOTE_EXIT or event.flags & select.KQ_EV_ERROR):
            raise RuntimeError("unexpected process event; inspect the original terminal")


def notify(thread, message):
    command = ["codex", "queue", "--thread", thread, "--message", message, "--resume"]
    try:
        result = subprocess.run(command, capture_output=True, text=True, timeout=30)
    except subprocess.TimeoutExpired as error:
        raise RuntimeError("delivery uncertain after timeout; check the thread before retrying") from error
    if result.returncode or result.stderr.strip() or "warning" in result.stdout.lower():
        detail = (result.stderr.strip() or result.stdout.strip() or f"exit {result.returncode}")
        if result.returncode and "direct app-server input is not allowed for multi-agent v2 sub-agents" in detail:
            raise RuntimeError("subagent queue refused; reap the original terminal in its owning worker "
                               "and return the result through agent completion")
        raise RuntimeError(f"delivery uncertain; check the thread before retrying ({detail})")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_subparsers(dest="mode", required=True)
    prepare = modes.add_parser("prepare", help="identify the completion target before launching a command")
    prepare.add_argument("--expect-thread", help="require the launcher to own this thread UUID")
    prepare.set_defaults(thread=os.environ.get("CODEX_THREAD_ID"))
    callback = modes.add_parser("notify", help="send the outcome from a finished job's callback")
    callback.add_argument("--exit-code", type=int, required=True)
    watch = modes.add_parser("watch", help="wait for an existing macOS process to exit")
    watch.add_argument("--pid", type=int, required=True)
    watch.add_argument("--expect-command", required=True, help="exact command from ps -ww -o command=")
    watch.add_argument("--thread", required=True, help="UUID recorded at the original launch")
    callback.add_argument("--thread", default=os.environ.get("CODEX_THREAD_ID"), help="owning Codex thread UUID")
    for sub in (watch, callback):
        sub.add_argument("--job", required=True, help="short job label or original terminal reference")
    args = parser.parse_args()
    if not args.thread:
        parser.error("supply --thread or set CODEX_THREAD_ID to the owning thread UUID")
    thread = str(UUID(args.thread))
    if args.mode == "prepare":
        if args.expect_thread is not None and thread != str(UUID(args.expect_thread)):
            parser.error(f"launcher owns {thread}, expected {args.expect_thread}")
        if shutil.which("codex") is None:
            parser.error("codex is unavailable on PATH")
        print(f"Completion target: {thread} (launching thread).", file=sys.stderr)
        return
    if args.mode == "watch":
        if args.pid <= 0:
            parser.error("--pid must be positive")
        wait_for_job(args.pid, args.expect_command)
        outcome = "exited"
    else:
        outcome = f"reported exit {args.exit_code}"
    notify(thread, f"Job completion: {args.job} {outcome}. Verify the original terminal result and saved evidence.")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, RuntimeError, subprocess.CalledProcessError) as error:
        print(f"Completion notification: {error}", file=sys.stderr)
        sys.exit(1)
