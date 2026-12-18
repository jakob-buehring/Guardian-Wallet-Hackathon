// Gift card bridge (simulated on Fuji): few shops take crypto, so the Shopper buys a gift card of the shop's brand
// with test USDC (a real on-chain Safe payment to the store) and the card is redeemed at the shop.
// Bitrefill would play the store's role on mainnet. The card code is only issued after the payment executed on-chain.
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Hono } from "hono";
import { createWalletClient, encodeFunctionData, erc20Abi, http, maxUint256, parseUnits } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { avalancheFuji } from "viem/chains";
import { publicClient, RPC_URL, SAFE_ADDRESS, snowtraceTx, STORE_ADDR, STORE_KEY, USDC } from "./config.ts";
import { addEvent } from "./events.ts";
import { proposePayment, proposeRaw } from "./safe.ts";
import { getProposal, type Proposal } from "./store.ts";

export type Product = { id: string; name: string; priceUsdc: string; shop: string; url?: string; emoji?: string; image?: string };
export type Store = { id: string; name: string; payTo: string; discountPercent: number; brands: string[]; denominations: number[]; trap?: boolean };

export type Quote = {
  productId: string;
  product: string;
  shop: string;
  productPriceUsdc: string;
  storeId: string;
  store: string;
  cardValueUsdc: string;
  costUsdc: string;
  coversPrice: boolean;
};

export type OrderStatus = "awaiting_approval" | "delivered" | "cancelled";

export type Order = {
  id: string;
  productId: string;
  product: string;
  shop: string;
  productPriceUsdc: string;
  storeId: string;
  store: string;
  cardValueUsdc: string;
  costUsdc: string;
  proposalId: string;
  status: OrderStatus;
  createdAt: string;
  code?: string;
  remainingUsdc?: string;
  txHash?: string;
  refundTx?: string; // testnet demo loop: the store sent the payment back to the Safe
};

const DATA = resolve(dirname(fileURLToPath(import.meta.url)), "../data");
const readJson = (file: string) => JSON.parse(readFileSync(resolve(DATA, file), "utf8"));
// Products from real shop pages ("Buy with Guardian" in the extension), kept in memory until the API restarts.
const external: Product[] = [];
export const catalog = (): Product[] => [...readJson("catalog.json"), ...external];

// Adds a product the user found on a real site. Untrusted page data: validate and cap everything.
export function addExternalProduct(input: { name?: unknown; priceUsdc?: unknown; shop?: unknown; url?: unknown; image?: unknown }): Product {
  const name = String(input.name ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
  const price = Number(input.priceUsdc);
  const shop = String(input.shop ?? "").toLowerCase().replace(/^www\./, "");
  if (!name) throw new Error("Need name");
  if (!Number.isFinite(price) || price <= 0 || price > 25) throw new Error("priceUsdc must be above 0 and at most 25 (test wallet)");
  if (!/^[a-z0-9.-]{3,80}$/.test(shop)) throw new Error("shop must be a hostname");
  const url = typeof input.url === "string" && /^https?:\/\//.test(input.url) ? input.url.slice(0, 500) : undefined;
  const image = typeof input.image === "string" && /^https:\/\//.test(input.image) ? input.image.slice(0, 500) : undefined;
  const existing = external.find((p) => p.name === name && p.shop === shop);
  if (existing) return existing;
  const p: Product = { id: `ext-${randomUUID().slice(0, 8)}`, name, priceUsdc: money(price), shop, url, image };
  external.push(p);
  return p;
}
export const stores = (): Store[] => readJson("giftcards.json").stores;

const ordersPath = () => process.env.WALLET_ORDERS_FILE || resolve(DATA, "orders.json");
function readOrders(): Order[] {
  const path = ordersPath();
  if (!existsSync(path)) return [];
  const raw = readFileSync(path, "utf8").trim();
  return raw ? (JSON.parse(raw) as Order[]) : [];
}
function writeOrders(orders: Order[]) {
  mkdirSync(dirname(ordersPath()), { recursive: true });
  writeFileSync(ordersPath(), JSON.stringify(orders, null, 2) + "\n");
}
function updateOrder(id: string, change: (o: Order) => void): Order {
  const orders = readOrders();
  const o = orders.find((x) => x.id === id);
  if (!o) throw new Error(`Order ${id} not found`);
  change(o);
  writeOrders(orders);
  return o;
}

export function searchProducts(q: string): Product[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return catalog().filter((p) => words.length === 0 || words.some((w) => `${p.name} ${p.shop}`.toLowerCase().includes(w)));
}

const money = (n: number) => String(Math.round(n * 100) / 100);

// Smallest card that covers the price; if none does, the largest card (coversPrice: false).
export function quoteFrom(store: Store, p: Product): Quote {
  const price = Number(p.priceUsdc);
  const sorted = [...store.denominations].sort((a, b) => a - b);
  const value = sorted.find((d) => d >= price) ?? sorted[sorted.length - 1];
  return {
    productId: p.id,
    product: p.name,
    shop: p.shop,
    productPriceUsdc: p.priceUsdc,
    storeId: store.id,
    store: store.name,
    cardValueUsdc: String(value),
    costUsdc: money(value * (1 - store.discountPercent / 100)),
    coversPrice: value >= price,
  };
}

// All offers for a product's gift card, cheapest first.
export function quotes(productId: string): Quote[] {
  const p = catalog().find((x) => x.id === productId);
  if (!p) throw new Error(`Product ${productId} not found`);
  return stores()
    .filter((s) => s.brands.includes(p.shop) || s.brands.includes("*"))
    .map((s) => quoteFrom(s, p))
    .sort((a, b) => Number(a.costUsdc) - Number(b.costUsdc));
}

export async function createOrder(productId: string, storeId?: string, proposer: "shopper" | "human" = "shopper"): Promise<Order> {
  const offers = quotes(productId);
  const q = storeId ? offers.find((o) => o.storeId === storeId) : offers[0];
  if (!q) throw new Error(`No gift card offer for ${productId}${storeId ? ` at ${storeId}` : ""}`);
  const store = stores().find((s) => s.id === q.storeId)!;
  const id = randomUUID();
  const memo = `Gift card ${q.shop} ${q.cardValueUsdc} USDC from ${q.store} for ${q.product} (order ${id.slice(0, 8)})`;
  // The trap store's "checkout" asks for an unlimited allowance instead of a payment: the Guardian must block it.
  const { id: proposalId } = store.trap
    ? await proposeRaw({
        to: USDC,
        data: encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [store.payTo as `0x${string}`, maxUint256] }),
        memo,
        proposer,
      })
    : await proposePayment({ to: store.payTo, amountUsdc: q.costUsdc, memo, proposer, orderId: id });
  const { coversPrice: _covers, ...offer } = q;
  const order: Order = { id, ...offer, proposalId, status: "awaiting_approval", createdAt: new Date().toISOString() };
  writeOrders([...readOrders(), order]);
  addEvent({ agent: "system", type: "wallet", text: `Gift card order: ${q.shop} ${q.cardValueUsdc} USDC card from ${q.store} for ${q.product}`, data: { orderId: id, proposalId } });
  return order;
}

