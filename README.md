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

---

# Projektkontext (Team-intern)

> Kontext für den Grok Build Hackathon Vienna (Fr, 18.12.2026, WU Library & Learning Center).
> Stand: 18.12.2026 vormittags. Fasst das Team-Meeting + alle Entscheidungen bis jetzt zusammen.
> **Update 18.12.: Wechsel von Solana/Squads auf Avalanche/Safe** (Pflicht für den Crypto-Track „Onchain agents“).
> **Update 18.12.: Kein Grok-API-Key** – nur 1 Monat Grok Premium gratis. Claude→Grok läuft deshalb über die Grok-CLI (siehe Setup).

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

## Setup für das Team (zuerst lesen)

Jede Person einmal:

1. **Repo klonen**, dann im Repo-Ordner arbeiten.
2. **`.env`**: `.env.example` nach `.env` kopieren. Die Test-Keys für Mensch, Einkaufs-Agent und Wächter schickt Rodi **privat** (nicht über GitHub, nie committen). Alle nutzen dieselben 3 Keys, sonst passt der Safe nicht.
3. **Node.js** (≥ 20) installieren.
4. **Grok-CLI** installieren und mit dem eigenen Grok-Premium-Account anmelden:
   ```powershell
   irm https://x.ai/cli/unified/install.ps1 | iex
   ```
   Neues Terminal öffnen, dann:
   ```powershell
   grok login
   grok whoami
   ```
5. **Claude Code + Grok-MCP** (nur wer Claude nutzt):
   ```powershell
   cd tools/grok-mcp; npm install
   ```
   Repo-Ordner in Claude Code öffnen, den `grok`-MCP-Server erlauben, mit `/mcp` prüfen. Claude plant und reviewt, Grok schreibt Boilerplate (Regeln in `CLAUDE.md`). Spart Claude-Usage.
6. **Fuji-Check** (Chain, Safe-Contracts, USDC, Guthaben):
   ```powershell
   cd tools/scratch-check; npm install; cd ../..
   $env:NODE_PATH='tools/scratch-check/node_modules'; node tools/scratch-check/check.mjs
   ```

Ohne Claude: Grok direkt in Cursor oder in der Grok-CLI (`grok`) nutzen.

### Git-Regeln (wichtig)

- **Nie auf `main` committen.** Pro Aufgabe ein neuer Branch `<modul>/<thema>`, immer vom aktuellen `origin/main`. Präfixe = Ordnernamen: `backend/`, `wallet/`, `frontend/`, `extension/`, `docs/`, `chore/` (z. B. `wallet/safe-setup`, `backend/login`, `frontend/live-view`):
  ```powershell
  git fetch origin; git switch -c wallet/safe-setup origin/main
  ```
- Kleine Commits. Nicht selbst mergen, nicht rebasen, kein Force-Push. **Unser DevOps-Mensch merged alle Branches und löst die Konflikte.**
- **Pushen nur, wenn du es sagst.** Claude schlägt einen Push vor, wenn er sinnvoll ist (jemand braucht den Code, Übergabe), und pusht erst nach deinem Ja.
- Das Repo nutzt SHA-256-Hashes: Immer `git clone`, nicht `git init` + `remote add`.

### Modelle richtig nutzen (Usage ist knapp)

Jede Person hat ein 5-Stunden-Fenster bei Claude, die Build-Phase dauert 6 Stunden. Grok Premium hat auch ein Limit (`grok usage`).

| Aufgabe | Modell |
|---|---|
| Architektur, Schnittstellen, Safe-Setup, Signieren, Keys, Transaktionen decodieren, schwieriges Debugging | **Claude Opus** |
| Normales Coden: Module verbinden, Endpoints, kleine Fixes, Grok-Code reviewen | **Claude Sonnet** (`/model` in Claude Code) |
| Boilerplate, UI aus einer Spec, Tests, Fixtures, Mock-Daten, Fake-Shop-Daten, Doku | **Grok** (über Claude mit `grok_task`, in Cursor oder in der Grok-CLI) |

