# grok-mcp

Lets Claude Code hand bulk coding work to Grok and review it. It runs the Grok CLI (`grok -p`), signed in with your Grok plan, so no API key is needed.

## Setup (each teammate, once)
1. Install the Grok CLI: `irm https://x.ai/cli/unified/install.ps1 | iex`, then open a new terminal.
2. Sign in: `grok login` (browser), and check with `grok whoami`.
3. `cd tools/grok-mcp; npm install` (from the repo root)
4. Open the repo root in Claude Code, approve the `grok` server, and check `/mcp` shows it connected.

Optional: `setx GROK_MODEL "<model id>"` to pin a model (`grok models` lists them). `GROK_BIN` overrides the path to `grok.exe`.

Tools: `grok_task` (writes a file from a spec, given context files) and `grok_ask` (quick questions).
Grok runs in a temp folder with its tools denied: it only answers, and the server writes the files.
The Grok plan has a usage limit: check it with `grok usage`. The delegation rules are in the repo's `CLAUDE.md`.
