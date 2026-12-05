# Job completion notifications

For a long job, subscribe to the **outer command's terminal event**. Keep the original terminal or hosted-run ID and its log. A notification tells the owning session when to read that result and verify the required artifacts. Intermediate build successes and receipt counts can precede a later failure.

| Situation | Action |
|---|---|
| The harness offers a completion callback or task notification | Use its native event for success, failure and cancellation. |
| Starting a foreground command from Codex with access to its local daemon | Use [codex-run-notify.sh](../scripts/codex-run-notify.sh). It inherits the command's arguments and file descriptors, sends one completion notice and returns the command's exit status even if delivery fails. |
| A scheduler or existing wrapper already owns the command | In its terminal callback, invoke [codex-job-completion.py](../scripts/codex-job-completion.py) with `notify --job LABEL --exit-code CODE`. Preserve the job's original exit status. |
| A macOS job is already running, or the workload's sandbox cannot reach Codex | Attach the same helper with `watch` from a separate managed terminal. Grant daemon access only to the notifier. |
| The runtime exposes only status reads | Use one bounded waiter on the original job handle. Respect its deadline, finish on any terminal outcome and avoid scanning unrelated output. |

## Delegated work

Choose the terminal owner before launch. If the coordinator will verify a long unattended command, have the worker return the prepared command and let the coordinator launch it with the wrapper below. For a delegated launch, pass the intended terminal owner’s UUID with `--expect-thread`. A mismatch exits with status 2 before the command starts. If a worker already owns the terminal, keep its callback in that worker’s thread. The worker reaps its own terminal, verifies the evidence, and returns the result to the coordinator. A terminal ID alone cannot transfer ownership between Codex agents.

Use the native agent completion event for a delegated result. After the worker confirms its completion target, finish independent work and yield until the worker reports its verified result. An additional coordinator timer or status loop wakes the model on unchanged state. If the runtime requires the coordinator to stay in the turn, block on the worker’s completion event with a timeout tied to the job’s deadline. When only status reads exist, keep the repeated reads inside a single bounded tool invocation. Return to the model on completion, a delivery error, the deadline, or user input. A user status request permits one fresh read and leaves the existing subscription in place.

## Starting a Codex job

Launch the command through the usual managed terminal and save its output as usual. Set `owner_thread` to the UUID of the thread that will launch and reap the job. Give the job a label that identifies the run or log.

```sh
~/Projects/coding-setup/scripts/codex-run-notify.sh --expect-thread "$owner_thread" "adapter tests, adapter-test.log" -- nice -n 10 ./build.sh :adapter:test > adapter-test.log 2>&1
```

The wrapper uses Python 3 and the installed Codex CLI. Before the command starts, the wrapper checks the launcher’s `CODEX_THREAD_ID` and the presence of the CLI, then writes `Completion target: <UUID>` to stderr. With the example redirection, that line is in the job log. It identifies the intended recipient; delivery is attempted at exit. Omitting `--expect-thread` keeps the original best-effort behavior if setup fails. In that case retain the terminal and use the applicable fallback above. A scheduler can pass the known UUID explicitly with `--thread`. The CLI must be able to reach the intended Codex daemon. The wrapper's completion hook runs when control returns from the command. For a wrapper that might itself be killed, use an external exit watcher.

## Attaching on macOS

Identify the outer process from the original launch and compare its full command with `ps -ww -p "$job_pid" -o command=`. Record the originating thread UUID at launch. Pass it explicitly when attaching, even from another terminal. The watcher compares the PID, command and start time across registration. If the PID could already refer to a retry of the identical command, use the original terminal handle.

```sh
~/Projects/coding-setup/scripts/codex-job-completion.py watch --thread "$origin_thread" --job "checkpoint, terminal $terminal_id" --pid "$job_pid" --expect-command "$expected_command"
```

The watcher prints `Armed` after registering a one-shot macOS process-exit event and checking identity across registration. It blocks in the kernel until exit, including exit by signal. If the process is already absent or its command differs at attachment, read the original terminal directly. Reuse an armed watcher.

After arming a queued notice, finish any independent work and yield the turn so the thread can receive it. An in-turn timer may keep sleeping after the job exits. When the current turn must wait, use a wait that returns on the original job’s completion.

Both helpers queue a single notice to the owning thread using [Codex queue](https://learn.chatgpt.com/docs/cli/reference#codex-queue). If delivery times out or the CLI reports a warning, check the thread before attempting delivery again. The exit of a watched process carries no acceptance verdict. Reap the original terminal once and check its result and evidence.

Run the [completion controls](../tests/test_job_completion.py) with `python3 -B tests/test_job_completion.py -v`. They use a local delivery recorder; the macOS cases exercise real process events.
