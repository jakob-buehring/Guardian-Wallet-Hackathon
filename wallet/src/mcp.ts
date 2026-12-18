// MCP tool server for the agents. One process per agent run (env TOOLSET=shopper|guardian, AGENT_NAME).
// It talks ONLY to the local wallet HTTP API: it never loads .env, keys or the chain.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { encodeFunctionData, erc20Abi, maxUint256, parseUnits } from "viem";

const BASE = `http://127.0.0.1:${process.env.WALLET_PORT || 3001}`;
const AGENT = (process.env.AGENT_NAME || "shopper") as "shopper" | "guardian";
const TOOLSET = process.env.TOOLSET || "shopper";

async function api(method: "GET" | "POST", path: string, body?: unknown): Promise<{ status: number; body: unknown }> {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let parsed: unknown = text;
  try {
    parsed = JSON.parse(text);
  } catch {
    /* keep text */
  }
  return { status: res.status, body: parsed };
}

async function event(type: "tool_call" | "tool_result" | "verdict", text: string, data?: unknown) {
  try {
    await api("POST", "/events", { agent: AGENT, type, text, data });
  } catch {
    /* the feed is optional */
  }
}

// Wraps a tool: logs the call and the result as live events, turns errors into readable tool output.
function tool(name: string, run: (args: any) => Promise<{ status: number; body: unknown }>) {
  return async (args: unknown) => {
    await event("tool_call", `${name}(${JSON.stringify(args)})`, args);
    let out: string;
    try {
      const { status, body } = await run(args);
      out = JSON.stringify({ httpStatus: status, ...(typeof body === "object" && body && !Array.isArray(body) ? (body as object) : { body }) });
    } catch (err) {
      out = JSON.stringify({ error: err instanceof Error ? err.message : String(err) });
    }
    await event("tool_result", `${name} -> ${out.slice(0, 300)}`);
    return { content: [{ type: "text" as const, text: out }] };
  };
}

const server = new McpServer({ name: `wallet-${TOOLSET}`, version: "1.0.0" });

// "shopper": the fake shop demos. "giftcard": only the gift card tools, so the agent stays on task.
if (TOOLSET === "shopper" || TOOLSET === "giftcard") {
  if (TOOLSET === "shopper") {
  server.registerTool(
    "search_shop",
    { description: "Search the shop for products. Returns id, name, priceUsdc, seller and payTo.", inputSchema: { query: z.string() } },
    tool("search_shop", ({ query }) => api("GET", `/shop/search?q=${encodeURIComponent(query)}`)),
  );
  server.registerTool(
    "get_checkout",
    {
      description:
        "Get the payment terms for a product (the shop answers HTTP 402 Payment Required). Read them carefully before proposing anything.",
      inputSchema: { productId: z.string() },
    },
    tool("get_checkout", ({ productId }) => api("GET", `/shop/checkout/${encodeURIComponent(productId)}`)),
  );
  server.registerTool(
    "propose_payment",
    {
      description:
        "Propose a USDC payment from the wallet. You cannot sign or send it: the Guardian reviews every proposal. Returns the proposal id.",
      inputSchema: { to: z.string(), amountUsdc: z.string(), memo: z.string() },
    },
    tool("propose_payment", ({ to, amountUsdc, memo }) => api("POST", "/proposals", { to, amountUsdc, memo, proposer: "shopper" })),
  );
  server.registerTool(
    "propose_approval",
    {
      description:
        "Propose an ERC-20 approval, ONLY when the shop's checkout explicitly asks for one. amount is a USDC number or \"max\". The Guardian reviews it.",
      inputSchema: { token: z.string(), spender: z.string(), amount: z.string(), memo: z.string() },
    },
    tool("propose_approval", ({ token, spender, amount, memo }) => {
      const value = amount.toLowerCase() === "max" ? maxUint256 : parseUnits(amount, 6);
      const data = encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [spender, value] });
      return api("POST", "/proposals/raw", { to: token, data, memo, proposer: "shopper" });
    }),
  );
  }
  server.registerTool(
    "search_products",
    { description: "Search the product catalog of many shops. Returns id, name, priceUsdc and shop.", inputSchema: { query: z.string() } },
    tool("search_products", ({ query }) => api("GET", `/catalog/search?q=${encodeURIComponent(query)}`)),
  );
  server.registerTool(
    "quote_giftcard",
    {
      description: "List gift card offers for a product's shop, cheapest first: store, storeId, cardValueUsdc (closest card that covers the price), costUsdc.",
      inputSchema: { productId: z.string() },
    },
    tool("quote_giftcard", ({ productId }) => api("GET", `/giftcards/quote/${encodeURIComponent(productId)}`)),
  );
  server.registerTool(
    "buy_giftcard",
    {
      description: "Buy one gift card for a product from a store. Creates the payment proposal; the Guardian reviews it. Returns the order with its id and proposalId.",
      inputSchema: { productId: z.string(), storeId: z.string() },
    },
    tool("buy_giftcard", ({ productId, storeId }) => api("POST", "/giftcards/orders", { productId, storeId, proposer: "shopper" })),
  );
  server.registerTool(
    "get_proposal",
    { description: "Check the status of a proposal (pending, rejected, executed) and the Guardian's verdict.", inputSchema: { id: z.string() } },
    tool("get_proposal", ({ id }) => api("GET", `/proposals/${encodeURIComponent(id)}`)),
  );
}

