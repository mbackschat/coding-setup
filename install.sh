#!/usr/bin/env bash
# Keep both agents on the same instructions and skills. Validate all targets before creating any links.
set -euo pipefail

SETUP_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
AGENT_SETUP_HOME="${HOME:?HOME must be set}"

process_link() {
    local mode="$1" target="$AGENT_SETUP_HOME/$2" source="$SETUP_ROOT/$3"
    local parent="${target%/*}"

    if [[ -L "$target" && "$(readlink "$target")" == "$source" && -e "$target" ]]; then
        if [[ "$mode" != validate ]]; then
            printf 'PASS %s -> %s\n' "$target" "$source"
        fi
        return 0
    fi

    if [[ "$mode" == check ]]; then
        printf 'FAIL %s must link to %s\n' "$target" "$source" >&2
        return 1
    fi
    if [[ ( -e "$parent" || -L "$parent" ) && ! -d "$parent" ]]; then
        printf 'REFUSE %s is not a directory\n' "$parent" >&2
        return 1
    fi
    if [[ -e "$target" || -L "$target" || ! -e "$source" ]]; then
        printf 'REFUSE cannot safely link %s to %s\n' "$target" "$source" >&2
        return 1
    fi
    if [[ "$mode" == install ]]; then
        mkdir -p "$parent" || return 1
        ln -s "$source" "$target" || return 1
        printf 'PASS %s -> %s\n' "$target" "$source"
    fi
}

process_links() {
    local result=0
    process_link "$1" .claude/CLAUDE.md CLAUDE.md || result=1
    process_link "$1" .codex/AGENTS.md CLAUDE.md || result=1
    process_link "$1" .claude/skills skills || result=1
    process_link "$1" .agents/skills skills || result=1
    return "$result"
}

case "${1:-}" in
    "")
        if ! process_links validate; then
            printf 'No links were changed. Resolve the conflicts, then retry.\n' >&2
            exit 1
        fi
        process_links install
        ;;
    --check) process_links check ;;
    *)
        printf 'Usage: %s [--check]\n' "$0" >&2
        exit 2
        ;;
esac
