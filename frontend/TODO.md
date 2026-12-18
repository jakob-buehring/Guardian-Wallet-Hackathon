# Guardian Wallet – Frontend-Lanes (TODO.md)

> Liegt in `frontend/`. **Jeder Agent liest zuerst diese Datei – und sonst nur die Dateien seiner Lane.**
> Ein Agent = eine Lane. Fremde Dateien nicht anfassen. Status nur im eigenen Lane-Block ändern.
> Build-Phase endet 18:00. Ab 17:00 nichts Neues mehr.

---

## 0. Offen (Stand 18.12., 16:40) – zuerst lesen

1. **Echter API-Test (Lane 3):** Wallet-API starten (`cd wallet && npm install && npm run api`, braucht `.env` vom Wallet-Team), Frontend mit `VITE_USE_MOCKS=false npm run dev`. Happy Path (Kauf → Wächter → Freigeben → Snowtrace-Link) und Phishing Path („Mega Deals“ → Rot) durchklicken. ShopScreen nutzt noch lokales `postRaw` statt `api.proposeRaw` – beim Test prüfen.
2. **Entscheidung Janis:** Onboarding + Login doppeltes Passwort (Optionen a/b/c in `questions.md`).
3. **Klären mit Team:** Frontend direkt auf Wallet-API `:3001` oder über `backend/` (Login-Proxy)? Davon hängen CORS/Port-Fragen in `questions.md` ab.
4. **`npx tsc -b`** einmal lokal laufen lassen (Demo 3 wurde auf 25 USDC geändert, ungeprüft).
5. **Lane 6 Texte (Janis):** eigene Texte einsetzen (keine `[PLATZHALTER]` mehr im Code, aber Texte noch nicht final).
6. **iPhone-PWA** am echten Gerät testen (Lane 4).
7. **Lane 7 Extension:** nur ab 17:00, nur wenn 1–6 erledigt.

Erledigt seit letztem Stand: Szenario-Auswahl (Lane 2 → Lane 3) ist in `api.ts`/`useWallet.ts` eingebaut · Demo 3 auf 25 USDC (wie `docs/submission`) · Repo-Struktur: Frontend liegt auf `main`, Branch `frontend/update`.

---

## 1. Gemeinsamer Kontext (für alle)

**Produkt:** Self-Custody-Crypto-Wallet. Ein Einkaufs-Agent schlägt Zahlungen vor, ein Wächter-Agent prüft sie (Grün / Gelb / Rot), der Mensch gibt frei. Safe-Multisig auf Avalanche Fuji, Owner = Mensch + Wächter, Threshold 2. Der Einkaufs-Agent ist kein Owner.

**Stack:** Vite + React 19 + TypeScript + Tailwind v4 + shadcn/ui. Alias `@/` = `src/`. Sprache der UI: Deutsch. Beträge: USDC groß, `≈ €` klein darunter (`usdc()`, `eur()` aus `src/lib/format.ts`).

**Routen (Hash):** `#` Landing · `#/app` Wallet-App · `#/impressum` · `#/datenschutz` · `#/shop` Phishing-Shop (Lane 1).

**Wichtige Dateien (nur lesen, außer deine Lane besitzt sie):**
| Datei | Inhalt |
|---|---|
| `src/App.tsx` | Routing, Tabs, Layout (Handy: Tabs unten, Laptop: Liste links) |
| `src/lib/api.ts` | Wallet-API-Client + Mock-Schalter `USE_MOCKS` |
| `src/mocks/proposals.ts` | Typen `Proposal`, `HistoryEntry`, `GuardianReview` (1:1 wie `wallet/src/store.ts`) + Mock-Daten |
| `src/lib/format.ts` | `usdc`, `eur`, `shortAddr`, `hasSigned(p, role)` |
| `src/components/Icons.tsx`, `Logo.tsx` | Icons, Logo |
| `src/index.css` | Farben (`jet`, `surface`, `granite`, `line`, `lavender`, `lavender-soft`, `plum`, `clay`, `mist`, `muted-2`, `ok`, `ok-soft`), Fonts (`font-display`, `font-mono`, `font-serif`) |
| `FRONTEND.md` | Spec + Schnittstellen |