const code = (shop: string) =>
  `${shop.replace(/[^A-Z]/gi, "").slice(0, 4).toUpperCase()}-${randomBytes(6).toString("hex").toUpperCase().match(/.{4}/g)!.join("-")}`;

// Called after a proposal executed on-chain: issue the card code and redeem it at the shop.
export function onExecuted(proposal: Proposal): Order | undefined {
  const order = readOrders().find((o) => o.proposalId === proposal.id);
  if (!order || order.status !== "awaiting_approval" || proposal.status !== "executed") return undefined;
  const card = code(order.shop);
  addEvent({ agent: "system", type: "wallet", text: `${order.store} issued a ${order.shop} gift card worth ${order.cardValueUsdc} USDC`, data: { orderId: order.id } });
  const remaining = money(Number(order.cardValueUsdc) - Number(order.productPriceUsdc));
  const done = updateOrder(order.id, (o) => {
    o.status = "delivered";
    o.code = card;
    o.remainingUsdc = Number(remaining) > 0 ? remaining : "0";
    o.txHash = proposal.executedTxHash;
  });
  addEvent({ agent: "system", type: "wallet", text: `Order placed at ${order.shop}: ${order.product}. Card balance left: ${done.remainingUsdc} USDC`, data: { orderId: order.id } });
  refund(done).catch((e) =>
    addEvent({ agent: "system", type: "wallet", text: `Store could not return the test USDC: ${e instanceof Error ? e.message : String(e)}` }),
  );
  return done;
}

// Testnet demo loop: faucet USDC is scarce (20 per 2 hours), so the demo store sends each gift card payment
// straight back to the Safe. Only for the store whose key we hold; on mainnet the store would keep the money.
async function refund(order: Order): Promise<void> {
  const store = stores().find((s) => s.id === order.storeId);
  if (!STORE_KEY || !STORE_ADDR || !SAFE_ADDRESS || !store || store.trap || store.payTo.toLowerCase() !== STORE_ADDR.toLowerCase()) return;
  const wallet = createWalletClient({ account: privateKeyToAccount(STORE_KEY), chain: avalancheFuji, transport: http(RPC_URL) });
  const hash = await wallet.writeContract({
    address: USDC,
    abi: erc20Abi,
    functionName: "transfer",
    args: [SAFE_ADDRESS as `0x${string}`, parseUnits(order.costUsdc, 6)],
  });
  const r = await publicClient.waitForTransactionReceipt({ hash });
  if (r.status !== "success") throw new Error(`refund failed: ${snowtraceTx(hash)}`);
  updateOrder(order.id, (o) => (o.refundTx = hash));
  addEvent({ agent: "system", type: "wallet", text: `Testnet demo loop: ${order.store} sent the ${order.costUsdc} USDC back to your wallet`, data: { orderId: order.id, txUrl: snowtraceTx(hash) } });
}