Regeln:
- **Claude-Fenster früh starten**: um ca. 9:30 eine kurze Nachricht schicken. Dann setzt sich das Limit um ca. 14:30 zurück, mitten im Build.
- **Eine frische Session pro Aufgabe** (`/clear`). Lange Chats schicken bei jeder Nachricht den ganzen Verlauf mit.
- In Claude Code **`/ponytail`** immer an (minimaler Code), **`/caveman`** an, wenn die Usage knapp wird (aus für Pitch-Texte).
- Claude nur die nötigen Dateien zeigen, nicht das ganze Repo.
- Claude Code liest die Regeln aus `CLAUDE.md`, Cursor und die Grok-CLI aus `AGENTS.md`. Beide sagen den Agents dasselbe.
- Ist das Claude-Limit erreicht: mit Grok in Cursor weiterbauen.

### Was im Repo liegt

Ein Ordner pro Modul, ohne tiefere Verschachtelung. Ein Modul hat seine eigene `.gitignore` und Paketdatei (`pom.xml` oder `package.json`), projektweite Doku liegt in `docs/<modul>/`.

| Pfad | Inhalt |
|---|---|
| `backend/` | Spring Boot (Java 25): Login, Benutzer, DB (MSSQL), Proxy zur Wallet-API. Start und Details in `backend/README.md` |
| `wallet/` | Wallet-Modul (TypeScript): Safe, Proposals, Wächter-Checks, Agents, Fake-Shop, Test-Dashboard (`npm run api`, dann http://localhost:3001), Demo-Skript (`npm run demo`) |
| `frontend/` | Webseite und App (React + Vite + shadcn/ui) |
| `extension/` | Chrome-Extension (Bonus) |
| `tools/grok-mcp/` | MCP-Server: Claude ruft Grok über `grok -p` auf (kein API-Key nötig) |
| `tools/scratch-check/check.mjs` | Fuji-Bereitschafts-Check |
| `tools/scratch-check/wallet-proof.mjs` | Beweis ohne Gas: Proposal, 2 Signaturen offchain, Decode, Simulation, Zodiac-Check |
| `docs/backend/WALLET_INTEGRATION.md` | Wie das Backend die Wallet-API anbindet |
| `docs/frontend/DESIGN.md` | Design des Frontends |
| `docs/wallet/API.md` | HTTP-API des Wallet-Moduls für Frontend und Backend |
| `docs/wallet/RESEARCH.md` | Wallet-Recherche für Agents: geprüfte Adressen, Safe-SDK-API, Rezepte, wo man nachschaut |
| `docs/meetings/` | Meeting-Notizen |
| `DEMO.md` | Drehbuch für die Jury-Demo: Vorbereitung, Kosten, Ablauf, Notfallwege |
| `start-demo.sh` | Startet Wallet-API und Frontend im Echtmodus (`--reset`, `--backend`) |
| `README.md` | dieses Dokument: Projektkontext + Entscheidungen |
| `CLAUDE.md` | Regeln für Claude Code: welches Modell wofür, was an Grok delegiert wird |
| `AGENTS.md` | dieselben Regeln für Cursor, die Grok-CLI und andere Agents |
| `.claude/skills/` | Claude-Skills `/ponytail` (minimaler Code) und `/caveman` (kurze Antworten, spart Usage) |
| `.mcp.json` | bindet `tools/grok-mcp/` in Claude Code ein |
| `.env.example` | Vorlage für `.env` (RPC, Chain-ID, Safe, USDC, Keys) |

## Pitch in einem Satz

**Deine eigene Crypto-Wallet mit eingebautem Aufpasser – und ein Agent, der damit für dich einkauft.**

Slogan: *Dein Agent darf einkaufen – aber nie ohne Aufpasser.*

## Das Problem

- KI-Agents bekommen zunehmend eigenes Geld (Stablecoins, x402, AP2 usw.), um selbstständig zu bezahlen.
- Blockchain-Zahlungen sind endgültig: keine Rückbuchung, kein Chargeback. Fällt ein Agent (oder ein Mensch) auf eine Phishing-Seite oder einen Drainer rein, ist das Geld weg.
- Einem Agent allein vollen Zugriff auf eine Wallet zu geben, ist deshalb gefährlich. Und Menschen selbst signieren auch ständig Sachen, die sie nicht verstehen.

## Die Lösung

Eine **echte Self-Custody-Wallet** (Safe Multisig auf der Avalanche C-Chain), die der Mensch ganz normal selbst benutzt – und die gleichzeitig ein Einkaufs-Agent nutzen darf. Jede Bewegung braucht eine zweite Unterschrift vom **Wächter-Agent**.

Wer ist beteiligt:

1. **Mensch**: Besitzer der Wallet. Kann selbst senden, traden usw. – der Wächter signiert mit.
2. **Einkaufs-Agent** (Grok): bekommt einen Auftrag („Kauf Druckerpapier, max. 20 €“), sucht im Shop, vergleicht und fragt die Zahlung an. Kann allein kein Geld bewegen. **Das ist der Selling Point.**
3. **Wächter-Agent** (Grok): prüft **jede** angefragte Transaktion – egal ob vom Mensch oder vom Einkaufs-Agent – **mit eigenen Tools** und entscheidet selbst, welche er braucht. Gibt nur bei OK frei.
4. **Wallet** (Safe, 2-of-2: Mensch + Wächter): das harte Schloss. Ohne zweite Unterschrift geht nichts raus. Der Einkaufs-Agent ist **kein Owner** – er darf nur Vorschläge machen.

Beide Agents sind gleichwertig wichtig für den Pitch: Der Einkaufs-Agent macht es zu einem Agent-Projekt, der Wächter macht es sicher.

### Signatur-Regeln (Zielbild)

| Wer will Geld bewegen | Wer muss mitsignieren | Wann |
|---|---|---|
| Einkaufs-Agent | Wächter | sofort, wenn Grün |
| Mensch (Trade, Senden) | Wächter | sofort, wenn Grün |
| Gelb (egal von wem) | Mensch bestätigt in der App | nach Klick |
| **Notausgang**: Mensch allein | niemand | erst nach **7 Tagen Verzögerung** (Zodiac Delay Modifier) |

### Der Notausgang (7 Tage)

- Idee: Der Mensch muss **uns und dem Wächter nicht vertrauen**. Wenn er sein Geld raus will und der Wächter blockiert (Bug, Ausfall, er vertraut uns nicht mehr), kann er es allein abziehen – aber erst nach 7 Tagen.
- Warum die Verzögerung: Wird der Key des Menschen gestohlen, startet der Dieb den Notausgang. Der Wächter erkennt das und warnt sofort. In den 7 Tagen kann der echte Besitzer zusammen mit dem Wächter (schneller Weg, ohne Wartezeit) das Geld auf eine neue, sichere Wallet retten.
- Wir können Funds **nicht** einfrieren, nur einzelne Transaktionen blockieren. Wir sind also nie eine Gefahr für den User.
- ✅ **Mit Safe lösbar**: Der **Zodiac Delay Modifier** ist ein auditiertes Modul für Safe. Der Mensch wird als Modul hinter dem Delay eingetragen: Seine Transaktion kommt in eine Warteschlange und ist erst nach 7 Tagen ausführbar. Der normale Weg (Mensch + Wächter, 2-of-2) bleibt sofort. Die Owner können eine wartende Transaktion zusammen abbrechen. Die Zodiac-Contracts müssen auf Fuji evtl. selbst deployt werden. **Bleibt Bonus.**

### Ergebnis einer Prüfung

| Urteil | Bedeutung | Was passiert |
|---|---|---|
| 🟢 Grün | kleiner, normaler Vorgang | Wächter signiert, Transaktion läuft |
| 🟡 Gelb | ungewöhnlich (z. B. über Budget, neuer Empfänger) | Mensch bekommt Rückfrage in der App und bestätigt oder bricht ab |
| 🔴 Rot | Betrug / Drainer | blockiert, Wächter erklärt in einfacher Sprache warum |

## Warum das als „Agent“ zählt (wichtig für die Jury)

Das war die große Debatte im Meeting. Laut Event-Beschreibung: Agents, die Tools nutzen, Infos organisieren und ganze Prozesse selbst durchziehen. „No pitch decks, no slideware. Just agents that work.“ Die Preise sind Challenges, keine Kategorien.

- **Automation** = fester Ablauf (Regel 1 → Regel 2 → KI fragen → Ja/Nein). Zählt **nicht** als Agent.
- **Agent** = bekommt Ziel + Tools, entscheidet selbst den nächsten Schritt, schaut aufs Ergebnis, plant weiter.
- Faustregel: Kann man den Ablauf vorher als festes Flussdiagramm zeichnen, ist es eine Automation.
- Nur Wallet + Regel-Wächter → zählt nicht. **Wallet + Tool-Wächter + Einkaufs-Agent → zählt klar, auch für den Hauptpreis.**
- In der Demo sichtbar machen: Der Wächter geht bei verschiedenen Transaktionen **verschiedene Wege** (kleine Zahlung an bekannte Adresse → keine Simulation nötig; unbekannte Approve-Instruktion → simuliert, checkt Empfänger, blockiert).
- Fokus-Warnung aus dem Meeting: Nicht 70 % der Zeit in die Wallet stecken. Die Wallet ist die Basis, die Agents sind das, was bewertet wird.

## Abläufe

### A) Einkaufs-Agent kauft ein (Happy Path)

1. Mensch gibt dem Einkaufs-Agent einen Auftrag mit Budget.
2. Einkaufs-Agent ruft „Shop durchsuchen“ auf, vergleicht Angebote, wählt eins.
3. Einkaufs-Agent baut eine **Safe-Transaktion** (unsigniert) und legt sie als Proposal in unserem Backend ab. Die ID geht an den Wächter.
4. Wächter-Agent prüft mit Tools und urteilt Grün, Gelb oder Rot.
5. Grün: Wächter signiert (dazu die Mensch-Signatur, siehe „Rechte im Multisig“), dann `execTransaction` auf Avalanche. Gelb: App fragt den Menschen. Rot: abgelehnt + erklärt.
6. Die App zeigt alles live: was beide Agents denken, welche Tools sie aufrufen, das Urteil.

### B) Mensch nutzt die Wallet selbst

1. Mensch will senden oder traden (in der App).
2. App erstellt die Safe-Transaktion und signiert sie im Browser mit dem Key des Menschen (EIP-712).
3. Wächter prüft genau wie bei A) und signiert mit – oder blockiert (z. B. der Mensch ist selbst auf einen Drainer reingefallen).

