#!/bin/sh
set -eu

if [ "$#" -lt 3 ] || [ "$2" != "--" ]; then
    echo 'Usage: codex-run-notify.sh JOB -- COMMAND [ARG ...]' >&2
    exit 2
fi
job=$1
shift 2
script_dir=$(dirname "$0")

status=0
"$@" || status=$?
python3 "$script_dir/codex-job-completion.py" notify --job "$job" --exit-code "$status" ||
    { echo "Check the original terminal for $job (exit $status)." >&2 || :; }
exit "$status"
