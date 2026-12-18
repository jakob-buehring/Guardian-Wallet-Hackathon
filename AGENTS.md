# Guardian Wallet: rules for coding agents (Cursor, Grok CLI, others)

Project context, decisions and the team split are in `README.md`. Read only the section you need.
Claude Code has its own rules in `CLAUDE.md`.

Stack: Avalanche Fuji C-Chain (chain ID 43113), Safe multisig (`@safe-global/protocol-kit`), `viem`, TypeScript, React + Tailwind + shadcn/ui.

## Model usage
- Use the cheapest model that can do the task. Grok is fine for boilerplate, UI from a spec, tests, fixtures, mock data and docs.
- Hand Safe setup, signing, key handling and transaction decoding to a teammate with Claude (Opus), or flag it for review. Do not guess on these.
- Keep changes small and in one area. Do not refactor files you were not asked to touch.
- Usage is limited (Grok plan: check with `grok usage`). Avoid reading the whole repo; open only the files you need.

## Hard rules
- Never print, log, commit or send private keys, seed phrases or `.env` contents. `.env` is git-ignored; keep it that way.
- Test keys and test money only (Fuji AVAX, Circle test USDC).
- Do not change the Safe owners or threshold (owners: Human + Guardian, threshold 2; the Shopping Agent is never an owner).
- Run the build or tests after each change. Check Fuji with `node scratch-check/check.mjs` (with `NODE_PATH=scratch-check/node_modules`).
