# Guardian Wallet – Backend

Spring Boot 4.0.11 · Java 25 · Maven · MSSQL 2025 (Docker) · API-first mit openapi-generator

## Voraussetzungen
- JDK 25 (IntelliJ: Project SDK `temurin-25`)
- Docker mit Compose
- `.env` aus `env.example` anlegen (Passwörter: mind. 8 Zeichen, Groß/Klein/Ziffer/Sonderzeichen, ohne `$ " ' \``)

## Starten

| Ziel | Befehl |
|---|---|
| Nur DB (für IDE-Start) | `docker compose up -d mssql mssql-init` |
| Backend aus IntelliJ | beliebige Run-Config für `GuardianApplication` (empfohlen: **GuardianApplication (local)** mit SQL-Logging). Die App liest `.env` aus dem Working Directory selbst ein |
| DB + Backend als Container | `docker compose up -d --build` |
| Stoppen / DB löschen | `docker compose down` / `docker compose down -v` |
| Build + Tests (H2, ohne Docker) | `./mvnw verify` |

| Dienst | Adresse |
|---|---|
| Backend | http://localhost:8081 |
| MSSQL | `jdbc:sqlserver://localhost:1434;databaseName=guardian;encrypt=false`, User `SA`, Passwort `DB_PASSWORD` aus `.env` |

## Datenbank
| Datei | Inhalt |
|---|---|
| `guardian_db_v1.sql` | Schema (Tabellen, Constraints, Indizes). Einmal manuell ausführen, siehe Kopf der Datei |
| `src/main/resources/db/demo-daten.sql` | Demo-Daten mit festen IDs: Wallet 1, Shops, Produkte für Demo 1–4, Verlauf mit Grün/Gelb/Rot und Agent-Traces |

**Bei jedem Start leert das Backend alle Tabellen und lädt die Demo-Daten neu** (`DemoDatenInitializer`, in einer Transaktion).
Abschalten mit `DEMO_DATEN=false` in `.env`. Fehlt das Schema, gibt das Backend nur eine Warnung aus und startet trotzdem.

## API (Spec: `guardian_api_v1.yaml`)
Anmeldung per HTTP Basic, zustandslos. Passwörter werden als `{bcrypt}`-Hash gespeichert.

```bash
curl -H 'Content-Type: application/json' -d '{"username":"alice","password":"Geheim-123"}' localhost:8081/api/auth/register
curl -u alice:Geheim-123 localhost:8081/api/auth/me
curl localhost:8081/actuator/health
```

| Endpoint | Zugriff |
|---|---|
| `POST /api/auth/register` | öffentlich, legt Rolle `USER` an |
| `GET /api/auth/me` | angemeldet |
| `/actuator/health` | öffentlich (Details nur für ADMIN) |
| `/actuator/**`, `/api/admin/**` | ADMIN |
| `/api/**` | USER, ADMIN |

Den Admin legt das Backend beim Start an: Username `admin`, Passwort `ADMIN_PASSWORD` aus `.env`.
Zusätzlich legt es beim Start den Demo-User an: `demo` / `Demo-1234` (Rolle `USER`).
Schnellstart ohne Docker: `./mvnw -q package -DskipTests && java -jar target/guardian-0.0.1-SNAPSHOT.jar --spring.profiles.active=h2`

## Struktur (`at.hackathon.guardian`)
```
SecurityConfig        HTTP Basic, CORS, Rollenregeln, PasswordEncoder
config/               GuardianProperties (guardian.* in application.yaml), DemoDatenInitializer
exception/            GlobalExceptionHandler (ProblemDetail), ConflictException
security/             BenutzerUserDetailsService, AdminInitializer
api/mapper/           MapStruct: db.model -> api.model
api/service/          *ApiService implements <Tag>ApiDelegate (generiert aus der Spec)
db/entity/            JPA-Entities (noch leer)
db/model/             Benutzer, BenutzerRolle
db/repository/        BenutzerRepository (vorerst in-memory)
db/service/           BenutzerService
```
Die generierten Klassen `api.*Api`, `api.*ApiDelegate` und `api.model.*` liegen in `target/generated-sources/openapi`.

## Neuer Endpoint
1. Pfad und Schemas in `guardian_api_v1.yaml` ergänzen (`tags` bestimmt den Delegate-Namen).
2. `./mvnw generate-sources` ausführen, oder in IntelliJ Maven neu laden.
3. `api/service/<Tag>ApiService implements <Tag>ApiDelegate`.

## Benutzer in die DB übernehmen
Benutzer liegen aktuell nur im Speicher und sind nach einem Neustart weg.
1. `db/model/Benutzer` (Record) wird zu `db/entity/Benutzer` (`@Entity`, `@Id @GeneratedValue(IDENTITY)`, `username` unique, `@Enumerated(STRING) rolle`).
2. `BenutzerRepository` wird zu `interface BenutzerRepository extends JpaRepository<Benutzer, Long>` mit `findByUsernameIgnoreCase` und `existsByUsernameIgnoreCase`.
3. `BenutzerService.registrieren`: zuerst `existsBy…` prüfen, dann `save`, Methode `@Transactional`.
`ddl-auto: update` legt die Tabelle beim nächsten Start an.

## Hinweise
- **Port 8081:** Backend aus IntelliJ und Backend-Container belegen beide Port 8081, es läuft immer nur eins. Vor dem IDE-Start den Container mit `docker compose stop app` anhalten.
- **Maven-Settings:** `.mvn/maven.config` verwendet `.mvn/settings.xml` und damit nur Maven Central. Firmen-Mirrors aus `~/.m2/settings.xml` greifen nicht.
- **MSSQL-Absturz auf Hybrid-CPUs:** MSSQL stürzt auf CPUs mit P- und E-Kernen beim Start ab. Deshalb steht in `docker-compose.yaml` `cpuset: "0-5"`.
- **Host-Port 1434:** Der Port vermeidet Konflikte mit anderen lokalen MSSQL-Containern auf 1433.
- **Jackson 3:** Spring Boot 4 nutzt Jackson 3. Deshalb steht `openApiNullable=false`, denn `JsonNullable` setzt Jackson 2 voraus.
