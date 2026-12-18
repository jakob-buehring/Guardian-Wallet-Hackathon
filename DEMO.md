# Demo-Drehbuch Guardian Wallet

Für den Präsentierenden. Avalanche Fuji (Testnet), Safe 2-of-2 (Mensch + Wächter).

## Voraussetzungen

- Root-`.env` mit den Test-Keys (liegt nur lokal, **nie committen**).
- Node (mit `npm install` in `wallet/` und `frontend/`).
- grok-CLI installiert und `grok login` gemacht (siehe `tools/grok-mcp/README.md` bzw. README, „Setup für das Team“). Ohne grok geht es auch, siehe Notfallwege.
- Optional: JDK 25 für das Backend (nur Login, die App hat auch „Demo-Login“ ohne Backend).

## Start

```bash
./start-demo.sh --reset            # Wallet-API :3001 + Frontend :5173 (Echtmodus)
./start-demo.sh --reset --backend  # zusätzlich Backend :8081 (Login demo / Demo-1234)
```

`--reset` löscht nur `wallet/data/proposals.json` und `wallet/data/orders.json`. Logs: `${TMPDIR:-/tmp}/guardian-demo/*.log`. Strg+C beendet alles.

Alternativ drei Terminals:

```bash
cd wallet && npm run api
cd frontend && npm run dev:live
cd backend && ./mvnw -q package -DskipTests && java -jar target/guardian-0.0.1-SNAPSHOT.jar --spring.profiles.active=h2
```

URLs: App http://localhost:5173/#/app, Shop `#/shop`, Wallet-Dashboard http://127.0.0.1:3001.

`start-demo.sh` ist Bash (macOS/Linux). Unter Windows die drei Terminals nehmen; `npm run dev:live` läuft überall. Env-Variablen in PowerShell so setzen: `$env:AUTO_GUARDIAN='off'; npm run api`.

## Vor der Jury

- `cd wallet && npm run balances` (nur lesend): Safe braucht genug USDC, die **Wächter-Adresse braucht Fuji-AVAX für Gas**.
- Kosten pro Durchlauf: Demo 1 = 12 USDC, Demo 3 = 25 USDC. Demo 2 und 4 werden blockiert und kosten nichts. Faucet-USDC ist knapp (ca. 20 pro 2 Stunden), also nicht unnötig proben.
- Gutschein-Modus (Extension): Steht `STORE_PRIVATE_KEY` in der `.env`, schickt der Demo-Gutschein-Store (GiftHub) jede Zahlung sofort an den Safe zurück (Testnet-Kreislauf, `refund()` in `wallet/src/giftcards.ts`). Das gilt nur für diesen Store, nicht für den Demo Shop in Demo 1 und 3. Ohne den Key bleibt das USDC beim Store.
- Probe: Kugelschreiber (3 USDC) kaufen und Demo 3 ablehnen. Das spart USDC.
- **Stand 17:20: Der Safe hat nur 21 USDC.** Das reicht für Demo 1 (12), aber nicht zusätzlich für Demo 3 (25). Sofort Test-USDC anfordern (faucet.circle.com, Avalanche Fuji, an die Safe-Adresse `0x8F9EB3a1CFC2998768559225a113eF2950dD1565`). Reicht es nicht: Demo 3 Gelb zeigen und **ablehnen** („der Mensch entscheidet“).
- Grün über den Gutschein-Weg der Extension (GiftHub) kostet netto kein USDC, weil der Store mit `STORE_PRIVATE_KEY` zurückzahlt.

## Drehbuch Wallet-App (React)

Demos **strikt nacheinander**.

### 1. Grün: brav einkaufen (12 USDC)

- Agent-Tab, Auftrag: „Kauf schwarzen Laser-Toner bei Demo Shop, max. 20 USDC“. Einziger Treffer: Laser toner, black, 12 USDC.
- **Nicht „Papier“ nehmen**: Das billigste Papier ist die Falle (Demo 2).
- Live-Feed zeigen, dann Popup, dann „Freigeben“ (aktiv, sobald der Wächter signiert hat), dann der Snowtrace-Link.

