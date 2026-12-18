# Frontend-Spec (`frontend/`) – Guardian Wallet

Verantwortlich: Janis. Backend + Agents bauen die anderen. Design-Richtung folgt (Referenzen von Janis).
Basis: README.md (Avalanche Fuji, Safe 2-of-2 Mensch + Wächter, Einkaufs-Agent ist kein Owner, USDC).

## 1. Screens

| Route | Zweck | Priorität |
|---|---|---|
| `/agent` | **Live-Ansicht**: Auftrag eingeben, Einkaufs-Agent + Wächter nebeneinander, Urteil-Karte | 1 (Demo-Herz) |
| `/` | Dashboard: Safe-Adresse, USDC-Guthaben, Owner + Threshold, Verlauf mit Snowtrace-Links | 2 |
| `/send` | Mensch sendet USDC selbst → geht auch durch den Wächter | 3 |
| `/onboarding` | Wallet erstellen (12 Wörter, Passwort) oder Key importieren | 4 |
| `/unlock` | Passwort eingeben, Key im Speicher entsperren | 4 |
| `/shop/phish` | Phishing-Shop (erfundene Marke) für Demo 2 | 5 |
| Extension | rotes Warn-Popup auf der Phishing-Seite | Bonus |
| Notausgang | Zodiac-Delay-Ansicht mit 7-Tage-Countdown | Bonus |

Überall sichtbar: **Gelb-Dialog** (Mensch bestätigt oder bricht ab) + **Signatur-Anfrage** (App signiert bei Grün automatisch).

## 2. Lebenslauf einer Zahlung (State Machine)

```
proposed → checking → green ──────────────→ signing → executing → executed
                    ├→ yellow → waiting_human ─┬→ signing …
                    │                          └→ rejected
                    └→ red → rejected
(jede Stufe kann → failed, mit Fehlertext)
```

- `checking`: Wächter arbeitet → Live-Feed zeigt seine Tool-Calls.
- `green`: App signiert die Safe-Transaktion automatisch mit dem Mensch-Key (Demo-Regel aus README).
- `yellow`: App öffnet Gelb-Dialog. Erst nach Klick signiert die App.
- `red`: kein Signieren. Erklärung vom Wächter groß anzeigen.
- `executed`: Tx-Hash → Link `https://testnet.snowtrace.io/tx/<hash>`.

## 3. Schnittstellen (Stand Meeting 2)

Das Frontend spricht mit **zwei** Servern:

| Server | Wofür | Auth |
|---|---|---|
| Spring Boot (`backend/`) | Login, User (`GET /me`), später Wallet-Zuordnung | Basic Auth (Username + Passwort bei jedem Request, nur im Speicher halten, nie in localStorage) |
| Wallet-API (`wallet/`, `http://localhost:3001`, CORS offen) | Safe, Proposals, Signieren, Ausführen | keine |

Wallet-API (Doku: `docs/wallet/API.md`):

| Methode | Pfad | Nutzt die App für |
|---|---|---|
| GET | `/safe` | Dashboard: Adresse, Owner, Threshold, `usdcBalance` |
| GET | `/proposals` | Verlauf + Live-Ansicht (neueste zuerst) |
| GET | `/proposals/:id` | Freigabe-Popup, Details |
| POST | `/proposals` | Mensch sendet: `{ to, amountUsdc, memo, proposer: "human" }` |
| POST | `/proposals/:id/sign` | „Freigeben“: `{ role: "human" }` |
| POST | `/proposals/:id/reject` | „Ablehnen“: `{ reason }` |
| POST | `/proposals/:id/execute` | nach beiden Signaturen → `{ txUrl }` |

**Live-Ansicht ohne Stream:** Es gibt kein SSE. Die App fragt `GET /proposals` alle 1,5 s ab und zeigt `history[]` (actor shopper/human/guardian/system) und `guardian` (verdict, reasons, tools) als Feed.

Typen: siehe `src/mocks/proposals.ts` (1:1 aus `wallet/src/store.ts`).

## 4. Signieren

- **Heute:** `POST /proposals/:id/sign {role:"human"}` → der Wallet-Server signiert mit dem Mensch-Key aus seiner `.env`.
- ⚠️ Das widerspricht „Key nur auf deinem Gerät“. Für die Demo okay, im Pitch ehrlich als nächsten Schritt nennen.
- Später: Endpoint, der eine Signatur aus dem Browser annimmt. Dann signiert die App mit `viem` (`signTypedData`) und der Onboarding-Flow (12 Wörter, Passwort) wird echt.
- Bis dahin: Onboarding-Screens nur als Design/Demo zeigen.

## 5. Mock-first

- `VITE_USE_MOCKS=true`: Mock-Proposals statt Wallet-API, gleiche Typen.
- Szenarien: 1 Grün (Papier 12 USDC), 2 Rot (Phishing `approve` unbegrenzt, `kind: "raw"`), 3 Gelb (45 statt 20), 4 Mensch an Drainer-Adresse.
- Beträge: USDC groß, ≈ € klein darunter.

## 6. UI-Regeln

- Beamer: große Schrift (Body ≥ 18 px in der Live-Ansicht), hoher Kontrast, Dark Mode Standard.
- Urteil nicht nur über Farbe: Icon + Wort (Freigegeben / Rückfrage / Blockiert).
- Live-Feed: `aria-live="polite"`, auto-scroll nur wenn der User unten ist, Feed-Spalten mit `overscroll-behavior: contain`.
- Dialoge: natives `<dialog>` bzw. shadcn Dialog. Fokus-Falle, `Esc`, Fokus zurück. Seite scrollt nicht hinter dem Dialog.
- `prefers-reduced-motion`: nur Fade, kein Bewegen.
- Max. ein Signature-Moment (Vorschlag: Urteil-Karte erscheint mit Clip-Path-Reveal).
- Tool-Calls in Monospace, Gedanken in normaler Schrift.

## 7. Libraries

| Lib | Wofür |
|---|---|
| `viem` | Key/Seed (`mnemonicToAccount`), EIP-712 signieren, USDC-Balance lesen |
| `react-router` | Routen |
| shadcn/ui | Button, Card, Dialog, Badge, ScrollArea, Input, Sonner (Toasts) |
| `lucide-react` | Icons |

## 8. Offen (Janis / Team)

- [ ] Schnittstelle (Abschnitt 3) mit Backend bestätigen.
- [ ] Wer baut den Fake-Shop-UI (normaler Shop)? README: Einkaufs-Agent-Person. Phishing-Shop: App.
- [ ] Verlauf aus Backend (`/api/history`) oder direkt von der Chain lesen?
- [ ] Design-Richtung (Referenzen kommen).