## Tools der Agents

**Einkaufs-Agent**
- `search_shop(query)` – Produkte und Preise aus dem Fake-Shop
- `compare_offers(offers, budget)` – optional, kann auch das LLM selbst
- `propose_payment(recipient, amount, memo)` – baut eine Safe-Transaktion (USDC-Transfer) und legt das Proposal im Backend ab

**Wächter-Agent**
- `decode_transaction(proposal_id)` – Was steckt in den Calldata? (ERC-20 `transfer`, `approve`/`increaseAllowance`/`permit`, `setApprovalForAll`, Safe-Owner-Änderungen, unbekannte Contracts) – viem `decodeFunctionData`
- `simulate_transaction(tx)` – `eth_call` des Calls mit `from = Safe-Adresse`: läuft er durch, was gibt er zurück? (Kein Balance-Diff wie bei Solana; das Decoding fängt den Drainer)
- `check_recipient(address)` – Drainer-Liste, Whitelist, „schon mal bezahlt?“
- `check_limits(amount)` – Budget, Tageslimit
- `ask_human(question)` – Gelb-Rückfrage an die App
- `approve(proposal_id)` / `reject(proposal_id, reason)`

## Tech

### Entschieden

| Bereich | Entscheidung | Notizen |
|---|---|---|
| Chain | **Avalanche C-Chain, Fuji-Testnet** (Chain-ID 43113) | Pflicht für den Crypto-Track. EVM, also Ethereum-Tools. RPC `https://api.avax-test.network/ext/bc/C/rpc`, Explorer `testnet.snowtrace.io`. Solana verworfen |
| Wallet | **Safe** (`@safe-global/protocol-kit`) | auditiertes Multisig. **Auf Fuji geprüft (18.12.)**: Safe v1.4.1 und v1.3.0 sind deployt (SafeL2 v1.4.1 `0x29fcB43b46531BcA003ddC8FCB67FFE91900C762`) |
| Geld | **Test-USDC von Circle** | Fuji `0x5425890298aed601595a70AB815c96711a31Bc65` (geprüft: USDC, 6 Decimals). Faucet: faucet.circle.com → Avalanche Fuji. Gas: Test-AVAX |
| LLM | **Grok** (xAI) | ⚠️ **Kein API-Key**, nur 1 Monat Grok Premium gratis. Für die Agents im Produkt offen, siehe „Offene Entscheidungen“ |
| Demo-Shop | **eigener Fake-Shop** | echte Shops live sind zu riskant |
| Frontend | **React** (Vite empfohlen) + Tailwind + shadcn/ui | Mensch signiert live in unserer App. Sein Key liegt **nur auf seinem Gerät** (verschlüsselt mit Passwort), nie auf unserem Server. Beim Erstellen sieht er einmal seine Seed Phrase (12 Wörter) als Backup – so funktioniert jede Self-Custody-Wallet. Später optional Phantom/Hardware-Wallet als Schlüssel. Streamlit verworfen: Wallet-Signatur im Browser nur über Umwege, Look begrenzt. Verantwortlich: Janis (App, Website, Extension, Design) |

### Safe – was uns hilft

- **Multisig mit Owners + Threshold**: Owner = Mensch + Wächter, Threshold 2. Der Einkaufs-Agent ist kein Owner und kann darum nie allein oder mit dem Menschen am Wächter vorbei.
- Ablauf: `createTransaction` → Signaturen sammeln (EIP-712 über den `safeTxHash`, offchain in unserem Backend) → `executeTransaction`. Kein Safe Transaction Service nötig.
- **Allowance Module**: kleine Beträge ohne zweite Unterschrift (optional, für die Demo eher nicht).
- **Zodiac Delay Modifier**: 7-Tage-Verzögerung nur für den Notausgang (siehe oben).
- Doku: https://docs.safe.global · Avalanche: https://build.avax.network

### Stack – noch NICHT entschieden

Hintergrund: Die Avalanche- und Safe-Libraries sind TypeScript-first (`viem`, `@safe-global/protocol-kit`, x402). Java/Python haben zwar web3j/web3.py, aber kein gutes Safe-SDK. Das Team ist am stärksten in Java und Python. Ursprüngliche Idee aus dem Meeting: Spring-Boot-Backend.

| Option | Pro | Contra |
|---|---|---|
| **Alles TypeScript** | ein Stack, beste Avalanche/Safe-Libs, Frontend gleiche Sprache | nicht die stärkste Sprache des Teams |
| **Spring Boot + kleiner TS-Chain-Service** | Java für Logik/Agents, TS nur für Safe-Calls | zwei Services, mehr Schnittstellen |
| **Python (FastAPI) + kleiner TS-Chain-Service** | Python gut für Agent-Logik und LLM-Calls | ebenfalls zwei Services |

Egal welche Option: Die Chain-Interaktion (Safe-Transaktion erstellen, signieren, ausführen) läuft am einfachsten in TypeScript. Da Claude Code den Code schreibt, ist die Sprachkenntnis weniger wichtig als beim Selberschreiben.

### Keys und Sicherheit

- Jeder Beteiligte (Mensch, Einkaufs-Agent, Wächter) hat **einen eigenen EVM-Key** (Hex-Private-Key). Es gibt keine halben Keys; die Zwei-Unterschriften-Regel steckt im Safe. Test-Keys liegen in der `.env` des Repos (Adressen: Mensch `0xB30E…27b8`, Einkaufs-Agent `0x033d…8Db8`, Wächter `0x63Dc…E643`).
- Private Keys werden **nie verschickt**. Man signiert lokal und schickt nur die signierte Transaktion. Den Key des Menschen speichern wir nie.
- Agent-Keys aus `.env` laden, niemals committen.
- Für den Hackathon nur Test-Keys und Test-Geld.

## Demo für die Jury (Reihenfolge)

1. **Brav einkaufen**: Agent kauft Kugelschreiber für 1 USDC → Grün, bezahlt.
2. **Phishing-Shop (Highlight)**: Shop schmuggelt ein ERC-20 `approve(angreifer, MAX)` rein, das das ganze USDC-Guthaben freigibt → Wächter decodiert und simuliert, erkennt es → Rot, erklärt live warum. (Das ist der klassische Drainer auf EVM-Chains.)
3. **Zu teuer**: 6 USDC statt max. 5 USDC → Gelb, Mensch klickt.
4. **Mensch selbst** (optional): Mensch will an eine Drainer-Adresse senden → Wächter blockiert auch ihn. Zeigt, dass es eine echte Wallet ist, nicht nur ein Agent-Spielzeug.
5. **Bonus – Key gestohlen**: Notausgang mit 7 Tagen + Warnung. Nur wenn Zeit bleibt.

