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
