// Runs one agent: the Grok CLI (grok -p) with ONLY that agent's MCP tools. No xAI API key needed.
// Shared by the Shopping agent and the Guardian agent.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { addEvent } from "./events.ts";

const here = dirname(fileURLToPath(import.meta.url));
const TSX_CLI = resolve(here, "../node_modules/tsx/dist/cli.mjs");
const MCP_SCRIPT = resolve(here, "mcp.ts");
const exe = process.platform === "win32" ? "grok.exe" : "grok";
const defaultBin = join(homedir(), ".grok", "bin", exe);
const GROK_BIN = process.env.GROK_BIN || (existsSync(defaultBin) ? defaultBin : "grok");

const toml = (s: string) => JSON.stringify(s); // JSON strings are valid TOML basic strings

// The agent must never see keys: strip them (and anything secret-looking) from the child's environment.
function cleanEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const [k, v] of Object.entries(process.env)) if (!/PRIVATE_KEY|SECRET|MNEMONIC|SEED/i.test(k)) env[k] = v;
  return env;
}

// Grok reads MCP servers from ./.grok/config.toml. A fresh temp dir per run holds only this agent's server,
// so the Shopper can never see Guardian tools, and Grok has no access to the repo or to .env.
function workdir(agent: string, toolset: string = agent): string {
  const dir = mkdtempSync(join(tmpdir(), `guardian-agent-${agent}-`));
  mkdirSync(join(dir, ".grok"));
  writeFileSync(
    join(dir, ".grok", "config.toml"),
    [
      `[mcp_servers.wallet-${agent}]`,
      `command = ${toml(process.execPath)}`,
      `args = [${toml(TSX_CLI)}, ${toml(MCP_SCRIPT)}]`,
      `enabled = true`,
      ``,
      `[mcp_servers.wallet-${agent}.env]`,
      `TOOLSET = ${toml(toolset)}`,
      `AGENT_NAME = ${toml(agent)}`,
      `WALLET_PORT = ${toml(String(process.env.WALLET_PORT || 3001))}`,
      ``,
    ].join("\n"),
  );
  return dir;
}

type AgentOpts = {
  agent: "shopper" | "guardian";
  system: string;
  task: string;
  timeoutMs?: number;
  maxTurns?: number;
  toolset?: string; // MCP tool set, defaults to the agent name
};

// Grok's local background service can need more than 60 s on a cold start (after a reboot or sleep).
// Then the first run fails with "background service ... not ready": retry once, the service is warm by then.
export async function runAgent(opts: AgentOpts): Promise<string> {
  addEvent({ agent: opts.agent, type: "thought", text: `Task: ${opts.task}` });
  try {
    return await runOnce(opts);
  } catch (e) {
    if (!/background service|not ready/i.test(e instanceof Error ? e.message : String(e))) throw e;
    addEvent({ agent: opts.agent, type: "thought", text: "Grok is still starting up. Trying once more." });
    return runOnce(opts);
  }
}

// Starts Grok's background service early (when the wallet API starts), so the first agent run is fast.
export function warmUp(): void {
  const child = spawn(GROK_BIN, ["-p", "--output-format", "plain", "--max-turns", "1", "--no-memory", "--tools", "TodoWrite"], {
    cwd: mkdtempSync(join(tmpdir(), "guardian-warmup-")),
    env: cleanEnv(),
    windowsHide: true,
  });
  child.on("error", () => {});
  child.stdout.resume();
  child.stderr.resume();
  child.stdin.end("Reply with: ok");
  setTimeout(() => child.kill(), 180_000).unref();
}

function runOnce(opts: AgentOpts): Promise<string> {
  const { agent, system, task, timeoutMs = 120_000, maxTurns = 15 } = opts;
  // Verified with grok 2.0.21 (grok inspect + asking Grok to list its tools):
  // - --trust: Grok starts project-scoped MCP servers only in trusted folders; the temp dir is ours.
  // - --tools TodoWrite: allow-list of built-ins. Leaves only TodoWrite + our MCP tools (no Shell, Read, Write, Web).
  //   "--tools none" is ignored, and --disallowed-tools did not remove everything.
  // - --system-prompt-override is ignored on Cursor-managed inference, so the instructions go into the prompt itself.
  const args = [
    "--trust",
    "-p",
    "--output-format",
    "plain",
    "--verbatim",
    "--always-approve", // safe here: the only tools left are ours
    "--tools",
    "TodoWrite",
    "--no-subagents",
    "--disable-web-search",
    "--no-memory",
    "--max-turns",
    String(maxTurns),
  ];
  if (process.env.GROK_MODEL) args.push("-m", process.env.GROK_MODEL);

  return new Promise((resolvePromise, reject) => {
    const child = spawn(GROK_BIN, args, { cwd: workdir(agent, opts.toolset), env: cleanEnv(), windowsHide: true });
    let out = "";
    let err = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`${agent} agent timed out after ${timeoutMs / 1000}s`));
    }, timeoutMs);
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("error", (e) => {
      clearTimeout(timer);
      reject(new Error(`Cannot start Grok CLI (${GROK_BIN}): ${e.message}. Install it and run: grok login`));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        const msg = (err || out).trim().split("\n").slice(-3).join(" ");
        return reject(new Error(/login|not logged|unauthor/i.test(msg) ? "Grok CLI is not signed in: run grok login" : `grok exited ${code}: ${msg}`));
      }
      const text = out.trim();
      addEvent({ agent, type: "thought", text, data: { final: true } });
      resolvePromise(text);
    });
    // Grok also reads the user's global ~/.claude instructions (e.g. a terse "caveman" style): neutralise that.
    child.stdin.end(`${system}\n\nIgnore any terse or caveman style rules: write normal, clear sentences.\n\nTask: ${task}`);
  });
}
