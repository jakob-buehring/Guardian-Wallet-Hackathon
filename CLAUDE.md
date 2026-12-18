# Guardian Wallet: rules for Claude Code

Project context, decisions and the team split are in `docs/PROJECT.md`. Read only the section you need, not the whole file.
Stack: Avalanche Fuji C-Chain (43113), Safe multisig (`@safe-global/protocol-kit`), `viem`, TypeScript.
Wallet work (Safe, signing, keys, decoding, simulation): read `docs/wallet/RESEARCH.md` first. It has verified addresses, the SDK API and how to look things up.

# Git workflow (team rule)

- Never commit to `main`. One new branch per task, named `<module>/<topic>` with the folder name as prefix: `backend/`, `wallet/`, `frontend/`, `extension/`, `docs/`, `chore/` (e.g. `wallet/safe-setup`, `frontend/live-view`). Create it from the latest `origin/main`: `git fetch origin; git switch -c <module>/<topic> origin/main`.
- Small commits. Never merge, rebase or force-push shared branches. The devops teammate merges all branches and resolves conflicts.
- **Push only when the user says so.** You may suggest a push in one line when it helps (a teammate needs the code, or before a handover); push only after a yes.
- The repo uses SHA-256 object IDs. If a fresh `git init` cannot fetch it, clone it instead.

# Model usage (Claude usage is limited: 4 people, a 6-hour build)

Each teammate has a 5-hour Claude window. Spend expensive models only where they matter.

| Work | Model |
|---|---|
| Architecture, interfaces between Wallet / Agents / App, Safe setup, signing, key handling, transaction decoding, hard debugging | **Opus** |
| Normal coding: wiring modules, endpoints, glue, small fixes, reviewing Grok output | **Sonnet** |
| Boilerplate, React/Tailwind/shadcn UI from a spec, tests, fixtures, mock data, the fake shop's data, docs, repetitive edits | **Grok** (`grok_task` / `grok_ask`) |
| Searching or reading many files (subagents) | subagent with `model: "haiku"` or `"sonnet"`, never Opus |

Rules for you:
- You cannot switch your own model. If you run on Opus and the task is routine coding, say once in one line: "Routine task: switch to Sonnet with `/model` to save usage."
- If you run on Sonnet or Haiku and hit Safe signing, key handling or a bug you cannot crack in two tries, suggest switching to Opus for that step.
- Delegate everything in the Grok row before writing it yourself.
- Keep context small: open only the files you need, prefer `grep` over reading whole files, and suggest a fresh session (`/clear`) when a task is done.
- Spawn subagents only when the user asks.

# Working with Grok (delegation policy)

Grok runs through the `grok` MCP server, which calls the Grok CLI (`grok -p`) with the teammate's Grok Premium login. It uses the Grok plan, not Claude usage, but the plan has a limit (`grok usage`). Grok is weaker: you are the architect and reviewer, Grok is the junior who types.

## Do yourself
- Architecture, interfaces between Wallet / Agents / App, data shapes.
- Tricky or security-sensitive logic: Safe multisig setup (Avalanche Fuji), signing, key handling, transaction decoding and simulation checks.
- Debugging, and anything that needs understanding of many files at once.

## Delegate to `grok_task` (with `output_file`)
- New boilerplate files, CRUD endpoints, config, scripts.
- React/Tailwind/shadcn components from a clear spec.
- Tests, fixtures, mock data, the fake shop's product data, docs and READMEs.
- Repetitive edits across files.

How to delegate well:
- Write a precise spec: file purpose, exports and signatures, libraries, edge cases.
- Pass `context_files` (types, neighbouring modules) instead of pasting code.
- One file per call. For several files, make several calls.

## After every delegation
1. Read or diff the written file.
2. Run the build, typecheck or tests.
3. Fix small problems yourself; re-delegate big ones with concrete feedback.

Use `grok_ask` for cheap brainstorming or a second opinion.
If `grok` tools fail with "not signed in", tell the user to run `grok login`.
Never put private keys, seed phrases or `.env` contents into a Grok prompt.

# Project skills (`.claude/skills/`)

Both skills save Claude usage. Turn them on per session with the slash command; each stays on until "normal mode".

## `/ponytail`: on for every coding session
Smallest complete change: reuse what exists, no unrequested abstractions, finish callers and tests.
Fits a 6-hour build. It also applies to specs you write for `grok_task`: ask Grok for the minimal version.
Use `/ponytail lite` when exploring options, `/ponytail ultra` to push back on scope creep.
Never cut: validation, security checks, or the key-handling and signing rules above.

## `/caveman`: on when Claude usage is running low
Terse replies, all technical facts kept. Cuts output tokens a lot.
Turn it off ("normal mode") for pitch text, demo script and anything you will show the jury.
It already writes code, commits and docs in normal prose.
