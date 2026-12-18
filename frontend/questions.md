# Offene Fragen (Frontend)

Claude trägt hier Fragen ein. Antwort einfach darunter schreiben, erledigte Fragen mit ✅ markieren.

## An Janis

- [ ] **Lokal committen?** Alles liegt ungesichert auf `frontend/app`. Ein lokaler Commit (ohne Push) geht nicht online. Soll ich?

- [ ] **Onboarding + Login doppelt?** Beim ersten `#/app` kommt jetzt erst das Onboarding (Lane 8, mit eigenem Passwort), danach der Login-Screen mit nochmal Passwort. Optionen: (a) so lassen, (b) Login-Screen erst nach dem Onboarding weglassen, wenn man gerade eine Wallet erstellt hat (Demo-Session automatisch), (c) Login-Screen bekommt einen Link „Neue Wallet erstellen“ → `#/start`, Onboarding nur darüber.

## An das Backend-Team (Spring Boot)

- [ ] **Port:** 8080? Sonst Frontend mit `VITE_BACKEND_API=http://localhost:<port>` starten.
- [ ] **CORS:** Origin `http://localhost:5173` und `http://<Mac-IP>:5173` (iPhone) erlauben, Header `Authorization` erlauben. Ohne das blockiert der Browser den Login.
- [ ] **401 ohne `WWW-Authenticate: Basic`:** Sonst öffnet der Browser sein eigenes graues Login-Fenster über der App. In Spring: eigener `AuthenticationEntryPoint`.

## An das Wallet-Team

- [ ] **Live-Test:** Wann läuft die Wallet-API (`cd wallet && npm run api` auf `wallet/dashboard`)? Danach testen wir Happy Path und Phishing Path mit `VITE_USE_MOCKS=false`.