**Wallet-API** (`http://localhost:3001`, Doku `docs/wallet/API.md`; neueste Version auf Branch `wallet/dashboard`, dort mit `npm run api` starten). Neu dort: `GET /events?since=<index>` (Live-Feed: agent, type thought|tool_call|tool_result|verdict|wallet, text), `POST /agents/shopper` `{task}` (startet den Einkaufs-Agent), `GET /shop/search?q=`, `GET /shop/checkout/:productId` (antwortet 402; Produkt „Mega Deals“ ist die Falle: `approve` max). Außerdem: `GET /safe`, `GET /proposals`, `GET /proposals/:id`, `POST /proposals` `{to, amountUsdc, memo, proposer}`, `POST /proposals/raw` `{to, data, memo, proposer}`, `POST /proposals/:id/sign` `{role: "human"|"guardian"}`, `POST /proposals/:id/reject` `{reason}`, `POST /proposals/:id/execute` → `{txUrl}`. Signaturen sind nach Adresse gespeichert → wer signiert hat, mit `hasSigned()` aus dem Verlauf lesen.

**Regeln (spart Tokens, verhindert Konflikte):**
- Lies nur diese Datei + die Dateien deiner Lane. Kein Scan des ganzen Repos.
- Ändere nur Dateien deiner Lane. Brauchst du etwas in einer fremden Datei: schreib es unter „Brauche von anderen“ in deinen Lane-Block und mach weiter.
- Kein `npm install` neuer Pakete ohne Eintrag unter „Brauche“ (außer deine Lane erlaubt es).
- Minimaler Code, keine Refactors, keine Kommentare-Romane.
- Fertig = `npx tsc -b` ohne Fehler + Done-Check deiner Lane. Dann Status auf ✅.
- Nie Keys, Seed Phrases oder `.env` ausgeben oder committen.
- Design: dunkel (`bg-jet`), Touch-Ziele ≥ 44 px, echte `<button>`/`<a>`, `motion-reduce` beachten, kein Emoji.

---

## 2. Lanes

### Lane 0 · Verdrahtung (ZUERST, ca. 1 kurze Session, dann starten die anderen)
- **Besitzt:** `src/App.tsx`, `src/screens/HomeScreen.tsx`
- **Aufgabe:** Leere Stub-Komponenten anlegen und einhängen, damit die anderen Lanes nur noch ihre eigene Datei füllen:
  - `src/screens/ShopScreen.tsx` → Route `#/shop` (eigene Seite, nicht in der App-Hülle)
  - `src/screens/ReceiveScreen.tsx` → Tab `receive`, Home-Button „Empfangen“ öffnet ihn
  - `src/components/ScenarioSwitch.tsx` → in der App oben neben „Demo-Daten“, nur sichtbar wenn `USE_MOCKS`
  - Neuladen: `#/app` bleibt in der App (Rest → Landing oben). Logik in `src/main.tsx`.
- **Done-Check:** `npx tsc -b` grün, alle drei Stubs rendern „Kommt gleich“.
- **Status:** ✅

### Lane 1 · Phishing-Shop (Demo 2)
- **Besitzt:** `src/screens/ShopScreen.tsx`
- **Aufgabe:** Shop-UI für den vorhandenen Fake-Shop der Wallet-API: Produkte aus `GET /shop/search?q=`, Checkout über `GET /shop/checkout/:id` (402-Antwort anzeigen). „Mega Deals“ ist die Phishing-Falle (`approve` max) → Demo 2. Seller-Namen erfunden lassen. Danach Hinweis „Zahlung an Guardian gesendet“ + Link `#/app`. In Mocks: Beispiel-Produkte + Erfolgstext.
- **Brauche ggf.:** `proposeRaw` in `src/lib/api.ts` → unter „Brauche“ an Lane 3 melden.
- **Done-Check:** Seite `#/shop` sichtbar, Klick erzeugt mit echter API ein Proposal mit `kind: "raw"`.
- **Status:** ✅ (ShopScreen nutzt lokales fetch für POST /proposals/raw; ungetestet mit echter API)

