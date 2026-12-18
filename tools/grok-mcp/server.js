#!/usr/bin/env node
// Grok MCP server: lets Claude Code hand bulk coding work to Grok.
// Uses the Grok CLI (`grok -p`), signed in with your Grok plan: no API key needed.
// Env: GROK_BIN (optional, path to grok.exe), GROK_MODEL (optional),
//      PROJECT_ROOT (optional, defaults to the directory Claude Code starts us in).
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";

const ROOT = path.resolve(process.env.PROJECT_ROOT || process.cwd());
const TIMEOUT_MS = Number(process.env.GROK_TIMEOUT_MS || 300_000);
const MAX_FILE_BYTES = 200_000;
const LOGIN_HINT = "Sign in once in a terminal: grok login  (then check with: grok whoami)";

const log = (...a) => console.error("[grok-mcp]", ...a); // stderr only: stdout is the MCP channel

// The installer puts grok in ~/.grok/bin, which is on PATH only in terminals opened after install.
const exe = process.platform === "win32" ? "grok.exe" : "grok";
const defaultBin = path.join(os.homedir(), ".grok", "bin", exe);
const GROK_BIN = process.env.GROK_BIN || (existsSync(defaultBin) ? defaultBin : "grok");

// One headless Grok turn. The prompt goes through stdin (no command-line length limit).
// Grok runs in a temp folder with tools denied, so it only answers: we write files ourselves.
function chat(system, user) {
  const args = [
    "-p", "--output-format", "plain",
    "--system-prompt-override", system,
    "--permission-mode", "dontAsk",
    "--no-subagents", "--disable-web-search", "--no-memory", "--verbatim",
    "--max-turns", "3",
  ];
  if (process.env.GROK_MODEL) args.push("-m", process.env.GROK_MODEL);
  return new Promise((resolve, reject) => {
    const child = spawn(GROK_BIN, args, { cwd: os.tmpdir(), windowsHide: true });
    let out = "", err = "";
    const timer = setTimeout(() => { child.kill(); reject(new Error(`grok timed out after ${TIMEOUT_MS / 1000}s`)); }, TIMEOUT_MS);
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("error", (e) => {
      clearTimeout(timer);
      reject(new Error(e.code === "ENOENT" ? `Grok CLI not found (${GROK_BIN}). Install: irm https://x.ai/cli/unified/install.ps1 | iex` : e.message));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      const msg = (err || out).trim();
      if (/not (signed|logged) in|login/i.test(msg) && (code !== 0 || !out.trim())) return reject(new Error(`Grok CLI is not signed in. ${LOGIN_HINT}`));
      if (code !== 0) return reject(new Error(`grok exited with code ${code}: ${msg.slice(0, 500)}`));
      resolve({ model: process.env.GROK_MODEL || "grok (CLI default)", content: out, usage: undefined });
    });
    child.stdin.end(user);
  });
}

// Keep every file access inside the project.
function safePath(p) {
  const abs = path.resolve(ROOT, p);
  const rel = path.relative(ROOT, abs);
  if (rel.startsWith("..") || path.isAbsolute(rel)) throw new Error(`Path outside project root (${ROOT}): ${p}`);
  return abs;
}

function stripFences(text) {
  const t = text.trim();
  const m = t.match(/^```[\w.+-]*\s*\n([\s\S]*?)\n```\s*$/);
  return (m ? m[1] : t) + "\n";
}

const TASK_SYSTEM = `You are a senior software engineer working under a lead architect.
Follow the instructions exactly. Match the style, imports and conventions of the context files.
Write complete, working code: no placeholders, no "TODO: implement", no omitted sections.
When asked to produce a file, output ONLY the full file contents: no explanation, no markdown fences.`;

const ASK_SYSTEM = "You are a concise, expert software engineer. Answer directly.";

const text = (s) => ({ content: [{ type: "text", text: s }] });
const fail = (e) => ({ content: [{ type: "text", text: `grok error: ${e.message}` }], isError: true });

const server = new McpServer({ name: "grok", version: "1.0.0" });

server.registerTool(
  "grok_task",
  {
    title: "Delegate a coding task to Grok",
    description:
      "Delegate a well-specified coding task to Grok (cheap, uses the Grok plan not Claude usage, weaker than you). " +
      "Use for boilerplate, new files from a clear spec, UI components, tests, fixtures, docs and repetitive edits. " +
      "Pass context_files (project-relative paths) instead of pasting code: the server reads them, saving your tokens. " +
      "Set output_file to have the result written straight to disk; you then get only a short summary and should review the file. " +
      "Be specific: name exports, signatures, libraries and edge cases. Do not use for security-critical logic.",
    inputSchema: {
      instructions: z.string().describe("Precise spec of what to write or change."),
      context_files: z.array(z.string()).optional().describe("Project-relative files Grok should read first."),
      output_file: z.string().optional().describe("Project-relative path to write the result to (overwrites)."),
    },
  },
  async ({ instructions, context_files = [], output_file }) => {
    try {
      const abs = output_file ? safePath(output_file) : null; // fail fast before calling Grok
      const parts = [];
      for (const f of context_files) {
        const buf = await readFile(safePath(f));
        if (buf.length > MAX_FILE_BYTES) throw new Error(`${f} is larger than ${MAX_FILE_BYTES} bytes`);
        parts.push(`--- FILE: ${f} ---\n${buf.toString("utf8")}\n--- END FILE ---`);
      }
      let prompt = parts.length ? `Context files:\n\n${parts.join("\n\n")}\n\n` : "";
      prompt += `Task:\n${instructions}`;
      if (output_file) prompt += `\n\nOutput the complete contents of the file \`${output_file}\` and nothing else.`;

      const { model, content, usage } = await chat(TASK_SYSTEM, prompt);
      if (!output_file) return text(content);

      const body = stripFences(content);
      await mkdir(path.dirname(abs), { recursive: true });
      await writeFile(abs, body, "utf8");
      const lines = body.split("\n");
      return text(
        `Wrote ${output_file} (${lines.length} lines) with ${model}` +
          (usage ? `, ${usage.total_tokens} tokens` : "") +
          `.\nFirst lines:\n${lines.slice(0, 8).join("\n")}\n\nReview the file before relying on it.`
      );
    } catch (e) {
      return fail(e);
    }
  }
);

server.registerTool(
  "grok_ask",
  {
    title: "Ask Grok a question",
    description: "Ask Grok a quick question, for brainstorming or a second opinion. Cheap: uses the Grok plan, not Claude usage.",
    inputSchema: { question: z.string() },
  },
  async ({ question }) => {
    try {
      const { model, content } = await chat(ASK_SYSTEM, question);
      return text(`[${model}]\n${content}`);
    } catch (e) {
      return fail(e);
    }
  }
);

await server.connect(new StdioServerTransport());
log(`ready (project root: ${ROOT})`);
