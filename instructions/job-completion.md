# Job completion notifications

For a long job, subscribe to the **outer command's terminal event**. Keep the original terminal or hosted-run ID and its log. A notification tells the owning session when to read that result and verify the required artifacts. Intermediate build successes and receipt counts can precede a later failure.

| Situation | Action |
|---|---|
| The harness offers a completion callback or task notification | Use its native event for success, failure and cancellation. |
| Starting a foreground command from Codex with access to its local daemon | Use [codex-run-notify.sh](../scripts/codex-run-notify.sh). It inherits the command's arguments and file descriptors, sends one completion notice and returns the command's exit status even if delivery fails. |
| A scheduler or existing wrapper already owns the command | In its terminal callback, invoke [codex-job-completion.py](../scripts/codex-job-completion.py) with `notify --job LABEL --exit-code CODE`. Preserve the job's original exit status. |
| A macOS job is already running, or the workload's sandbox cannot reach Codex | Attach the same helper with `watch` from a separate managed terminal. Grant daemon access only to the notifier. |
| The runtime exposes only status reads | Use one bounded waiter on the original job handle. Respect its deadline, finish on any terminal outcome and avoid scanning unrelated output. |

## Starting a Codex job

Launch the command through the usual managed terminal and save its output as usual. Give the job an operator-chosen label that identifies the run or log.

```sh
~/Projects/coding-setup/scripts/codex-run-notify.sh "adapter tests, adapter-test.log" -- nice -n 10 ./build.sh :adapter:test > adapter-test.log 2>&1
```

The wrapper uses Python 3 and the installed Codex CLI. The helper takes the originating UUID from `CODEX_THREAD_ID`. A scheduler can pass the known UUID explicitly with `--thread`. The CLI must be able to reach the intended Codex daemon. The wrapper's completion hook runs when control returns from the command. For a wrapper that might itself be killed, use an external exit watcher.

## Attaching on macOS

Identify the outer process from the original launch and compare its full command with `ps -ww -p "$job_pid" -o command=`. Record the originating thread UUID at launch. Pass it explicitly when attaching, even from another terminal. The watcher compares the PID, command and start time across registration. If the PID could already refer to a retry of the identical command, use the original terminal handle.

```sh
~/Projects/coding-setup/scripts/codex-job-completion.py watch --thread "$origin_thread" --job "checkpoint, terminal $terminal_id" --pid "$job_pid" --expect-command "$expected_command"
```

The watcher prints `Armed` after registering a one-shot macOS process-exit event and checking identity across registration. It blocks in the kernel until exit, including exit by signal. If the process is already absent or its command differs at attachment, read the original terminal directly. Reuse an armed watcher.

After arming a queued notice, finish any independent work and yield the turn so the thread can receive it. An in-turn timer may keep sleeping after the job exits. When the current turn must wait, use a wait that returns on the original job’s completion.

Both helpers queue a single notice to the owning thread using [Codex queue](https://learn.chatgpt.com/docs/cli/reference#codex-queue). If delivery times out or the CLI reports a warning, check the thread before attempting delivery again. The exit of a watched process carries no acceptance verdict. Reap the original terminal once and check its result and evidence.

Run the [completion controls](../tests/test_job_completion.py) with `python3 -B tests/test_job_completion.py -v`. They use a local delivery recorder; the macOS cases exercise real process events.