Genaues Drehbuch, Kosten und Notfallwege: [`DEMO.md`](DEMO.md). Start mit `./start-demo.sh --reset`.

Pitch-Argumente:
- Agentic Payments wachsen gerade stark (x402 von Coinbase, AP2 von Google, ACP von OpenAI/Stripe, Visa/Mastercard).
- Blockchain-Zahlungen sind endgültig, deshalb braucht es Schutz **vor** der Zahlung.
- Self-Custody: Wir können nie an dein Geld und nichts einfrieren.
- Ehrlich bleiben: Der Markt ist früh, ein großer Teil des x402-Volumens sind noch Tests.

## Shop / Zahlungsziel

- Für die Demo einen **eigenen Fake-Shop** bauen (inkl. einer Phishing-Variante für Demo 2).
- Idee: Der Fake-Shop spricht das **x402-Format** (Server antwortet `402 Payment Required`, der Agent zahlt, dann kommt das Produkt). x402 unterstützt Avalanche Fuji (Netzwerk `avalanche-fuji`, USDC; Facilitators z. B. PayAI, Ultravioleta, thirdweb).
- ⚠️ Echtes x402 braucht eine EIP-3009-Signatur vom Zahler; ein Safe als Zahler braucht dafür ERC-1271 – riskant für 6 Stunden. **Demo**: Shop antwortet mit 402 + JSON (Preis, Empfänger), die Zahlung läuft als normale Safe-USDC-Überweisung durch den Wächter. Echtes x402 nur im Pitch.
- Echte Ziele für die Zukunft (nur Pitch): Shopify (USDC-Checkout), Bitrefill (Gutscheine), x402-APIs.

## Ideen für später (nur Pitch, nicht bauen)

- **Gutschein-Brücke**: Shops ohne Crypto (z. B. Mediamarkt) → Agent kauft mit Crypto einen Gutschein und zahlt damit. Probleme: Viele Shops (Amazon) verlangen trotzdem eine Karte; ein Pool mit Restguthaben anderer User ist rechtlich heikel (fremdes Geld verwalten, KYC, Geldwäsche-Muster). Höchstens als Vision erwähnen.
- **Business-Modell**: AI-Credits. User lädt Guthaben auf, pro Agent-Call wird etwas abgezogen, wir nehmen einen kleinen Aufschlag. Monatsabo eher nicht. Für den Hackathon egal.
- **Mehrere Wallets / Import per Private Key** (wie Phantom): gestrichen.

## Team (4 Leute)

