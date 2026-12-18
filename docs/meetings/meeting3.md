# Meeting 3: Login, Benutzer und Wallets

Kurzfassung der Diskussion über E-Mail, Passwort und Wallet-Import, mit Entscheidung und einer Korrektur.

## Was besprochen wurde

- Ein Benutzer braucht ein eigenes Konto im Backend, sonst gibt es nicht mehrere Benutzer.
- Vorschlag: Login mit **Username (eindeutig) und Passwort**. Eine E-Mail-Adresse wird nicht gebraucht.
- Idee: "Der Benutzer ist die Wallet". Eine Wallet kennt keine E-Mail und kein Passwort, sie ist einfach ihr Schlüssel.
- Idee: Der Benutzer importiert seine Wallet mit seinem Private Key. Wir speichern einen Hash davon in der Datenbank und sehen den Key trotzdem nie.

## Entscheidung

1. **Keine E-Mail.** Username und Passwort reichen, um Benutzer zu unterscheiden. Eine E-Mail brauchen wir nur für Passwort-Reset oder Newsletter, beides gibt es im Prototyp nicht.
2. **Wallet-Adresse am Benutzer speichern, optional.** Ein Feld `walletAddress` (die Adresse der Safe-Wallet des Benutzers). Eine Adresse ist öffentlich und darf in die Datenbank.
3. **Für den Prototyp bleibt es bei einer Demo-Safe für alle.** Die Wallet-API hat genau eine Safe und drei feste Testschlüssel. Eine eigene Safe pro Benutzer ist der nächste Schritt, nicht Teil des heutigen Prototyps.
4. **Kein Import per Private Key.** Siehe nächster Abschnitt.

## Korrektur: Private Key und Hash

Die Idee "Private Key importieren, Hash in der Datenbank speichern" funktioniert nicht und widerspricht unseren Regeln:

- Ein Hash ist nur in eine Richtung berechenbar. Das Backend kann damit nichts signieren und keinen Zugriff auf die Wallet herstellen.
- Wenn der Benutzer seinen Private Key in unsere Webseite eintippt, kommt der Key bei unserem Server an. Dann sehen wir ihn doch.
- Unsere Teamregel (`meeting2.md`, `CLAUDE.md`): Private Keys gehören nicht in die Datenbank, nicht in Logs, nicht in Git.

## Der richtige Weg, wenn "die Wallet ist der Login" gewollt ist

Der Benutzer beweist den Besitz der Wallet durch eine Signatur und schickt den Key nie:

1. Das Backend schickt eine zufällige Aufgabe (Challenge).
2. Die Wallet des Benutzers (Browser-Erweiterung oder Handy) signiert sie.
3. Das Backend berechnet aus der Signatur die Adresse und meldet genau diese Adresse an.

Das heißt "Sign-In with Ethereum" (SIWE). Der Key bleibt auf dem Gerät des Benutzers. Für den Prototyp ist das zu viel Aufwand: im Pitch als nächsten Schritt nennen.

## Aufgaben

| Wer | Was |
|---|---|
| Backend | Optionales Feld `walletAddress` an `Benutzer` (Format 0x + 40 Hex-Zeichen prüfen), Test dazu. Keine E-Mail, kein Key in der Datenbank. |
| Frontend | Login mit Username und Passwort. Die Safe-Adresse anzeigen, sie kommt von `GET /api/wallet/safe`. |
| Wallet | Bleibt bei einer Demo-Safe. Mehrere Safes pro Benutzer sind nach dem Hackathon dran. |

## Satz für den Pitch

"Jeder Benutzer bekommt eine eigene 2-von-2-Safe (Mensch + Guardian). Der Schlüssel des Menschen bleibt auf seinem Gerät, unser Server sieht ihn nie. Heute zeigen wir das mit einer Demo-Safe."

## Offene Fragen

- Sollen Benutzer später mit der Wallet statt mit einem Passwort einloggen (SIWE)?
- Wo liegt der Schlüssel des Menschen im echten Betrieb: Browser-Wallet, Handy oder Hardware-Wallet?
