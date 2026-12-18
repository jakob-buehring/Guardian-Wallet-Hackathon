# Meeting 2 – Backend-Stand (18.12.2026, während der Build-Phase)

> Zusammenfassung des kurzen Team-Meetings. Gesprochen hat vor allem unser Backend-/DevOps-Mensch.
> Am Ende: offene Punkte und Konflikte mit dem, was schon gebaut ist (bitte lesen).

## Stack Backend (entschieden)

| Teil | Was | Wofür |
|---|---|---|
| **Spring Boot** | Backend-Framework (Java) | unser Server |
| **Maven** | Build-Tool | Backend starten, Tests laufen lassen; `mvn clean` löscht generierte Dateien |
| **OpenAPI Generator** | generiert API-Code | weniger API von Hand schreiben |
| **Hibernate** | Datenbank-Anbindung | Objekte ↔ Tabellen (Details egal, „Theorie für Claude“) |
| **Datenbank** | läuft lokal im **Docker**-Container | jeder auf seinem eigenen Laptop |
| **Security** | Basic Auth (Username + Passwort), konfiguriert in `application.yaml` | Login |
| **Config** | `.yaml`-Dateien | wichtigste Backend-Einstellungen |
| IDE | IntelliJ (Backend-Mensch, mit DB-Ansicht); sonst Claude Code / Grok Build / Cursor | egal, jeder wie er will |

## Ordnerstruktur Backend

- `db/` mit `entity/`, `model/`, `repository/`, `service/`
  - **Repository + Service**: die Logik (z. B. „ändere Username von User XY“)
  - **Model**: die Objekte, inkl. **Enums** (z. B. Rolle: `USER` oder `ADMIN`)
- **Exceptions**: Wenn etwas schiefgeht, wird eine Exception geworfen. Sie kommt als Fehlercode über die API und kann auf der Website angezeigt werden (z. B. „Wallet XY konnte nicht zu User Y hinzugefügt werden“).

## Datenmodell (Stand jetzt + geplant)

- **User** (fertig als Basis): `id`, `username`, `password` (gehasht), `role` (Enum). Mehr gibt es noch nicht.
- **Wallet** (geplant): mit dem User verknüpft. Laut Meeting: Wallet-ID, Wallet-Adresse, „Private Key“ (⚠️ siehe Konflikte unten).
- **Smart Contracts** (geplant): mit der Wallet verknüpft, Liste aller Contracts. Die Contracts werden „geflaggt“, jeder User weiß, wo er sie findet, und alle haben Zugriff. (Genaue Bedeutung von „für User irreversibel austauschbar“ ist unklar, bitte nochmal klären.)

## API (Stand jetzt)

- `GET /me`: gibt die Daten des aktuellen Users zurück. Man muss Username + Passwort mitschicken (Basic Auth). Die Links schickt der Backend-Mensch.

## Datenbank: wie arbeiten wir zusammen?

- Jeder hat seine **eigene lokale DB** (Docker). Eine gemeinsame Cloud-DB (AWS wäre möglich) ist **nicht nötig**.
- Stattdessen: ein **Seed-Script**, das die DB bei jedem Start mit denselben Fake-Usern füllt. Dann sind alle automatisch auf demselben Stand. (Noch nicht gebaut, ist ein Prompt.)
- Für die Demo reicht **ein Laptop**, auf dem alles läuft.

## Repo-Struktur (geplant)

- Backend kommt in einen eigenen Ordner im Repo. Daneben: Frontend, Chrome-Extension usw., alles in **einem** Repository, damit sich die KI gut orientieren kann.
- README zum Backend kommt mit.

## Arbeitsweise

- Ab jetzt: Features per Prompt an Claude / Grok. Die KI baut, wir müssen nicht jede Zeile verstehen.
- Die KI darf die Grundstruktur ändern. **Große Änderungen** (ganze Ordner löschen o. Ä.) vorher **absprechen**.
- Nicht nach jeder KI-Antwort abstimmen, nur wenn jemand wirklich nicht weiterweiß.

---

## Wer macht was (4 Leute)

| Person | Bereich | Schon fertig | Als Nächstes |
|---|---|---|---|
| **Rodi** | Wallet + **Einkaufs-Agent** + Fake-Shop | Safe auf Fuji, Propose/Sign/Execute, Wallet-API `:3001`, Phishing-Demo | Fake-Shop (Produkte + Phishing-Variante), Einkaufs-Agent |
| **Freund von Rodi** | **Wächter-Agent** | Checks: decode, simulate, Empfänger-Check (Grün/Gelb/Rot) | Guardian-Review (Checks mit der Wallet verbinden), dann Wächter-Agent, Bonus 7-Tage-Notausgang |
| **Backend** | Spring Boot, Login, DB, Seed-Daten | User + `/me` | Wallet-Tabelle (nur Adressen, **keine Keys**), Seed mit Demo-User + Safe-Adresse |
| **Frontend** | App + Design | – | Login (Backend), Wallet-Ansicht + Live-Ansicht der Agents (Wallet-API), Gelb-Button „bestätigen“, Phishing-Shop-Seite |

### Wie die Agents ohne API-Key laufen

- Die Grok-CLI kann **MCP-Tools** benutzen (`grok mcp add`). Ein Agent ist damit einfach `grok -p "<Auftrag>"` plus unsere Tools.
- Er entscheidet selbst, welche Tools er aufruft. Das ist genau das, was die Jury als „Agent“ sehen will.
- Wir bauen **einen kleinen MCP-Server** im Ordner `wallet/`, der die Wallet-API als Tools anbietet:
  - **Einkaufs-Agent**: `search_shop`, `propose_payment`
  - **Wächter-Agent**: `decode_transaction`, `simulate_transaction`, `check_recipient`, `approve`, `reject`, `ask_human`
- Das Backend oder die App startet die Agents.

### Wer redet mit wem

```
Frontend ──login──> Backend (Spring Boot, DB)
Frontend ──Proposals, Live-Verlauf, Gelb bestätigen──> Wallet-API :3001
Einkaufs-Agent (grok -p + MCP) ──search_shop / propose_payment──> Wallet-API
Wächter-Agent  (grok -p + MCP) ──decode / simulate / approve / reject──> Wallet-API ──> Avalanche Fuji
Backend ──(optional) Safe-Adresse pro User──> Wallet-API
```

Wichtig: Für die Demo läuft alles auf **einem Laptop**, mit Backend, Wallet-API und Frontend nebeneinander.

---

## ⚠️ Offene Punkte und Konflikte mit dem, was schon steht

1. **Private Keys gehören NICHT in die Datenbank.**
   - Unsere Regel (README, „Keys und Sicherheit“): Der Key des Menschen liegt nur auf seinem Gerät, nie auf unserem Server. Das ist der Kern von „Self-Custody“ und ein Pitch-Punkt.
   - Die Agent-Keys (Einkaufs-Agent, Wächter) liegen in der `.env`.
   - Die Wallet-Tabelle sollte nur speichern: Wallet-ID, **Safe-Adresse**, Owner-Adressen, User-ID. **Keine Keys.**
2. **Direkt auf `main` pushen ↔ unsere Branch-Regel.**
   - Abgemacht war: jede Änderung auf einem eigenen Branch, der DevOps-Mensch merged.
   - Wenn das Backend direkt auf `main` geht, ist das ok, weil er der DevOps-Mensch ist. Alle anderen bleiben bei Branches.
3. **Wallet-Teil existiert schon, und zwar in TypeScript.**
   - Ordner `wallet/`, Branches `wallet/deploy-safe`, `wallet/core`, `wallet/api`.
   - Der Safe ist auf Fuji live: `0x8F9EB3a1CFC2998768559225a113eF2950dD1565`. 2 echte Zahlungen sind schon gelaufen.
   - Er hat eine eigene HTTP-API auf `http://localhost:3001` (Vorschlag, Signieren, Ausführen, Phishing-Demo). Doku: `docs/wallet/API.md`.
   - **Vorschlag:** Spring Boot ruft für alles mit der Blockchain die Wallet-API auf (Option „Spring Boot + kleiner TS-Chain-Service“ aus dem README). Spring Boot macht User, Login und DB, die Wallet-API macht die Chain. So muss nichts doppelt gebaut werden.
4. **Smart-Contracts-Tabelle**: Für die Demo nutzen wir nur bekannte Contracts (Safe, USDC). Reicht eine feste Liste in der Config statt einer eigenen Tabelle?
5. **Ordnerstruktur festlegen**, damit die Branches beim Mergen nicht kollidieren. Vorschlag: `backend/`, `frontend/`, `extension/`, `wallet/` (existiert schon), `docs/`.
6. **Wer baut was am Frontend?** Die Wallet-Ansicht und die Live-Ansicht der Agents brauchen die Wallet-API (Proposals mit Verlauf: wer hat wann was gemacht).
