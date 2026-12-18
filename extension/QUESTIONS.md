# Chrome-Extension (Lane 7): Entscheidungen und offene Fragen

## Entschieden (18.12.)

- **Banner:** Das rote Vollbild-Banner erscheint erst, wenn der Wächter eine Zahlung blockiert (`guardian.verdict === "red"`). Es zeigt seine Begründung (`guardian.reasons`). Eine feste URL-Blocklist gibt es nicht.
- **Popup:** zeigt Guthaben (`GET /safe`) und offene Freigaben (`GET /proposals`). Es kann auch **freigeben** (`POST /proposals/:id/sign {role:"human"}`) und **ablehnen** (`POST /proposals/:id/reject {reason}`).
- **Start:** direkt nach dem nächsten Commit, nicht erst um 17:00.
- **Stack:** Manifest V3 und reines HTML/JS ohne Build. Die Extension liegt in `extension/` und wird in Chrome entpackt geladen.

## Offen (bitte hier beantworten)

1. **App-URL in der Demo:** Läuft die App auf `http://localhost:5173` oder einem anderen Port? Oder ist sie deployt, und wenn ja, unter welcher URL? Das brauchen wir für `host_permissions`, den Content Script und den Button „In App öffnen“.
   _Kommt nach dem ersten Commit._
   Antwort:

2. **Zuordnung Blockierung → Tab:** Ein Proposal speichert nicht, von welcher Seite die Zahlung kam. Woran erkennt die Extension, dass die blockierte Zahlung zum offenen Shop-Tab gehört?
   - (a) Ohne Änderung an der API: Das Banner kommt bei jedem neuen roten Proposal, das nach dem Öffnen des Shop-Tabs entsteht (Abgleich über `createdAt`). Das reicht für die Demo. **Das ist der Standard, falls bis zum Start niemand antwortet.**
   - (b) Die Wallet-API bekommt ein Feld `source` (z. B. die Shop-URL), dann passt die Zuordnung genau. Dafür muss die Wallet-Lane ihre API ändern.
   Antwort:

3. **Nach „Freigeben“ im Popup:** Soll das Popup automatisch `POST /proposals/:id/execute` aufrufen, sobald beide Signaturen da sind, und den Snowtrace-Link zeigen? Oder führt die App aus?
   Standard: Das Popup führt aus und zeigt den Link.
   Antwort:
