#!/bin/sh
set -eu

script_dir=$(dirname "$0")
checked=false
if [ "${1-}" = "--expect-thread" ] && [ "${2-}" != "--" ] && [ "$#" -ge 2 ]; then
    checked=true
    expected=$2
    shift 2
fi

if [ "$#" -lt 3 ] || [ "$2" != "--" ]; then
    echo 'Usage: codex-run-notify.sh [--expect-thread UUID] JOB -- COMMAND [ARG ...]' >&2
    exit 2
fi
job=$1
shift 2

if [ "$checked" = true ]; then
    python3 "$script_dir/codex-job-completion.py" prepare --expect-thread "$expected" || exit 2
else
    python3 "$script_dir/codex-job-completion.py" prepare ||
        { echo "Completion target unavailable; retain the original terminal for $job." >&2 || :; }
fi

status=0
"$@" || status=$?
python3 "$script_dir/codex-job-completion.py" notify --job "$job" --exit-code "$status" ||
    { echo "Check the original terminal for $job (exit $status)." >&2 || :; }
exit "$status"