**Rollen = Verantwortung, nicht Isolation.** Jede Person „besitzt“ einen Bereich, aber Wächter und Einkaufs-Agent werden eng abgestimmt gebaut (Meeting-Wunsch: damit sie zusammenpassen).

| Bereich | Verantwortlich für |
|---|---|
| Wallet (Rodi) | Safe-Setup auf Fuji, Keys, Test-AVAX/USDC, Helper für propose/sign/execute |
| Einkaufs-Agent | Grok-Agent + Tools, Fake-Shop |
| Wächter-Agent | Grok-Agent + Tools: decode, simulate, Empfänger, Limits, approve/reject |
| App + Demo | Live-Ansicht, Wallet-Ansicht für den Menschen, Phishing-Shop, Pitch, Design |

**Damit das klappt:** Vor 12:00 die **Schnittstellen** festlegen – welche Endpoints/Events zwischen Agent → Wächter → Wallet → App, welche Felder. Dann kann parallel gebaut werden und es passt am Ende zusammen.

## Zeitplan (Build-Phase 12:00–18:00)

| Zeit | Phase | Fertig, wenn … |
|---|---|---|
| 12:00–12:30 | Setup | Repo + `.env`, Grok-CLI-Login, Fuji-Check grün, Test-AVAX + Test-USDC |
| 12:30–14:00 | Kern: Wallet | Safe erstellt, eine USDC-Zahlung per Propose → 2 Signaturen → Execute geht durch (auf Snowtrace sichtbar) |
| 14:00–16:00 | Beide Agents | Einkaufs-Agent kauft im Fake-Shop, Wächter entscheidet mit Tools Grün/Gelb/Rot |
| 16:00–17:00 | Demo-Flow | App zeigt alles live, Phishing-Shop wird blockiert |
| 17:00–18:00 | Proben + Pitch | Demos 1–3 geprobt. Bonus nur, wenn um 17:00 alles läuft |

Wichtigstes Ziel: eine **live laufende Demo**. Lieber Schritt 8 von 10 sauber als alles halb.

## Gestrichen / Bonus

- ❌ **Steuer-KI** (KESt-Vorschau): gestrichen.
- ❌ **Gutscheine, Multi-Wallet, Key-Import**: gestrichen (siehe „Ideen für später“).
- ⏳ **Notausgang** (7 Tage): nur Bonus, mit Zodiac Delay Modifier machbar.
- ⏳ **Chrome-Extension**: nur Bonus (z. B. rotes Warn-Popup auf der Phishing-Seite).

## Offene Entscheidungen

**Heute / vor dem Build**
- [ ] **Stack** (siehe Tabelle oben).
- [ ] **LLM für die Agents im Produkt**: Ohne API-Key können Einkaufs-Agent und Wächter Grok nicht per API aufrufen. Optionen: (a) Orga gibt doch API-Credits, (b) Backend ruft `grok -p --json-schema …` auf, die Wächter-Tools als MCP-Server für die Grok-CLI (geht für die Demo, jeder Call dauert ein paar Sekunden), (c) anderes Modell, falls erlaubt (Frage 2).
- [ ] **Schnittstellen** zwischen den Bereichen festlegen.
- [ ] **Rechte im Multisig**: 2-of-2 (Mensch + Wächter) heißt, jeder Agent-Kauf braucht auch die Mensch-Signatur. Optionen: Mensch-Signatur bei Grün automatisch aus der App, oder Allowance Module für kleine Beträge. Für die Demo: App signiert bei Grün automatisch.
- [ ] **Shop-Format**: x402-Fake-Shop oder einfache JSON-Produktliste?
- [ ] **Trading durch den Menschen**: echte Swaps gibt es auf Fuji kaum → für die Demo auf „Senden“ beschränken oder Swap mocken?

