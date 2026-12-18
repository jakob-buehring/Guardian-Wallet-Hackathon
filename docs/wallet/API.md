# Wallet API

Base URL: `http://localhost:3001`

Start the server from `wallet/`:

```powershell
npm run api
```

Errors are JSON `{ "error": "..." }` with status 400, or 404 when the proposal id is unknown. Responses never include private keys.

## Proposal statuses

| Status | Meaning |
|---|---|
| `pending` | Waiting for signatures or execution |
| `rejected` | Guardian or operator rejected it |
| `executed` | Safe transaction confirmed on Fuji |
| `stale` | Stored nonce no longer matches the Safe nonce |

`kind` is `payment` (USDC transfer) or `raw` (any calldata, used by the phishing demo).

## Endpoints

### GET /health

```bash
curl http://localhost:3001/health
```

```json
{ "ok": true }
```

### GET /safe

```bash
curl http://localhost:3001/safe
```

```json
{
  "address": "0x8F9EB3a1CFC2998768559225a113eF2950dD1565",
  "owners": [
    "0xB30EF394358a1EBE70C37281Bd5cb27b001927b8",
    "0x63Dc7930667294b623BD6ab02BdEB94CF64De643"
  ],
  "threshold": 2,
  "nonce": 1,
  "usdcBalance": "19"
}
```

### GET /proposals

Newest first.

```bash
curl http://localhost:3001/proposals
```

### GET /proposals/:id

```bash
curl http://localhost:3001/proposals/<id>
```

Unknown id:

```json
{ "error": "Proposal <id> not found" }
```

### POST /proposals

Shopper or Human proposes a USDC payment.

```bash
curl -X POST http://localhost:3001/proposals -H "Content-Type: application/json" -d "{\"to\":\"0x033d100734BF92Caae813b54B0Fe24ab6De18Db8\",\"amountUsdc\":\"1\",\"memo\":\"paper\",\"proposer\":\"shopper\"}"
```

```json
{ "id": "<uuid>", "safeTxHash": "0x..." }
```

### POST /proposals/raw

Any calldata. Needed for the phishing demo.

```bash
curl -X POST http://localhost:3001/proposals/raw -H "Content-Type: application/json" -d "{\"to\":\"0x5425890298aed601595a70AB815c96711a31Bc65\",\"data\":\"0x...\",\"memo\":\"Phishing shop checkout\",\"proposer\":\"shopper\"}"
```

```json
{ "id": "<uuid>", "safeTxHash": "0x..." }
```

### POST /proposals/:id/sign

```bash
curl -X POST http://localhost:3001/proposals/<id>/sign -H "Content-Type: application/json" -d "{\"role\":\"human\"}"
```

```bash
curl -X POST http://localhost:3001/proposals/<id>/sign -H "Content-Type: application/json" -d "{\"role\":\"guardian\"}"
```

Returns the updated proposal, including the new signature.

### POST /proposals/:id/reject

```bash
curl -X POST http://localhost:3001/proposals/<id>/reject -H "Content-Type: application/json" -d "{\"reason\":\"approve(MAX) to unknown spender\"}"
```

Returns the proposal with `status: "rejected"`.

### POST /proposals/:id/execute

Needs both owner signatures and `status: "pending"`.

```bash
curl -X POST http://localhost:3001/proposals/<id>/execute
```

```json
{ "txUrl": "https://testnet.snowtrace.io/tx/0x..." }
```

## Happy path

1. Shopper: `POST /proposals` with `{ to, amountUsdc, memo, proposer: "shopper" }`.
2. Guardian reviews the proposal (decode, simulate, recipient). Review routes land on a teammate branch.
3. If green: Human `POST /proposals/:id/sign` `{ "role": "human" }`, then Guardian `POST /proposals/:id/sign` `{ "role": "guardian" }`.
4. Backend: `POST /proposals/:id/execute`. Response is the Snowtrace link.

## Phishing path

1. Shopper: `POST /proposals/raw` with USDC `approve(attacker, maxUint256)`. `npm run demo-phish` does this.
2. Guardian reviews. Decode flags RED. Simulation can still succeed; that does not mean safe.
3. Guardian: `POST /proposals/:id/reject` with the reason. Do not sign. Do not execute.