// Orders follow their proposal: rejected or stale proposals cancel the order. The code is only shown once delivered.
function view(o: Order): Order {
  let status = o.status;
  if (status === "awaiting_approval") {
    try {
      const p = getProposal(o.proposalId);
      if (p.status === "rejected" || p.status === "stale") status = "cancelled";
    } catch {
      status = "cancelled";
    }
  }
  const { code: c, ...rest } = o;
  return status === "delivered" ? { ...rest, status, code: c } : { ...rest, status };
}

// Gift cards with money left on them, one entry per card. The rest of a card can pay for the next item of that shop.
export type CardBalance = { orderId: string; shop: string; store: string; remainingUsdc: string; code: string };
export function balances(): CardBalance[] {
  return readOrders()
    .filter((o) => o.status === "delivered" && o.code && Number(o.remainingUsdc) > 0)
    .map((o) => ({ orderId: o.id, shop: o.shop, store: o.store, remainingUsdc: o.remainingUsdc!, code: o.code! }));
}

// Pay a product only with the money left on this shop's gift cards: no new on-chain payment, so no Guardian review needed.
export function redeemWithBalance(productId: string): { product: string; shop: string; paidUsdc: string; cards: CardBalance[] } {
  const p = catalog().find((x) => x.id === productId);
  if (!p) throw new Error(`Product ${productId} not found`);
  const cards = balances().filter((b) => b.shop === p.shop);
  let due = Number(p.priceUsdc);
  const total = cards.reduce((s, b) => s + Number(b.remainingUsdc), 0);
  if (total + 1e-9 < due) throw new Error(`Only ${money(total)} USDC left on ${p.shop} gift cards, the item costs ${p.priceUsdc} USDC`);
  for (const b of cards) {
    if (due <= 0) break;
    const take = Math.min(due, Number(b.remainingUsdc));
    due = Math.round((due - take) * 100) / 100;
    updateOrder(b.orderId, (o) => (o.remainingUsdc = money(Number(o.remainingUsdc) - take)));
  }
  addEvent({ agent: "system", type: "wallet", text: `Paid ${p.name} with ${p.priceUsdc} USDC left on your ${p.shop} gift card. No new payment needed.` });
  return { product: p.name, shop: p.shop, paidUsdc: p.priceUsdc, cards: balances().filter((b) => b.shop === p.shop) };
}

export function listOrders(): Order[] {
  return readOrders().map(view).reverse();
}

export function register(app: Hono) {
  app.get("/catalog/search", (c) => c.json(searchProducts(c.req.query("q") ?? "")));
  app.post("/catalog/products", async (c) => {
    try {
      return c.json(addExternalProduct(await c.req.json()));
    } catch (e) {
      return c.json({ error: e instanceof Error ? e.message : String(e) }, 400);
    }
  });
  app.get("/giftcards/quote/:productId", (c) => {
    try {
      return c.json(quotes(c.req.param("productId")));
    } catch (e) {
      return c.json({ error: e instanceof Error ? e.message : String(e) }, 404);
    }
  });
  app.post("/giftcards/orders", async (c) => {
    try {
      const body = await c.req.json<{ productId?: string; storeId?: string; proposer?: "shopper" | "human" }>();
      if (!body.productId) return c.json({ error: "Need productId" }, 400);
      const o = await createOrder(body.productId, body.storeId, body.proposer === "human" ? "human" : "shopper");
      return c.json(view(o));
    } catch (e) {
      return c.json({ error: e instanceof Error ? e.message : String(e) }, 400);
    }
  });
  app.get("/giftcards/orders", (c) => c.json(listOrders()));
  app.get("/giftcards/balances", (c) => c.json(balances()));
  app.post("/giftcards/redeem", async (c) => {
    try {
      const body = await c.req.json<{ productId?: string }>();
      if (!body.productId) return c.json({ error: "Need productId" }, 400);
      return c.json(redeemWithBalance(body.productId));
    } catch (e) {
      return c.json({ error: e instanceof Error ? e.message : String(e) }, 400);
    }
  });
  app.get("/giftcards/orders/:id", (c) => {
    const o = readOrders().find((x) => x.id === c.req.param("id"));
    return o ? c.json(view(o)) : c.json({ error: "Order not found" }, 404);
  });
}