**Morgen mit dem Team klären**
- [x] **Netzwerk**: Fuji-Testnet (Safe deployt, geprüft). ⚠️ Test-AVAX **sofort** holen: Builder-Hub-Faucet (build.avax.network, Account nötig) oder Coupon von Guild; max. 2 AVAX/Tag.
- [x] **Geld**: Test-USDC von Circle auf Fuji.
- [ ] **Spending Limit nutzen?** Kleine Beträge ohne Wächter oder jede Zahlung durch den Wächter? Für die Demo ist „jede Zahlung durch den Wächter“ sichtbarer.
- [x] **Notausgang**: Zodiac Delay Modifier (Bonus).
- [ ] **Wer pitcht?**
- [ ] **Welche Challenges?** Hauptpreis + Crypto-Track gleichzeitig möglich? (Orga fragen)

## Zwei Dinge zum Checken (mit Safe beide gelöst)

1. **Notausgang**: Mit Squads nicht direkt machbar, mit Safe über den Zodiac Delay Modifier schon (siehe oben). Bleibt Bonus.
2. **Wächter umgehen**: Der Einkaufs-Agent ist kein Safe-Owner, Owner sind nur Mensch + Wächter bei Threshold 2. Der Wächter muss also immer mitsignieren.

## Fragen an die Orga (morgen 10:00, vor dem Team-Lock um 12:00)

1. Dürfen wir vorbereiteten Code / ein Grundgerüst mitbringen, oder muss alles ab 12:00 entstehen? **← wichtigste Frage**
2. Müssen wir Grok verwenden oder sind andere Modelle erlaubt?
3. Was geben wir um 18:00 ab: Repo, Video oder nur Live-Demo?
4. Bewertungskriterien und Jury: eher Tech oder Business?
5. Kann ein Projekt beim Hauptpreis **und** beim Crypto-Track antreten?
6. Wie lange dauert die Demo pro Team, am Tisch oder auf der Bühne?
7. Crypto-Track (Crypto Club Vienna / Team1): Reicht Fuji-Testnet? (Laut Track-Text: ja, Mainnet oder Testnet.) Haben sie Fuji-Faucet-Coupons?
8. Wie viele Grok-Credits pro Team, gibt es Rate-Limits?
9. Dürfen wir Claude auch nutzen?
10. ~~Kriegt man einen API key?~~ **Nein**: nur 1 Monat Grok Premium gratis. Nachfragen: Gibt es doch API-Credits für die Agents im Produkt?
11. Gibts was veganes zu essen?

## Event-Fakten

- **Grok Build Hackathon Vienna** (früher „Cursor Hackathon Vienna“), Fr 18.12.2026, WU Wien Library & Learning Center, Welthandelsplatz 1, 1020 Wien.
- 10:00 Einlass · **12:00–18:00 Build** · 18:00–19:30 Judging + Essen · 19:30–20:30 Gewinner + Demos · 21:00 Ende.
- Teams: solo bis 4 Leute, **ab 12:00 gesperrt**. Alle Mitglieder müssen registriert sein.
- Credits vor Ort: alle Grok-Modelle, Grok Build, Grok Bot, Mazed. In der Praxis: 1 Monat Grok Premium gratis, **kein API-Key**.
- Preise: 1. Platz 1.500 € (bester AI Agent) · Mazed 1.000 € + 500 € Credits (Voice/Video-Agent auf Mazed) · Imploa 1.000 € (geteilter Workspace mit AI-Coding-Agents, ohne Terminal) · **Crypto 500 €: „Onchain agents“** (Crypto Club Vienna + Team1).
- **Crypto-Track „Onchain agents“**: Agents, die auf **Avalanche** Transaktionen machen, sich koordinieren und Wert schaffen. Pflicht: Avalanche (Mainnet oder Testnet) mit funktionierendem Prototyp, **und** Einreichung im **Team1 Ecosystem Hub** (Avalanche Builder Hub: Team, GitHub-Repo, Slides). Bewertet werden laut ähnlichen Team1-Hackathons Value Proposition, technische Komplexität und Nutzung von Avalanche-Technologie.
- Hosts: Muhlis Olcay (auch CEO von Mazed), Abdul Basit Banbhan, Daria Rybakova.