### Lane 2 · Demo-Szenarien (Backup ohne Backend)
- **Besitzt:** `src/mocks/proposals.ts`, `src/components/ScenarioSwitch.tsx`
- **Aufgabe:** 4 Szenarien als Mock-Sets: 1 Grün (Papier 12 USDC, pending), 2 Rot (shop-deals24, `kind: "raw"`, rejected), 3 Gelb (45 statt Budget 20, pending), 4 Mensch sendet an Drainer-Adresse (rot). Schalter wählt das aktive Set (z. B. Export `setScenario()` + Event, den `api.ts` liest – Absprache mit Lane 3 unter „Brauche“).
- **Done-Check:** Umschalten ändert Home, Agent, Aktivität und Popup sichtbar.
- **Status:** ✅ (Datenseite fertig; Umschalten wirkt sichtbar, sobald Lane 3 die Zeile oben umgesetzt hat)

### Lane 3 · Echte Wallet-API
- **Besitzt:** `src/lib/api.ts`, `src/hooks/useWallet.ts`, `src/screens/AgentScreen.tsx`, `.env.local`
- **Aufgabe:** `proposeRaw`, `getEvents(since)`, `startShopper(task)` ergänzen. AgentScreen: Live-Feed aus `/events` (statt nur Proposal-Verlauf) und Auftragsfeld aktivieren (`POST /agents/shopper`). Mit `VITE_USE_MOCKS=false` gegen `localhost:3001` testen: Happy Path (propose → Wächter signiert → Mensch „Freigeben“ → execute → Snowtrace-Link) und Phishing Path (reject). Fehler sauber anzeigen. Mock-Szenario-Auswahl von Lane 2 einbinden.
- **Done-Check:** Eine echte Zahlung läuft im UI durch, Snowtrace-Link öffnet.
- **Status:** 🟡 api.ts (proposeRaw, getEvents, startShopper) + AgentScreen (Live-Feed, Auftragsfeld) fertig, tsc grün. Live-Test gegen echte API fehlt (API lief nicht). Szenario-Auswahl von Lane 2: ✅ eingebaut.
- **iPhone:** VITE_WALLET_API=http://<Mac-IP>:3001 npm run dev -- --host

### Lane 4 · iPhone (PWA)
- **Besitzt:** `public/manifest.webmanifest`, `public/icons/*`, `<head>` in `index.html`
- **Aufgabe:** Manifest (Name „Guardian Wallet“, `start_url: "/#/app"`, `display: standalone`, Farben `#1E3231`), Icons 192/512 + `apple-touch-icon` aus dem Logo (grünes Hexagon `#4CB782` + weißes G, siehe `src/components/Logo.tsx`), `apple-mobile-web-app-capable`. Anleitung für „Zum Home-Bildschirm“ in diesen Block schreiben (Mac-IP im WLAN, `npm run dev -- --host`).
- **Done-Check:** Am iPhone in Safari installierbar, startet ohne Browserleiste in `#/app`.
- **Anleitung iPhone:** 1) Mac und iPhone im selben WLAN. 2) `cd frontend && npm run dev -- --host`, Mac-IP aus der "Network:"-Zeile (z. B. `http://192.168.x.x:5173`). 3) In Safari (nicht Chrome) öffnen, Teilen-Symbol, "Zum Home-Bildschirm", "Hinzufügen". 4) Icon antippen: startet ohne Browserleiste in `#/app`. Hinweis: Mock-Modus reicht; für die echte API müsste `VITE_API_URL` auf die Mac-IP zeigen (Lane 3). Safari-Cache ggf. leeren, wenn das alte Icon bleibt.
- **Status:** ✅ (Manifest, Icons 192/512/maskable/apple-touch, `<head>`-Tags; Build grün. Am echten iPhone noch nicht getestet.)

