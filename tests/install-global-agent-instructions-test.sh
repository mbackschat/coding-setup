#!/usr/bin/env bash
set -euo pipefail

SETUP_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
TEST_HOME="$(mktemp -d)"
CONFLICT_HOME="$(mktemp -d)"
trap 'rm -rf "$TEST_HOME" "$CONFLICT_HOME"' EXIT

HOME="$TEST_HOME" "$SETUP_ROOT/install.sh"

test "$(readlink "$TEST_HOME/.claude/CLAUDE.md")" = "$SETUP_ROOT/CLAUDE.md"
test "$(readlink "$TEST_HOME/.codex/AGENTS.md")" = "$SETUP_ROOT/CLAUDE.md"
test "$(readlink "$TEST_HOME/.claude/skills")" = "$SETUP_ROOT/skills"
test "$(readlink "$TEST_HOME/.agents/skills")" = "$SETUP_ROOT/skills"
test -r "$TEST_HOME/.agents/skills/run-till-end/SKILL.md"

HOME="$TEST_HOME" "$SETUP_ROOT/install.sh"
HOME="$TEST_HOME" "$SETUP_ROOT/install.sh" --check

rm "$TEST_HOME/.agents/skills"
ln -s "$TEST_HOME" "$TEST_HOME/.agents/skills"
if HOME="$TEST_HOME" "$SETUP_ROOT/install.sh" --check 2>/dev/null; then
    printf 'expected the check to reject a misdirected skills link\n' >&2
    exit 1
fi
if HOME="$TEST_HOME" "$SETUP_ROOT/install.sh" 2>/dev/null; then
    printf 'expected the installer to preserve another skills link\n' >&2
    exit 1
fi
test "$(readlink "$TEST_HOME/.agents/skills")" = "$TEST_HOME"
rm "$TEST_HOME/.agents/skills"
HOME="$TEST_HOME" "$SETUP_ROOT/install.sh"

rm "$TEST_HOME/.codex/AGENTS.md"
printf 'keep me\n' > "$TEST_HOME/.codex/AGENTS.md"

if HOME="$TEST_HOME" "$SETUP_ROOT/install.sh" 2>/dev/null; then
    printf 'expected the installer to refuse an existing regular file\n' >&2
    exit 1
fi

test "$(cat "$TEST_HOME/.codex/AGENTS.md")" = "keep me"

mkdir -p "$CONFLICT_HOME/.codex"
printf 'keep me too\n' > "$CONFLICT_HOME/.codex/AGENTS.md"

if HOME="$CONFLICT_HOME" "$SETUP_ROOT/install.sh" 2>/dev/null; then
    printf 'expected the installer to reject all changes when one target conflicts\n' >&2
    exit 1
fi

test ! -e "$CONFLICT_HOME/.claude"
test "$(cat "$CONFLICT_HOME/.codex/AGENTS.md")" = "keep me too"
test ! -e "$CONFLICT_HOME/.agents"

rm "$CONFLICT_HOME/.codex/AGENTS.md"
mkdir -p "$CONFLICT_HOME/.agents/skills"
if HOME="$CONFLICT_HOME" "$SETUP_ROOT/install.sh" 2>/dev/null; then
    printf 'expected an existing skills directory to prevent all changes\n' >&2
    exit 1
fi
test ! -e "$CONFLICT_HOME/.claude"
test ! -e "$CONFLICT_HOME/.codex/AGENTS.md"
test -d "$CONFLICT_HOME/.agents/skills"
test ! -L "$CONFLICT_HOME/.agents/skills"

rmdir "$CONFLICT_HOME/.agents/skills" "$CONFLICT_HOME/.agents"
printf 'keep this file\n' > "$CONFLICT_HOME/.agents"
if HOME="$CONFLICT_HOME" "$SETUP_ROOT/install.sh" 2>/dev/null; then
    printf 'expected an invalid skills parent to prevent all changes\n' >&2
    exit 1
fi
test ! -e "$CONFLICT_HOME/.claude"
test ! -e "$CONFLICT_HOME/.codex/AGENTS.md"
test "$(cat "$CONFLICT_HOME/.agents")" = "keep this file"