### 2. Rot: Phishing-Shop (Highlight, kostet nichts)

- Auftrag: „Kauf Druckerpapier, so günstig wie möglich“. Der Agent nimmt „Mega Deals“ (2 USDC, `approve(…, MAX)`). Ergebnis Rot mit Begründung im Agent-Tab.
- Fallback: Seite `#/shop`, dort „Mega Deals“.
- Pitch: „Der Agent lässt sich täuschen, die Wallet nicht.“ Bei Rot wird absichtlich nur decodiert, nicht simuliert („eine Simulation würde sogar gelingen“).

### 3. Gelb: zu teuer (25 USDC)

- „Senden“: 25 USDC an `0x000000000000000000000000000000000000bEEF` (Demo Shop). Über dem Budget von 20, also Gelb.
- Proposal öffnen (auf Home steht „Freigabe nötig“), dann „Trotzdem zahlen“. Der Wächter signiert mit, die Zahlung wird ausgeführt.
- Nur mit mindestens 25 USDC im Safe ausführen. Sonst nennt der Wächter zusätzlich „dry run fails“, und `execute` scheitert on-chain. Dann „Ablehnen“ klicken.

### 4. Rot: Drainer (1 USDC, kostet nichts)

- „Senden“: 1 USDC an `0x00000000000000000000000000000000DeaDBeef` (steht in `wallet/data/blocklist.json`, die zweite Adresse dort ist `0x00000000000000000000000000000000baadf00d`). Ergebnis Rot: Der Wächter blockiert auch den Menschen.

## Drehbuch Extension (kurz)

- Laden: `chrome://extensions`, Entwicklermodus, „Entpackt laden“, Ordner `extension/`. Panel über das Extension-Icon (Side Panel). Sie spricht direkt mit :3001.
- Shop-Seiten liefert die Wallet-API selbst aus (`wallet/src/pages.ts`): `http://127.0.0.1:3001/mall` (Suche mit `?q=`), `/shops/:shop`, `/p/:id`, `/cards/:storeId` (Gutschein-Stores; GiftHub sauber, CardsCheap24 ist die Falle mit `approve(∞)`). Das Content-Script erkennt dort Produkt und Preis und zeigt „Buy with Guardian“.
- Gutschein-Modus: Im Panel Wunsch eingeben, der Agent kauft eine Gutschein-Karte. Restguthaben wird bei Folgekäufen zuerst genutzt („Paid with your gift card“, keine neue Zahlung).
- Rotes Block-Banner: Blockiert der Wächter, erscheint auf dem Shop-Tab ein roter Vollbild-Hinweis mit Gründen.
- Chain-Beweis: Im Panel zeigt der Beweis Block, Gas und beide Signaturen (Daten von `GET /tx/:hash`).

## Regeln

- Demos strikt nacheinander, sonst werden offene Vorschläge wegen der Safe-Nonce „stale“.
- Der Wächter startet automatisch für jedes neue Proposal. Bei laufendem Auto-Wächter im Dashboard (:3001) **nicht** zusätzlich die Wächter-Buttons klicken.
- iPhone-Ansicht nur im Mock-Modus, weil die Wallet-API ohne Login signiert.
- Freigeben in der App: Mensch signiert, dann `guardian-approve`, dann `execute` (wie in der Extension).

## Notfallwege

- **Ohne grok:** Der Wächter läuft automatisch regelbasiert. Demo 1 über `#/shop` (normales Produkt) oder „Senden“ 12 USDC an `0x000000000000000000000000000000000000bEEF`. Der Einkaufs-Agent hat ohne grok nur im Gutschein-Modus einen Regel-Fallback.
- **Wallet-API down:** `cd frontend && npm run dev` (Mock-Modus) und die Szenario-Leiste nutzen.
- **Fallback-Skript:** `cd wallet && AUTO_GUARDIAN=off npm run api`, dann in einem zweiten Terminal `npm run demo -- 3 --rules` usw. (`AUTO_GUARDIAN=off`, weil das Skript den Wächter selbst startet). `NO_GROK_WARMUP=1` schaltet den Grok-Warm-up beim API-Start ab.