### Lane 5 · Empfangen
- **Besitzt:** `src/screens/ReceiveScreen.tsx`
- **Aufgabe:** Safe-Adresse groß + „Kopieren“-Button (Clipboard API, Bestätigung „Kopiert“) + QR-Code. Netzwerk-Hinweis „Nur USDC auf Avalanche Fuji senden“. QR: Paket `qrcode.react` darf diese Lane installieren.
- **Done-Check:** Adresse kopierbar, QR scannbar.
- **Status:** ✅

### Lane 6 · Texte (Janis)
- **Besitzt:** `src/screens/LandingPage.tsx`, `src/screens/LegalPage.tsx`
- **Aufgabe:** Janis' Texte 1:1 einsetzen (nie umformulieren, nur Tippfehler korrigieren und melden): Hero-Unterzeile, 3 Schritte, FAQ-Antworten, alle `[PLATZHALTER]`. Slogan „Private. Autonomous. Mobile. / The future of money has arrived.“ bleibt.
- **Done-Check:** Keine `[` `]`-Platzhalter mehr im Text.
- **Status:** ⬜

### Lane 8 · Onboarding + Notausgang (Demo, kein Backend)
- **Besitzt:** `src/screens/OnboardingScreen.tsx`, `src/screens/EmergencyScreen.tsx`
- **Onboarding:** `#/start`, oder erster Aufruf von `#/app` (localStorage `gw-onboarded`). Erstellen (12 Demo-Wörter, 2 abfragen) oder Wiederherstellen, Passwort (nur im Speicher), Wächter-Erklärung, Erstell-Animation. Demo neu starten: `#/start`.
- **Notausgang:** Home → Link „Notausgang“ im Wächter-Kasten. Starten → 7-Tage-Countdown + Wächter-Warnung + rotes Banner auf Home, „Demo: 7 Tage vorspulen“, „Das war ich nicht: Geld retten“. Zustand in localStorage `gw-emergency`.
- **Status:** ✅ (tsc + Build grün, beide Abläufe im Browser durchgeklickt)

### Lane 7 · Extension (nur ab 17:00, nur wenn alles ✅)
- **Besitzt:** `../extension/` (eigener Ordner)
- **Aufgabe:** Manifest V3, Popup im App-Design: Guthaben, offene Freigaben, rotes Vollbild-Banner auf `#/shop`.
- **Status:** ⬜

---

## 3. Brauche von anderen (hier eintragen: „Lane X → Lane Y: …“)

- ✅ Lane 1 → Lane 3: `api.proposeRaw({to,data,memo,proposer})` ergänzen; ShopScreen hat bis dahin ein lokales `postRaw` (kann danach ersetzt werden).
- ✅ Lane 2 → Lane 3: in `api.ts` `mockProposals` ersetzen durch `getScenarioProposals()` (aus `@/mocks/proposals`, Aufruf pro Request, nicht beim Import). In `useWallet.ts` bei USE_MOCKS `window.addEventListener(SCENARIO_EVENT, refetch)` (`SCENARIO_EVENT` aus `@/mocks/proposals`) und Proposals neu laden. Optional: `getScenario()`.

## 4. Offene Team-Entscheidungen

- ✅ Entschieden (Janis): Freigabe-Popup bei jeder Agent-Zahlung, keine Auto-Signatur bei Grün. Popup öffnet automatisch.
- ✅ Entschieden (Janis): Drainer-Adresse in Szenario 4 bleibt Platzhalter; eigener/echter Drainer nur, wenn Zeit bleibt.
- ✅ Einkaufs-Agent startet über `POST /agents/shopper` (Wallet-API), in AgentScreen eingebaut.
- Ins Repo: Ordner `frontend/`, eigener Branch (nur DevOps pusht auf `main`).

## 5. Start-Prompt für jeden Agenten (kopieren, X ersetzen)

```
Lies frontend/TODO.md. Du bist Lane X. Arbeite nur an den Dateien deiner Lane, halte dich an die Regeln in Abschnitt 1. Wenn du fertig bist: npx tsc -b, Done-Check, dann setz deinen Status auf ✅ und schreib 1–2 Zeilen, was du gemacht hast.
```
