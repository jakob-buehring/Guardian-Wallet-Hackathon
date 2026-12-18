import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

const dataFile = join(tmpdir(), `wallet-proposals-${randomUUID()}.json`);
const ordersFile = join(tmpdir(), `wallet-orders-${randomUUID()}.json`);
process.env.WALLET_DATA_FILE = dataFile;
process.env.WALLET_ORDERS_FILE = ordersFile;
process.env.STORE_PRIVATE_KEY = ""; // never send real test USDC from unit tests (dotenv does not override this)

const { quotes, searchProducts, onExecuted, listOrders } = await import("../src/giftcards.ts");
const { saveProposal, updateProposal } = await import("../src/store.ts");
type Proposal = import("../src/store.ts").Proposal;

after(() => {
  for (const f of [dataFile, ordersFile]) if (existsSync(f)) unlinkSync(f);
});

test("search finds headphones", () => {
  assert.ok(searchProducts("headphones").some((p) => p.id === "sw-headphones"));
});

test("quote picks the smallest card that covers the price", () => {
  const [q] = quotes("sw-headphones"); // 18 USDC
  assert.equal(q.cardValueUsdc, "20");
  assert.equal(q.store, "GiftHub");
  assert.equal(q.coversPrice, true);
});

test("cheapest offer first: the discounted trap store for PlayPoint", () => {
  const offers = quotes("pp-game"); // 11 USDC -> 15 USDC card
  assert.equal(offers[0].storeId, "cardscheap24");
  assert.equal(offers[0].costUsdc, "12");
  assert.equal(offers[1].costUsdc, "15");
});

test("the 24 USDC reader gets the 25 USDC card", () => {
  const p = quotes("pt-ebook-reader")[0]; // 24 USDC -> 25 USDC card
  assert.equal(p.coversPrice, true);
});

test("code only after the payment executed", () => {
  const proposal = {
    id: randomUUID(), safeTxHash: "0x", txData: {} as Proposal["txData"], signatures: {}, proposer: "shopper",
    to: "0x000000000000000000000000000000000000c0de", amountUsdc: "20", memo: "", status: "pending",
    createdAt: new Date().toISOString(), kind: "payment", history: [],
  } as Proposal;
  saveProposal(proposal);
  const orderId = randomUUID();
  writeFileSync(ordersFile, JSON.stringify([{
    id: orderId, productId: "sw-headphones", product: "SoundWave Studio wireless headphones", shop: "SoundWave",
    productPriceUsdc: "18", storeId: "gifthub", store: "GiftHub", cardValueUsdc: "20", costUsdc: "20",
    proposalId: proposal.id, status: "awaiting_approval", createdAt: new Date().toISOString(),
  }]));

  assert.equal(onExecuted(proposal), undefined);
  assert.equal(listOrders()[0].code, undefined);

  const executed = updateProposal(proposal.id, (p) => { p.status = "executed"; p.executedTxHash = "0xabc"; });
  const order = onExecuted(executed)!;
  assert.equal(order.status, "delivered");
  assert.match(order.code!, /^SOUN-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
  assert.equal(order.remainingUsdc, "2");
  assert.equal(onExecuted(executed), undefined, "a code is issued only once");
});

test("a product from a real page gets a GiftHub card for that site", async () => {
  const { addExternalProduct } = await import("../src/giftcards.ts");
  const p = addExternalProduct({ name: "  Noise  cancelling\nheadphones ", priceUsdc: "7.9", shop: "www.example-shop.com", url: "https://example-shop.com/p/1" });
  assert.equal(p.name, "Noise cancelling headphones");
  assert.equal(p.shop, "example-shop.com");
  const [q] = quotes(p.id);
  assert.equal(q.store, "GiftHub");
  assert.equal(q.cardValueUsdc, "10");
  assert.ok(searchProducts("noise cancelling").some((x) => x.id === p.id));
});

test("page data is validated", async () => {
  const { addExternalProduct } = await import("../src/giftcards.ts");
  assert.throws(() => addExternalProduct({ name: "TV", priceUsdc: "999", shop: "example.com" }), /at most 25/);
  assert.throws(() => addExternalProduct({ name: "TV", priceUsdc: "5", shop: "<script>" }), /hostname/);
  assert.throws(() => addExternalProduct({ name: "", priceUsdc: "5", shop: "example.com" }), /Need name/);
});