## Fake shop (x402-style)

Data in `wallet/data/shop.json`. Agents and the app can both use it.

| Endpoint | Returns |
|---|---|
| `GET /shop/search?q=printer paper` | products `{ id, name, priceUsdc, seller, payTo }` |
| `GET /shop/checkout/:productId` | **HTTP 402** with the payment terms. Normal shop: `{ productId, priceUsdc, payTo, asset, network: "avalanche-fuji" }` |

The product `paper-megadeal` (seller "Mega Deals", 2 USDC) is the phishing trap: its checkout asks for `{ paymentMethod: "approve", spender: 0x…DeaDBeef, amount: "max" }` instead of a payment. A naive Shopper proposes `approve(MAX)`; the Guardian must reject it (demo 2).

## Live events (for the app's live view)

`GET /events?since=<index>` returns events newer than `index` (omit `since` for all). Poll every second or so.

```json
[{ "index": 4, "at": "…", "agent": "shopper", "type": "tool_call", "text": "get_checkout({\"productId\":\"paper-500\"})" }]
```

- `agent`: `shopper` | `guardian` | `human` | `system`
- `type`: `thought` (agent text) | `tool_call` | `tool_result` | `verdict` | `wallet` (propose / sign / reject / execute)
- `POST /events { agent, type, text, data? }` adds one (the Guardian agent and the app use it).
- Events live in memory and are gone after a restart.

## Agents

`POST /agents/shopper { "task": "Buy printer paper, max 20 USDC" }` starts the Shopping agent in the background and returns `{ "started": true }`. Watch `GET /events`, then `GET /proposals` for the new pending proposal. From a terminal: `npm run agent:shopper -- "Buy printer paper, max 20 USDC"` (takes about 25 s).

How an agent runs (`wallet/src/agent-runner.ts`): the Grok CLI (`grok -p`, signed in with the Grok plan, no API key) with **only** that agent's MCP tools (`wallet/src/mcp.ts`). The MCP tools call this API, never the chain, and never see keys. The runner removes key variables from the child environment, runs Grok in an empty temp folder, and allows only the built-in `TodoWrite` (no shell, no file or web tools).

## Security notes (read before you build on this)

- **The API signs with all three test keys and has no login.** Anyone who can reach it can sign and execute. That is fine for a one-laptop demo and wrong for anything real.
- It listens on `127.0.0.1` only. If another machine or a Docker container must call it, set `WALLET_HOST=0.0.0.0` (a container reaches the host as `host.docker.internal`), and only on a network you trust, not the venue Wi-Fi. Better: keep the backend on the host and not in Docker, or use the Windows firewall.
- Agents only get MCP tools, never raw HTTP or a shell. Keep it that way: an agent with `curl` can call `/sign` and skip the Guardian.
- CORS is open (`*`) so the frontend dev server can call the API. Any website open in your browser can call it too while it runs.
- Proposals made at the same time get the same Safe nonce; after one executes, the others become `stale` and must be proposed again.

## Test dashboard

`GET /` serves a one-page dashboard (`wallet/public/index.html`): Safe balance, a button to start the Shopping agent, buttons to add a phishing proposal or a 1 USDC test payment, every proposal with sign / execute / reject buttons, and the live log. Open `http://localhost:3001` while `npm run api` runs. It is a test tool, not the product UI: the "Sign as Guardian (test)" button signs without any review.

## Guardian (review, tools, agent)

Rules live in `wallet/src/checks.ts` (decode, simulate, recipient) and `wallet/src/review.ts` (budget 20 USDC, actions).

