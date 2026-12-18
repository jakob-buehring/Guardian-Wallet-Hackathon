# Backend ↔ Wallet API: integration guide

For the backend (Spring Boot) and frontend teammates. The wallet module is a separate local service. The Spring backend is the front door: it checks the user's login, then forwards to the wallet API. The frontend only ever talks to Spring.

```
Frontend  →  Spring backend (:8081, Basic Auth)  →  Wallet API (:3001, no auth)  →  Avalanche Fuji
```

Full wallet endpoint reference: `docs/wallet/API.md`. This file says which endpoints to expose and how the flow works.

## Rules

1. **The wallet API has no login and signs with the test keys.** Never expose port 3001 to the frontend or the network. Only Spring calls it.
2. **No private keys in the database or in Spring.** The wallet module holds them in the git-ignored `.env`. Spring stores only user accounts (and, if wanted, a cache of proposal ids).
3. Agents (Shopper, Guardian) run inside the wallet module. Spring never runs them directly. It only starts them through the wallet API.
4. Test money only.

## Run it locally

Wallet API (needs the root `.env`, ask Rodi for it privately, never via GitHub):

```powershell
cd wallet
npm install
npm run api
```

Check: `http://127.0.0.1:3001/health` returns `{"ok":true}`.

If Spring runs **on the host** (IntelliJ), call `http://127.0.0.1:3001`.
If Spring runs **in Docker**, start the wallet API with `WALLET_HOST=0.0.0.0` and call `http://host.docker.internal:3001`. Do this only on a trusted network, not venue Wi-Fi.

Put the base URL in `application.yaml`, for example `guardian.wallet.base-url: ${WALLET_API_URL:http://127.0.0.1:3001}`, and use a Spring `RestClient`.

## Status: implemented

