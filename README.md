# 🛡️ Guardian Wallet

### The freedom of a DeFi wallet. The safety net of a centralized one.

**Guardian Wallet is a self-custody wallet on Avalanche where an AI Guardian co-signs every payment.** You keep your keys and nobody can freeze your money, yet a phishing link or a fooled AI shopping agent can no longer drain you.

| | DeFi wallet | Centralized wallet | **Guardian Wallet** |
|---|:---:|:---:|:---:|
| You own your keys | ✅ | ❌ | ✅ |
| Nobody can freeze your funds | ✅ | ❌ | ✅ |
| Scam and drainer protection | ❌ | ✅ | ✅ checked **before** signing |
| A stolen key is not lost money | ❌ | ✅ | ✅ a thief still needs the Guardian |
| AI agents can shop for you safely | ❌ | ❌ | ✅ agents can only propose |

## The problem

Blockchain payments are final. One wrong signature, such as a hidden `approve(MAX)` on a phishing site, empties a wallet, and nobody can undo it. Centralized wallets protect you, but they hold your keys and can freeze your money. Now AI agents start paying for us (x402, AP2, ACP), and they can be tricked just like humans.

## Our solution

- **Safe 2-of-2 smart account on Avalanche:** the owners are you and the Guardian. Every payment needs both signatures.
- **Guardian agent (Grok):** picks its own tools for each transaction (decode calldata, check the recipient's history, simulate onchain), then decides: 🟢 co-signs, 🟡 asks you, 🔴 blocks and explains why in plain language.
- **Shopping agent (Grok):** buys for you in shops and with gift cards, but is never an owner. It can only propose.
- **Rule floor under the AI:** a red transaction can never be signed, even if the LLM is fooled.
- **Self-custody stays intact:** we never see your key and cannot freeze funds. The Guardian can only refuse single transactions.

```
You / Shopping agent ──propose──▶ Wallet API ──▶ Guardian agent: decode · check · simulate
                                                    🟢 co-signs   🟡 asks you   🔴 blocks
                                                          │
                                   Safe 2-of-2 on Avalanche Fuji ──▶ USDC payment, visible on Snowtrace
```

## Live demo

1. 🟢 **Shopping:** the agent buys pens, the Guardian co-signs, and the payment lands on Fuji.
2. 🔴 **Phishing shop:** the checkout sneaks in `approve(MAX)`. The Guardian decodes it, blocks it and explains why live.
3. 🟡 **Over budget:** the Guardian asks the human, and the human decides.
4. 🔴 **Human sends to a known drainer:** blocked too. It is a real wallet, not just an agent toy.

Run it: `./start-demo.sh --reset`, then open http://localhost:5173/#/app. The Chrome extension lives in `extension/`. Full script: [DEMO.md](DEMO.md).

**Built with:** Avalanche Fuji C-Chain · Safe{Core} SDK · viem · Circle USDC · Grok agents via the Grok CLI and MCP tools · React + Tailwind · Chrome extension · Spring Boot

## How we use Avalanche (for judges)

Guardian Wallet is a self-custody wallet that an AI shopping agent can use without being able to drain it. **Track: Onchain agents, network: Avalanche Fuji C-Chain (43113).**

- **Wallet:** a [Safe 2-of-2 smart account](https://testnet.snowtrace.io/address/0x8F9EB3a1CFC2998768559225a113eF2950dD1565) on Fuji. Owners: the human and the Guardian agent, threshold 2. The Shopping agent is **not an owner**: it can only propose, so nobody can bypass the Guardian.
- **Money:** Circle test USDC on Fuji. Payments are normal Safe `execTransaction` calls, signed offchain with EIP-712 and executed by the backend (`wallet/src/safe.ts`).
- **Shopping agent:** Grok with tools `search_shop`, `get_checkout`, `propose_payment`. The shop answers HTTP 402 with the payment terms (x402 style). A malicious checkout asks for an unlimited `approve` instead.
- **Guardian agent:** Grok that chooses its own tools per proposal: calldata decoding (viem), `eth_call` simulation as the Safe, recipient history from the Routescan API. Different risks, different paths: a phishing `approve(MAX)` is decoded, the address is checked, the simulation is skipped and it is **rejected** with a plain-language reason; a normal shop payment is decoded, checked, simulated and **signed**; an over-budget payment is **escalated to the human**. A rule engine under the agent means a red proposal can never be signed, even if the LLM is fooled.
- **Optional (planned):** a Zodiac Delay module as a 7-day emergency exit; its contracts are already deployed on Fuji.
- **Real transactions on Fuji** (all signed by both owners): Guardian-approved payments [1](https://testnet.snowtrace.io/tx/0x9943d659972758a6219842a1cc8c0d3f7b16d8814b25020d5d6f6f54d7478076) and [2](https://testnet.snowtrace.io/tx/0x6972ffed71c2040b8f71ac121ba159fa691ed23c8836511d17185a64a61a8ab6); earlier payments [3](https://testnet.snowtrace.io/tx/0x2081d6be096a5e4d9ea1545a725485dc78731162dcd33374703f53ced2f61884) and [4](https://testnet.snowtrace.io/tx/0xa9482338f2eb6ad46b7d99718089e1c5c0a3f48a06ea7cbee07ae45859ddb570). Rejected proposals never reach the chain.

How to run (Node 22+, test keys in `.env`, Grok CLI signed in with `grok login`):
```
cd wallet && npm install
npm run api            # http://localhost:3001 shows a test dashboard
npm run agent:shopper -- "Buy printer paper, max 20 USDC"
npm run demo           # the four jury demos, end to end (Grok CLI needed)
```
API reference: `docs/wallet/API.md`. Research notes: `docs/wallet/RESEARCH.md`.

## Repository

| Path | What |
|---|---|
| `wallet/` | Wallet API (TypeScript): Safe 2-of-2, Guardian checks, Grok agents with MCP tools, demo shops and gift card stores |
| `frontend/` | Wallet app (React, Vite, Tailwind) |
| `extension/` | Chrome extension: buy on shop pages, live Guardian checklist, red block screen |
| `backend/` | Spring Boot: user login |
| `DEMO.md` | Jury demo script (German) |
| `start-demo.sh` | Starts the wallet API and the app in live mode |
| `docs/` | API reference, research, design and meeting notes |

Team notes, decisions and setup (German): [docs/PROJECT.md](docs/PROJECT.md)