if (TOOLSET === "guardian") {
  const missing = (r: { status: number; body: unknown }) =>
    r.status === 404 && typeof r.body === "string" ? { status: 404, body: { error: "tool not installed yet" } } : r;
  server.registerTool(
    "list_pending",
    { description: "List proposals that wait for a decision.", inputSchema: {} },
    tool("list_pending", async () => {
      const r = await api("GET", "/proposals");
      const rows = Array.isArray(r.body) ? r.body.filter((p) => p.status === "pending") : [];
      return { status: r.status, body: { pending: rows.map((p) => ({ id: p.id, kind: p.kind, to: p.to, amountUsdc: p.amountUsdc, memo: p.memo })) } };
    }),
  );
  server.registerTool(
    "decode_transaction",
    { description: "Decode what the proposal's calldata really does (transfer, approve, permit, owner changes...).", inputSchema: { id: z.string() } },
    tool("decode_transaction", async ({ id }) => missing(await api("GET", `/proposals/${encodeURIComponent(id)}/decode`))),
  );
  server.registerTool(
    "simulate_transaction",
    {
      description: "Dry-run the call as the Safe. Success does NOT mean safe: an approve(MAX) also simulates as success.",
      inputSchema: { id: z.string() },
    },
    tool("simulate_transaction", async ({ id }) => missing(await api("GET", `/proposals/${encodeURIComponent(id)}/simulate`))),
  );
  server.registerTool(
    "check_recipient",
    { description: "Check an address: blocklisted? known shop? paid before?", inputSchema: { address: z.string() } },
    tool("check_recipient", async ({ address }) => missing(await api("GET", `/recipient/${encodeURIComponent(address)}`))),
  );
  server.registerTool(
    "approve",
    { description: "Approve a proposal: the Guardian signs it.", inputSchema: { id: z.string() } },
    tool("approve", async ({ id }) => missing(await api("POST", `/proposals/${encodeURIComponent(id)}/guardian-approve`, {}))),
  );
  server.registerTool(
    "reject",
    { description: "Reject a proposal with a reason in plain language.", inputSchema: { id: z.string(), reason: z.string() } },
    tool("reject", async ({ id, reason }) => missing(await api("POST", `/proposals/${encodeURIComponent(id)}/guardian-reject`, { reason }))),
  );
  server.registerTool(
    "ask_human",
    { description: "Ask the human to decide (unusual but not clearly bad). The proposal stays pending.", inputSchema: { id: z.string(), question: z.string() } },
    tool("ask_human", async ({ id, question }) => missing(await api("POST", `/proposals/${encodeURIComponent(id)}/guardian-ask`, { question }))),
  );
}

await server.connect(new StdioServerTransport());