Branch `backend/wallet-proxy` has all of this in `back/src/main/java/at/hackathon/guardian/wallet/WalletProxyController.java` (plain controller that passes the wallet's JSON and status code through, plus `WalletProperties`). Tested live: register, propose, Guardian review (green), human sign, execute on Fuji, all through `localhost:8081`. The proposer is forced to `human` on `POST /api/wallet/proposals`. If the wallet API is down, Spring answers 502 with a clear message.

## Endpoints Spring should expose

All behind login (`/api/**` is already USER or ADMIN). Spring forwards the body and returns the wallet's JSON unchanged. Wallet errors are `{ "error": "..." }` with status 400 or 404: pass them through.

| Spring endpoint | Forwards to wallet | Used for |
|---|---|---|
| `GET /api/wallet/safe` | `GET /safe` | Safe address, owners, threshold, USDC balance |
| `GET /api/wallet/proposals` | `GET /proposals` | List, newest first |
| `GET /api/wallet/proposals/{id}` | `GET /proposals/{id}` | One proposal |
| `POST /api/wallet/proposals` | `POST /proposals` | Human proposes a payment: `{ to, amountUsdc, memo, proposer: "human" }` |
| `POST /api/wallet/proposals/{id}/human-sign` | `POST /proposals/{id}/sign` with `{ "role": "human" }` | The "Confirm" button |
| `POST /api/wallet/proposals/{id}/reject` | `POST /proposals/{id}/reject` with `{ "reason": "..." }` | The "Cancel" button |
| `POST /api/wallet/proposals/{id}/execute` | `POST /proposals/{id}/execute` | Send it once both signed. Returns `{ txUrl }` |
| `POST /api/wallet/proposals/{id}/review` | `POST /proposals/{id}/review` | Rule-based Guardian review (no AI) |
| `POST /api/wallet/proposals/{id}/guardian-approve` | `POST /proposals/{id}/guardian-approve` | Guardian signs after a yellow, only once the human signed |
| `POST /api/wallet/agents/shopper` | `POST /agents/shopper` with `{ "task": "..." }` | Start the Shopping agent. Returns `{ started: true }` |
| `POST /api/wallet/proposals/{id}/guardian-review` | `POST /agents/guardian/{id}` | Start the Guardian agent on a proposal |
| `GET /api/wallet/events?since=N` | `GET /events?since=N` | Live view feed |

`review` runs the rule-based check (green signs, red rejects, yellow waits). `guardian-approve` lets the Guardian sign after a yellow once the human signed; the wallet refuses it for red.

Do **not** expose `/sign` with `role: "guardian"`. The Guardian signs only through its own review (`/agents/guardian/{id}` or `/proposals/{id}/review`), because that path enforces the rules (red can never be signed).

## The flow the app shows

1. **Propose.** The Shopping agent (or the human, via `POST /proposals`) creates a proposal with status `pending`.
2. **Guardian review.** Start it with `POST /agents/guardian/{id}`. About 15 to 30 seconds. Verdict is stored on the proposal under `guardian.verdict`:
   - `green`: the Guardian signs. Show "Guardian approved". The human confirms, then execute.
   - `yellow`: the Guardian did not sign. Show the reasons and ask the human. If the human confirms, the Guardian then signs with `POST /proposals/{id}/guardian-approve` (backend endpoint for this is optional) and the payment executes. If the human cancels, call reject.
   - `red`: the proposal is `rejected`. Show the reasons. Nothing can be signed or executed.
3. **Human confirm.** `human-sign`, then `execute` once `signatures` has both owners. Show the `txUrl` (Snowtrace link).

Proposal `status`: `pending`, `rejected`, `executed`, `stale` (the Safe nonce moved on; propose again).

## Proposal JSON (what the frontend gets)

```json
{
  "id": "uuid",
  "safeTxHash": "0x…",
  "kind": "payment",
  "proposer": "shopper",
  "to": "0x…bEEF",
  "amountUsdc": "3",
  "memo": "Buy Ballpoint pens, 10 pack from Demo Shop",
  "status": "executed",
  "createdAt": "2026-12-18T13:45:12.529Z",
  "guardian": { "verdict": "green", "reasons": ["Pays 3 USDC to Demo Shop, a known shop."], "tools": ["decode_transaction", "check_recipient", "simulate_transaction"], "at": "…" },
  "history": [{ "at": "…", "actor": "shopper|guardian|human|system", "action": "propose|review|sign|reject|execute", "detail": "…" }],
  "executedTxHash": "0x…"
}
```

`kind` is `payment` or `raw` (raw = any calldata, used by the phishing demo; `amountUsdc` and `to` may be missing, read `txData`). `guardian` is missing until a review ran. `executedTxHash` is set after `execute`. The `signatures` field and `txData` are for the wallet's own use: the frontend can ignore them.

## Events (live view)

Poll `GET /api/wallet/events?since=<last index>` about once a second. Each event: `{ index, at, agent, type, text }`.

- `agent`: `shopper` | `guardian` | `human` | `system`
- `type`: `thought` | `tool_call` | `tool_result` | `verdict` | `wallet`

Show them as a timeline per agent. Events live in memory and are gone when the wallet API restarts.

## Run Spring locally without Docker

No Docker or MSSQL needed: the `h2` profile keeps users in memory (gone after a restart). Needs a JDK 21 or 25.

```powershell
cd back
$env:ADMIN_PASSWORD='Admin-Local-1'
.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=h2" "-Djava.version=21"
```

Then register at `POST http://localhost:8081/api/auth/register` and call `/api/wallet/...` with Basic Auth. Start the wallet API first (`npm run api` in `wallet/`). Use `-Djava.version=25` or drop it when JDK 25 is installed.

## Try it without Spring first

```powershell
cd wallet
npm run demo
```

This runs the four demo scenarios against the wallet API and prints the result. `http://localhost:3001` shows a one-page test dashboard with the same buttons: copy its logic for the real UI.

## Known limits

- Proposals made at the same time share a Safe nonce: after one executes, the others become `stale`. Propose one at a time in the demo.
- The Safe holds test USDC. Demo 1 spends 3 USDC. Check `GET /safe` before a demo.
- The Guardian agent uses the Grok CLI of the machine running the wallet API. It must be signed in (`grok login`). If it fails, the rule-based review takes over.
