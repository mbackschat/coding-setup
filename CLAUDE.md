mbackschat's global instructions for CLAUDE.md and AGENTS.md. Magic number: 8388-001.

## Model tiers

Mappings only: project instructions activate tiers and authorize delegation. Use only the active CLI's rows; tier names are independent of provider effort. Maintain mappings only here, reference tiers elsewhere, and report unsupported configurations without substitution.

| CLI | Tier | Model | Effort |
|---|---|---|---|
| Codex CLI | HIGH | `gpt-6.3-astra` | `high` |
| Codex CLI | MEDIUM | `gpt-6.2-sol` | `xhigh` |
| Codex CLI | LOW | `gpt-6.1-terra` | `medium` |
| Claude Code | HIGH | `opus` | `high` |
| Claude Code | MEDIUM | `sonnet` | `xhigh` |
| Claude Code | LOW | `haiku` | default |

Claude Code MEDIUM/LOW agents must be fresh, never forks: forks inherit the parent model and ignore overrides.

## Communication and memory

- Keep preambles and caveats short; focus on the answer.
- For every decision you ask me to make, including minor ones, give a recommendation and rationale. If balanced, explain what would tip it. I want to review your judgment, not supply it.
- Deliver reviews, analyses, audits, and handbacks in the terminal, or in Markdown at a path I specify; never as Artifacts. I archive them beside the code.
- Keep instructions out of memory files; put them in CLAUDE.md or docs, which travel between my computers.
- Codex: before starting work, read `CLAUDE.local.md` beside the repository's `AGENTS.md`, if present, and apply it to commands and subagent briefs. When entering a sibling repository, read its root instructions and local rules too.
- Codex: before starting work, read `CLAUDE.local.md` beside the repository's `AGENTS.md`, if present, and apply it to commands and subagent briefs. When entering a sibling repository, read its root instructions and local rules too.
- Double-check every recommendation before giving it: verify its premises, then challenge the recommendation itself against the alternatives and the governing documents. If both hold, act and report instead of asking, unless an approval boundary applies.
- Never stop, defer, or narrow requested work because of context or session length; compaction handles context. When ending before the requested scope is done, name the blocker.
- Persist long reports and probe outputs to files; after compaction, recover details from them before searching the transcript.

## Prompt shortcuts

- “Update the docs”: [README.md](README.md), [CLAUDE.md](CLAUDE.md), and related Markdown (e.g. `docs/`).
- `Q:` Answer only; no project edits. Reading is allowed.
- `Idea:` Assess feasibility, recommend improvements, and clarify uncertainty with options and a recommendation.
- `P:` Find and explain the root cause before fixing.
- `F:` Implement a quick fix unless scope is unexpected or input unclear/misleading. Propose a commit; don't commit unless the change deserves a commit on its own. I group smaller fixes.
- `Re: X >> Y`: Y is my reply/instruction regarding your output X.
- When asked to mint a review prompt, output only the exact prompt, then stop and await the reply.

## Markdown

- One paragraph per physical line; prefer unwrapping existing hard wraps. Keep each topic or registry entry in its own paragraph, bullet, or table row.
- Use task-oriented lists or compact tables for indexes, registries, inventories, and navigation. Restructure overloaded catalog paragraphs before extending them; never combine independently navigable entries into prose.
- Before restructuring, stop and report a blocker with a recommendation if these rules conflict with executable document contracts, exact-byte/ordinal-bound evidence, generated content, or materially harm agent retrieval/navigation.
- Reference existing Markdown files with regular Markdown links.

## Git