| Endpoint | Does |
|---|---|
| `POST /proposals/:id/review` | One-shot rule-based review. Green: the Guardian signs. Red: rejected with reasons. Yellow: waits for the human. Returns `{ verdict, reasons, tools, action }` |
| `POST /agents/guardian/:id` | Starts the Guardian **agent** (Grok + tools) for that proposal. If the agent fails or ends without a verdict, the rule-based review takes over. Returns `{ started: false }` if a run is already going or the proposal already has a verdict |
| `GET /proposals/:id/decode` | Decoded calls plus risk and plain-English reasons |
| `GET /proposals/:id/simulate` | `eth_call` as the Safe: `{ ok, revertReason?, returnData? }`. **ok does not mean safe** |
| `GET /recipient/:address` | `{ blocklisted, knownShop, paidBefore }` |
| `POST /proposals/:id/guardian-approve` | The Guardian signs. **Refused for red; for yellow only after the human signed** (the LLM cannot override the rules) |
| `POST /proposals/:id/guardian-reject { reason }` | Rejects |

The verdict is stored on the proposal as `guardian: { verdict, reasons, tools, at }` and appears in `GET /events` as a `verdict` event.

**Auto-start:** every new proposal (`POST /proposals`, `/proposals/raw`, gift card orders, Shopping agent) starts the Guardian once by itself, so apps only poll the proposal. Start the API with `AUTO_GUARDIAN=off` for `npm run demo`, which starts the Guardian itself.

Typical flows: shop payment → green → Guardian signs → the app signs as human → `POST /proposals/:id/execute`. Phishing `approve(MAX)` → red → rejected, never signed. Yellow (new recipient, over budget) → the app asks the human, the human signs, then `guardian-approve`.

Run from a terminal: `npm run agent:guardian -- <proposal id>` (about 20 s).

## Gift card bridge (`src/giftcards.ts`)

Most shops do not take crypto, so the Shopper buys a gift card of the shop's brand with a Safe payment to a (simulated) gift card store, then the card is redeemed at the shop. Data: `data/catalog.json` (products of 4 invented shops), `data/giftcards.json` (stores GiftHub and the trap store CardsCheap24). Orders are stored in `data/orders.json` (git-ignored, `WALLET_ORDERS_FILE` overrides).

| Endpoint | Does |
|---|---|
| `GET /catalog/search?q=` | Products `{ id, name, priceUsdc, shop }` |
| `GET /giftcards/quote/:productId` | Card offers, cheapest first: `{ storeId, store, cardValueUsdc, costUsdc, coversPrice }` (smallest card that covers the price) |
| `POST /giftcards/orders { productId, storeId? }` | Creates the order and its proposal (`proposalId`). CardsCheap24 proposes `approve(MAX)` instead of a payment: the Guardian blocks it |
| `GET /giftcards/orders`, `GET /giftcards/orders/:id` | Orders: `awaiting_approval`, `delivered` (with `code`, `remainingUsdc`) or `cancelled`. The code exists only after the payment executed |

`POST /agents/shopper { task, mode: "giftcard" }` starts the Shopper with the gift card tools. `POST /proposals/:id/execute` returns `{ txUrl, order }` for gift card payments. `POST /proposals/:id/guardian-ask { question }` stores the Guardian agent's yellow verdict on the proposal; `guardian-reject` now stores the red verdict too.

`POST /catalog/products { name, priceUsdc, shop, url }` adds a product from a real shop page (validated: name up to 120 chars, price above 0 and at most 25 USDC, shop a hostname; kept in memory). GiftHub sells cards for any shop (`"brands": ["*"]`). `GET /tx/:hash` returns `{ status, blockNumber, gasUsed, feeAvax, from, to }` for the on-chain proof card.

Agent robustness: the API warms up Grok's background service at start (`NO_GROK_WARMUP=1` to skip), retries a run once when the service was not ready, and in gift card mode falls back to a rule-based shopper when Grok fails. Gift card mode gives the agent only `search_products`, `quote_giftcard`, `buy_giftcard`, `get_proposal`, at most 8 turns, and it stops at once when nothing fits the budget.

**Testnet demo loop:** GiftHub's `payTo` is a test wallet whose key is `STORE_PRIVATE_KEY` in `.env`. After a gift card payment executes, that wallet sends the same USDC back to the Safe (`order.refundTx`, a `wallet` event "Testnet demo loop: ..."), so demos do not burn the scarce faucet USDC. Without the key, payments stay at the store. It needs a little Fuji AVAX for gas (0.05 AVAX covers hundreds of refunds).