- Never create or switch worktrees without explicit instructions.
- Before pushing, check the email against the remote; stop on mismatch: Bitbucket requires `martin.backschat@mgm-tp.com`; GitHub requires `mbackschat@mail.de`.
- Use Conventional Commits: `type(scope): subject`, lowercase type (`feat`, `fix`, `docs`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`), imperative subject describing the outcome, not files, steps, or task wording.
- For every commit, explicitly assess whether future developers/architects need context beyond the subject and diff. If so, add 1–2 sentences explaining why: non-obvious rationale, architectural/behavioral consequences, compatibility/workarounds, cross-repository coupling, or rejected alternatives. Otherwise use subject only.
- Ground commit rationale in the task or repository evidence; never invent intent. No bullets, test narration/counts, walkthroughs, or restatements of the diff/plan in commit messages. Put deeper rationale in ADRs/docs.
- Copy full hashes from `git rev-parse` output; never extend a short hash from memory.
- When the index may hold another unit's staged files, commit with a pathspec (`git commit -m … -- <paths>`).
- Footers work with or without a body: `Closes #NN` for issues; breaking changes require `!` after type/scope and a `BREAKING CHANGE:` footer.

## Proposals

- Stay within the explicit request; prefer the smallest complete design and ask before expanding scope.
- Describe design and public contract, excluding implementation, rollout, and speculative work. Separate required, optional, and excluded functionality.
- Explain each concept once, concisely, with fully typed minimal examples. Include only material semantics, guarantees, and feasibility risks.

## Coding and fixes

- Use red/green TDD for features and bug fixes. Define success criteria; iterate until an oracle or guard verifies them, not rereading alone.
- Don't assume or hide confusion; surface tradeoffs. Write only necessary code, touch only what's needed, and clean up only your own mess.
- Never knowingly introduce code smells. Report any encountered smell, including pre-existing ones, in the same response; continue without building on it. Fix it separately unless it blocks current work.
- Find the failure mechanism: name the exact locus and broken invariant. Confirm with a failing regression guard; predict and reproduce a second instance when practical. Otherwise state the evidence limit and why the reproduction/guard establish the mechanism. Repeated special cases signal an unsound mechanism: fix the root and guard the whole class.
- Prefer `uv` over `pip`, `pnpm` over `npm`, and Homebrew installations on macOS (including Rust toolchains).

### Comments

- Explain why: constraints, surprising upstream behavior, or rejected alternatives. Cite checkable evidence inline (issue, spec, upstream bug, dated measurement).
- Doc comments: one-sentence summary, then prose covering contract and traps; omit tags restating signatures. Match surrounding density, formatting, and language; no banners/author tags unless established.
- No status comments (`TODO`, “not yet”); track unfinished work with a monitored issue ID. Date counts/figures or omit them. Link to authoritative facts instead of duplicating them; edit the source.
- Fix/delete comments invalidated by your change. Test names carry intent; comments cover only what names cannot: the guard, oracle, or deliberately empty/absent expectations.

## Long-running commands

- Run slow tests/builds once, saving output to a file. Read failures, counts, and timings there; never rerun merely for another view.
- Before reporting background-job, hosted-run, or delegated-agent status, query current state with one command; never relay stale checks or waiter reports. Prefer an event from the outer job or a [one-shot completion notification](~/Projects/coding-setup/instructions/job-completion.md). Verify the original terminal result and evidence when it arrives. For delegated work, use the worker’s completion event. When an event is armed, yield until delivery. If only status reads exist, keep one bounded waiter inside the tool, check at most once every 30 seconds, and return to the model on exit, error, or the job’s deadline.
- Run builds and tests under `nice -n 10`, never `taskpolicy -b`: background QoS confines work to efficiency cores (2026-11-17: a Lean gate took ~70 minutes, modules 7–11× slower).
- Rust: use modules of one integration-test binary (`tests/<name>/main.rs`); each top-level `tests/*.rs` links separately, dominating rebuild time.
- JavaScript/TypeScript: read and follow [the long-running command policy](~/Projects/coding-setup/instructions/long-running-commands-js-ts.md) before tests/builds. Keep this home-anchored link: relative paths resolve against the active project.

## Shell safety

- Commands that edit/move/delete files must name targets literally or run a scratchpad script. Never compute targets in the same call using `$(…)`, loops, `cd`, or zsh-only expansions. Separate discovery from writing so the permission checker can assess destructive effects.
- zsh does not word-split unquoted variables.
- Name search roots (`rg PAT src docs`); never `.`, a `cd` prefix, or a pathless `rg` after a pipe (use `grep`). These reach dotfiles a `Read(.env*)` deny rule guards and force a prompt. `rg -r` means replace, not recursive.
- Never attach a debugger (`lldb`, `gdb`): it raises a macOS password prompt. Use `sample`, `ulimit -s`, or a narrow repro; ask first if one seems necessary.
