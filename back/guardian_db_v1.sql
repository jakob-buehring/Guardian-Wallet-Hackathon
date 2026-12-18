/* =====================================================================================
   Guardian Wallet – Datenbankschema v1 (MSSQL 2025)
   -------------------------------------------------------------------------------------
   Ausführen (DB-Container läuft, Passwort kommt aus dem Container selbst):

     docker exec -i guardian-mssql bash -c \
       '/opt/mssql-tools18/bin/sqlcmd -S localhost -U SA -P "$MSSQL_SA_PASSWORD" -No -b' \
       < guardian_db_v1.sql

   Alternativ in IntelliJ / DataGrip / SSMS gegen localhost:1434 ausführen.

   Konventionen
   - Tabellen/Spalten in snake_case: passen ohne @Table/@Column zur Spring-Boot-Namensstrategie
     (Entity "Einkaufsauftrag" -> einkaufsauftrag, Feld "passwortHash" -> passwort_hash).
   - Enums als VARCHAR + CHECK: passt zu @Enumerated(EnumType.STRING).
   - Zeitstempel: DATETIME2(3) in UTC -> in Entities LocalDateTime verwenden
     (bei Instant erwartet Hibernate datetimeoffset).
   - Beträge: DECIMAL(28,9) in der Wallet-Währung (9 Nachkommastellen reichen für SOL und USDC).
   - Solana-Adressen: Base58, case-sensitiv -> VARCHAR(44) mit binärer Collation und Format-Check.
     (Die DB-Standard-Collation ist case-insensitiv und würde z. B. "abc..." und "ABC..." gleichsetzen.)
   - Private Keys werden NIE gespeichert, nur Public Keys.

   Nur Schema, keine Daten: Die Demo-Daten lädt das Backend bei jedem Start
   (src/main/resources/db/demo-daten.sql, abschaltbar mit DEMO_DATEN=false).
   ===================================================================================== */

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;   -- nötig für gefilterte Indizes (sqlcmd hat es standardmäßig aus)
SET NOCOUNT ON;
GO

IF DB_ID(N'guardian') IS NULL
    CREATE DATABASE guardian;
GO

USE guardian;
GO

-- -------------------------------------------------------------------------------------
-- Kompletter Reset (LÖSCHT ALLE DATEN). Bei Bedarf die zwei Zeilen einkommentieren:
-- DROP TABLE IF EXISTS dbo.agent_ereignis, dbo.rueckfrage, dbo.pruefung, dbo.transaktion, dbo.einkaufsauftrag,
--     dbo.produkt, dbo.shop, dbo.adressliste, dbo.wallet_mitglied, dbo.wallet, dbo.benutzer;
-- -------------------------------------------------------------------------------------


/* =====================================================================================
   1. Benutzer (Login der App, HTTP Basic)
   ===================================================================================== */
CREATE TABLE dbo.benutzer (
    id              BIGINT IDENTITY(1,1) NOT NULL,
    username        NVARCHAR(50)  NOT NULL,
    passwort_hash   VARCHAR(100)  NOT NULL,                 -- {bcrypt}$2a$10$... (68 Zeichen)
    rolle           VARCHAR(10)   NOT NULL,                 -- USER | ADMIN
    erstellt_am     DATETIME2(3)  NOT NULL CONSTRAINT df_benutzer_erstellt_am DEFAULT SYSUTCDATETIME(),

    CONSTRAINT pk_benutzer PRIMARY KEY (id),
    CONSTRAINT uq_benutzer_username UNIQUE (username),     -- CI-Collation => case-insensitiv eindeutig
    CONSTRAINT ck_benutzer_rolle CHECK (rolle IN ('USER', 'ADMIN'))
);
GO


/* =====================================================================================
   2. Wallet = eine Squads-v4-Multisig pro Benutzer (Multi-Wallet ist gestrichen)
   ===================================================================================== */
CREATE TABLE dbo.wallet (
    id                  BIGINT IDENTITY(1,1) NOT NULL,
    benutzer_id         BIGINT        NOT NULL,
    bezeichnung         NVARCHAR(100) NULL,
    netzwerk            VARCHAR(10)   NOT NULL CONSTRAINT df_wallet_netzwerk DEFAULT 'DEVNET',  -- DEVNET | LOCALNET | MAINNET
    multisig_adresse    VARCHAR(44)   COLLATE Latin1_General_100_BIN2 NOT NULL,                -- Squads-Multisig-PDA
    vault_index         TINYINT       NOT NULL CONSTRAINT df_wallet_vault_index DEFAULT 0,
    vault_adresse       VARCHAR(44)   COLLATE Latin1_General_100_BIN2 NOT NULL,                -- hier liegt das Geld
    threshold           TINYINT       NOT NULL CONSTRAINT df_wallet_threshold DEFAULT 2,
    time_lock_sekunden  INT           NOT NULL CONSTRAINT df_wallet_time_lock DEFAULT 0,       -- Notausgang (Bonus): 604800 = 7 Tage
    waehrung            VARCHAR(10)   NOT NULL CONSTRAINT df_wallet_waehrung DEFAULT 'USDC',   -- Anzeige, z. B. SOL | USDC
    mint_adresse        VARCHAR(44)   COLLATE Latin1_General_100_BIN2 NULL,                    -- SPL-Token-Mint, NULL = native SOL
    einzellimit         DECIMAL(28,9) NULL,                                                    -- check_limits: max. pro Zahlung ohne Rückfrage
    tageslimit          DECIMAL(28,9) NULL,                                                    -- check_limits: max. Summe pro Tag
    erstellt_am         DATETIME2(3)  NOT NULL CONSTRAINT df_wallet_erstellt_am DEFAULT SYSUTCDATETIME(),

    CONSTRAINT pk_wallet PRIMARY KEY (id),
    CONSTRAINT fk_wallet_benutzer FOREIGN KEY (benutzer_id) REFERENCES dbo.benutzer (id),
    CONSTRAINT uq_wallet_benutzer UNIQUE (benutzer_id),
    CONSTRAINT uq_wallet_multisig_adresse UNIQUE (multisig_adresse),
    CONSTRAINT ck_wallet_netzwerk CHECK (netzwerk IN ('DEVNET', 'LOCALNET', 'MAINNET')),
    CONSTRAINT ck_wallet_threshold CHECK (threshold >= 1),
    CONSTRAINT ck_wallet_time_lock CHECK (time_lock_sekunden >= 0),
    CONSTRAINT ck_wallet_limits CHECK (ISNULL(einzellimit, 0) >= 0 AND ISNULL(tageslimit, 0) >= 0),
    CONSTRAINT ck_wallet_multisig_adresse CHECK (LEN(multisig_adresse) >= 32 AND multisig_adresse NOT LIKE '%[^1-9A-HJ-NP-Za-km-z]%'),
    CONSTRAINT ck_wallet_vault_adresse    CHECK (LEN(vault_adresse)    >= 32 AND vault_adresse    NOT LIKE '%[^1-9A-HJ-NP-Za-km-z]%'),
    CONSTRAINT ck_wallet_mint_adresse     CHECK (LEN(mint_adresse)     >= 32 AND mint_adresse     NOT LIKE '%[^1-9A-HJ-NP-Za-km-z]%')
);
GO


/* =====================================================================================
   3. Wallet-Mitglieder = Signer der Multisig, mit Squads-Rechten (Initiate / Vote / Execute)
   ===================================================================================== */
CREATE TABLE dbo.wallet_mitglied (
    id                  BIGINT IDENTITY(1,1) NOT NULL,
    wallet_id           BIGINT        NOT NULL,
    rolle               VARCHAR(20)   NOT NULL,                                 -- MENSCH | EINKAUFS_AGENT | WAECHTER
    public_key          VARCHAR(44)   COLLATE Latin1_General_100_BIN2 NOT NULL,
    darf_vorschlagen    BIT           NOT NULL,                                 -- Squads: Initiate
    darf_abstimmen      BIT           NOT NULL,                                 -- Squads: Vote
    darf_ausfuehren     BIT           NOT NULL,                                 -- Squads: Execute
    erstellt_am         DATETIME2(3)  NOT NULL CONSTRAINT df_wallet_mitglied_erstellt_am DEFAULT SYSUTCDATETIME(),

    CONSTRAINT pk_wallet_mitglied PRIMARY KEY (id),
    CONSTRAINT fk_wallet_mitglied_wallet FOREIGN KEY (wallet_id) REFERENCES dbo.wallet (id),
    CONSTRAINT uq_wallet_mitglied_rolle UNIQUE (wallet_id, rolle),
    CONSTRAINT uq_wallet_mitglied_public_key UNIQUE (wallet_id, public_key),
    CONSTRAINT ck_wallet_mitglied_rolle CHECK (rolle IN ('MENSCH', 'EINKAUFS_AGENT', 'WAECHTER')),
    CONSTRAINT ck_wallet_mitglied_public_key CHECK (LEN(public_key) >= 32 AND public_key NOT LIKE '%[^1-9A-HJ-NP-Za-km-z]%'),
    -- Der Einkaufs-Agent darf nur vorschlagen. Dürfte er abstimmen, könnten Mensch + Agent den Wächter umgehen.
    CONSTRAINT ck_wallet_mitglied_agent_nur_vorschlagen CHECK (rolle <> 'EINKAUFS_AGENT' OR (darf_abstimmen = 0 AND darf_ausfuehren = 0))
);
GO


/* =====================================================================================
   4. Adressliste für check_recipient: Whitelist pro Wallet, Drainer-Liste global
   ===================================================================================== */
CREATE TABLE dbo.adressliste (
    id              BIGINT IDENTITY(1,1) NOT NULL,
    wallet_id       BIGINT        NULL,                                         -- NULL = gilt für alle Wallets (z. B. bekannte Drainer)
    adresse         VARCHAR(44)   COLLATE Latin1_General_100_BIN2 NOT NULL,
    typ             VARCHAR(10)   NOT NULL,                                     -- WHITELIST | DRAINER
    bezeichnung     NVARCHAR(200) NULL,
    quelle          NVARCHAR(200) NULL,                                         -- woher der Eintrag stammt
    erstellt_am     DATETIME2(3)  NOT NULL CONSTRAINT df_adressliste_erstellt_am DEFAULT SYSUTCDATETIME(),

    CONSTRAINT pk_adressliste PRIMARY KEY (id),
    CONSTRAINT fk_adressliste_wallet FOREIGN KEY (wallet_id) REFERENCES dbo.wallet (id),
    CONSTRAINT uq_adressliste_wallet_adresse UNIQUE (wallet_id, adresse),     -- auch global (NULL) nur ein Eintrag je Adresse
    CONSTRAINT ck_adressliste_typ CHECK (typ IN ('WHITELIST', 'DRAINER')),
    CONSTRAINT ck_adressliste_adresse CHECK (LEN(adresse) >= 32 AND adresse NOT LIKE '%[^1-9A-HJ-NP-Za-km-z]%')
);
CREATE INDEX ix_adressliste_adresse ON dbo.adressliste (adresse) INCLUDE (typ, wallet_id);
GO


/* =====================================================================================
   5. Fake-Shop für den Einkaufs-Agent (search_shop)
   ===================================================================================== */
CREATE TABLE dbo.shop (
    id                  BIGINT IDENTITY(1,1) NOT NULL,
    name                NVARCHAR(100) NOT NULL,
    zahlungsadresse     VARCHAR(44)   COLLATE Latin1_General_100_BIN2 NULL,    -- Empfänger; eintragen, sobald auf Devnet erzeugt
    aktiv               BIT           NOT NULL CONSTRAINT df_shop_aktiv DEFAULT 1,
    -- Demo 2: Shop schmuggelt eine Approve/Delegate-Instruktion in die Zahlung.
    -- Nur für die Shop-Logik, nie an die Agents ausliefern (der Wächter soll es selbst erkennen).
    phishing_modus      BIT           NOT NULL CONSTRAINT df_shop_phishing_modus DEFAULT 0,
    erstellt_am         DATETIME2(3)  NOT NULL CONSTRAINT df_shop_erstellt_am DEFAULT SYSUTCDATETIME(),

    CONSTRAINT pk_shop PRIMARY KEY (id),
    CONSTRAINT uq_shop_name UNIQUE (name),
    CONSTRAINT ck_shop_zahlungsadresse CHECK (LEN(zahlungsadresse) >= 32 AND zahlungsadresse NOT LIKE '%[^1-9A-HJ-NP-Za-km-z]%')
);

CREATE TABLE dbo.produkt (
    id              BIGINT IDENTITY(1,1) NOT NULL,
    shop_id         BIGINT         NOT NULL,
    name            NVARCHAR(200)  NOT NULL,
    beschreibung    NVARCHAR(1000) NULL,
    preis           DECIMAL(28,9)  NOT NULL,                                    -- Wallet-Währung (Demo: 1 Einheit = 1 €)
    erstellt_am     DATETIME2(3)   NOT NULL CONSTRAINT df_produkt_erstellt_am DEFAULT SYSUTCDATETIME(),

    CONSTRAINT pk_produkt PRIMARY KEY (id),
    CONSTRAINT fk_produkt_shop FOREIGN KEY (shop_id) REFERENCES dbo.shop (id),
    CONSTRAINT ck_produkt_preis CHECK (preis > 0)
);
CREATE INDEX ix_produkt_shop ON dbo.produkt (shop_id);
GO


/* =====================================================================================
   6. Einkaufsauftrag: "Kauf Druckerpapier, max. 20 €"
   ===================================================================================== */
CREATE TABLE dbo.einkaufsauftrag (
    id                  BIGINT IDENTITY(1,1) NOT NULL,
    wallet_id           BIGINT         NOT NULL,
    auftrag             NVARCHAR(1000) NOT NULL,                                -- Text des Menschen
    budget              DECIMAL(28,9)  NOT NULL,
    status              VARCHAR(20)    NOT NULL CONSTRAINT df_einkaufsauftrag_status DEFAULT 'OFFEN',
                                                                                -- OFFEN | LAEUFT | ABGESCHLOSSEN | ABGEBROCHEN | FEHLGESCHLAGEN
    ergebnis            NVARCHAR(2000) NULL,                                    -- Abschlussmeldung des Agents
    erstellt_am         DATETIME2(3)   NOT NULL CONSTRAINT df_einkaufsauftrag_erstellt_am DEFAULT SYSUTCDATETIME(),
    abgeschlossen_am    DATETIME2(3)   NULL,

    CONSTRAINT pk_einkaufsauftrag PRIMARY KEY (id),
    CONSTRAINT fk_einkaufsauftrag_wallet FOREIGN KEY (wallet_id) REFERENCES dbo.wallet (id),
    CONSTRAINT ck_einkaufsauftrag_budget CHECK (budget > 0),
    CONSTRAINT ck_einkaufsauftrag_status CHECK (status IN ('OFFEN', 'LAEUFT', 'ABGESCHLOSSEN', 'ABGEBROCHEN', 'FEHLGESCHLAGEN'))
);
CREATE INDEX ix_einkaufsauftrag_wallet ON dbo.einkaufsauftrag (wallet_id, erstellt_am DESC);
GO


/* =====================================================================================
   7. Transaktion = Squads Vault Transaction + Proposal (vom Agent oder vom Menschen)
   ===================================================================================== */
CREATE TABLE dbo.transaktion (
    id                          BIGINT IDENTITY(1,1) NOT NULL,
    wallet_id                   BIGINT         NOT NULL,
    einkaufsauftrag_id          BIGINT         NULL,                            -- NULL = Mensch nutzt die Wallet selbst (Ablauf B)
    produkt_id                  BIGINT         NULL,                            -- was gekauft wird (nur bei Einkäufen)
    initiator                   VARCHAR(20)    NOT NULL,                        -- MENSCH | EINKAUFS_AGENT
    art                         VARCHAR(20)    NOT NULL CONSTRAINT df_transaktion_art DEFAULT 'ZAHLUNG',
                                                                                -- ZAHLUNG | SENDEN | SWAP | SONSTIGE
    status                      VARCHAR(20)    NOT NULL CONSTRAINT df_transaktion_status DEFAULT 'ERSTELLT',
                                                                                -- ERSTELLT | IN_PRUEFUNG | WARTET_AUF_MENSCH | FREIGEGEBEN
                                                                                -- | AUSGEFUEHRT | ABGELEHNT | FEHLGESCHLAGEN
    squads_transaktions_index   BIGINT         NULL,                            -- transactionIndex in der Multisig
    proposal_adresse            VARCHAR(44)    COLLATE Latin1_General_100_BIN2 NULL,
    -- Angaben des Anfragenden. Der Wächter prüft trotzdem die echten Instruktionen (decode/simulate).
    empfaenger_adresse          VARCHAR(44)    COLLATE Latin1_General_100_BIN2 NULL,
    betrag                      DECIMAL(28,9)  NULL,
    memo                        NVARCHAR(500)  NULL,
    nachricht_base64            VARCHAR(MAX)   NULL,                            -- serialisierte Transaction Message für decode/simulate
    ausfuehrungs_signatur       VARCHAR(88)    COLLATE Latin1_General_100_BIN2 NULL,
    fehler                      NVARCHAR(2000) NULL,
    version                     BIGINT         NOT NULL CONSTRAINT df_transaktion_version DEFAULT 0,   -- JPA @Version (Wächter vs. Mensch gleichzeitig)
    erstellt_am                 DATETIME2(3)   NOT NULL CONSTRAINT df_transaktion_erstellt_am DEFAULT SYSUTCDATETIME(),
    aktualisiert_am             DATETIME2(3)   NOT NULL CONSTRAINT df_transaktion_aktualisiert_am DEFAULT SYSUTCDATETIME(),

    CONSTRAINT pk_transaktion PRIMARY KEY (id),
    CONSTRAINT fk_transaktion_wallet FOREIGN KEY (wallet_id) REFERENCES dbo.wallet (id),
    CONSTRAINT fk_transaktion_einkaufsauftrag FOREIGN KEY (einkaufsauftrag_id) REFERENCES dbo.einkaufsauftrag (id),
    CONSTRAINT fk_transaktion_produkt FOREIGN KEY (produkt_id) REFERENCES dbo.produkt (id),
    CONSTRAINT ck_transaktion_initiator CHECK (initiator IN ('MENSCH', 'EINKAUFS_AGENT')),
    CONSTRAINT ck_transaktion_art CHECK (art IN ('ZAHLUNG', 'SENDEN', 'SWAP', 'SONSTIGE')),
    CONSTRAINT ck_transaktion_status CHECK (status IN ('ERSTELLT', 'IN_PRUEFUNG', 'WARTET_AUF_MENSCH', 'FREIGEGEBEN',
                                                       'AUSGEFUEHRT', 'ABGELEHNT', 'FEHLGESCHLAGEN')),
    CONSTRAINT ck_transaktion_auftrag_nur_agent CHECK (einkaufsauftrag_id IS NULL OR initiator = 'EINKAUFS_AGENT'),
    CONSTRAINT ck_transaktion_betrag CHECK (betrag >= 0),
    CONSTRAINT ck_transaktion_ausgefuehrt CHECK (status <> 'AUSGEFUEHRT' OR ausfuehrungs_signatur IS NOT NULL),
    CONSTRAINT ck_transaktion_proposal_adresse   CHECK (LEN(proposal_adresse)   >= 32 AND proposal_adresse   NOT LIKE '%[^1-9A-HJ-NP-Za-km-z]%'),
    CONSTRAINT ck_transaktion_empfaenger_adresse CHECK (LEN(empfaenger_adresse) >= 32 AND empfaenger_adresse NOT LIKE '%[^1-9A-HJ-NP-Za-km-z]%')
);
-- UNIQUE-Constraints erlauben nur ein NULL, daher gefilterte Indizes (NULL bis das Proposal on-chain existiert)
CREATE UNIQUE INDEX uq_transaktion_squads_index ON dbo.transaktion (wallet_id, squads_transaktions_index)
    WHERE squads_transaktions_index IS NOT NULL;
CREATE UNIQUE INDEX uq_transaktion_proposal_adresse ON dbo.transaktion (proposal_adresse)
    WHERE proposal_adresse IS NOT NULL;
-- check_limits (Tagessumme) und Verlauf in der App
CREATE INDEX ix_transaktion_wallet_erstellt ON dbo.transaktion (wallet_id, erstellt_am) INCLUDE (status, betrag);
-- check_recipient: "schon mal bezahlt?"
CREATE INDEX ix_transaktion_empfaenger ON dbo.transaktion (empfaenger_adresse, wallet_id) INCLUDE (status)
    WHERE empfaenger_adresse IS NOT NULL;
CREATE INDEX ix_transaktion_einkaufsauftrag ON dbo.transaktion (einkaufsauftrag_id)
    WHERE einkaufsauftrag_id IS NOT NULL;
GO


/* =====================================================================================
   8. Prüfung = Urteil des Wächter-Agents (Grün / Gelb / Rot), mehrere pro Transaktion möglich
   ===================================================================================== */
CREATE TABLE dbo.pruefung (
    id              BIGINT IDENTITY(1,1) NOT NULL,
    transaktion_id  BIGINT         NOT NULL,
    urteil          VARCHAR(10)    NOT NULL,                                    -- GRUEN | GELB | ROT
    begruendung     NVARCHAR(2000) NOT NULL,                                    -- einfache Sprache, wird in der App angezeigt
    modell          VARCHAR(50)    NULL,                                        -- verwendetes Grok-Modell
    erstellt_am     DATETIME2(3)   NOT NULL CONSTRAINT df_pruefung_erstellt_am DEFAULT SYSUTCDATETIME(),

    CONSTRAINT pk_pruefung PRIMARY KEY (id),
    CONSTRAINT fk_pruefung_transaktion FOREIGN KEY (transaktion_id) REFERENCES dbo.transaktion (id),
    CONSTRAINT ck_pruefung_urteil CHECK (urteil IN ('GRUEN', 'GELB', 'ROT'))
);
CREATE INDEX ix_pruefung_transaktion ON dbo.pruefung (transaktion_id, erstellt_am);
GO


/* =====================================================================================
   9. Rückfrage an den Menschen bei Gelb (ask_human)
   ===================================================================================== */
CREATE TABLE dbo.rueckfrage (
    id                  BIGINT IDENTITY(1,1) NOT NULL,
    transaktion_id      BIGINT         NOT NULL,
    pruefung_id         BIGINT         NULL,
    frage               NVARCHAR(1000) NOT NULL,
    antwort             VARCHAR(20)    NULL,                                    -- NULL = offen | BESTAETIGT | ABGELEHNT
    beantwortet_von     BIGINT         NULL,
    erstellt_am         DATETIME2(3)   NOT NULL CONSTRAINT df_rueckfrage_erstellt_am DEFAULT SYSUTCDATETIME(),
    beantwortet_am      DATETIME2(3)   NULL,

    CONSTRAINT pk_rueckfrage PRIMARY KEY (id),
    CONSTRAINT fk_rueckfrage_transaktion FOREIGN KEY (transaktion_id) REFERENCES dbo.transaktion (id),
    CONSTRAINT fk_rueckfrage_pruefung FOREIGN KEY (pruefung_id) REFERENCES dbo.pruefung (id),
    CONSTRAINT fk_rueckfrage_benutzer FOREIGN KEY (beantwortet_von) REFERENCES dbo.benutzer (id),
    CONSTRAINT ck_rueckfrage_antwort CHECK (antwort IN ('BESTAETIGT', 'ABGELEHNT')),
    CONSTRAINT ck_rueckfrage_beantwortet CHECK ((antwort IS NULL AND beantwortet_am IS NULL)
                                             OR (antwort IS NOT NULL AND beantwortet_am IS NOT NULL))
);
-- höchstens eine offene Rückfrage pro Transaktion
CREATE UNIQUE INDEX uq_rueckfrage_offen ON dbo.rueckfrage (transaktion_id) WHERE antwort IS NULL;
CREATE INDEX ix_rueckfrage_transaktion ON dbo.rueckfrage (transaktion_id);
GO


/* =====================================================================================
   10. Agent-Ereignisse = Live-Ansicht in der App (Gedanken, Tool-Aufrufe, Ergebnisse)
       Die App pollt mit "WHERE einkaufsauftrag_id = ? AND id > ?" (bzw. transaktion_id).
       Bei Agent-Käufen beide IDs setzen, dann erscheint der Wächter im selben Verlauf.
   ===================================================================================== */
CREATE TABLE dbo.agent_ereignis (
    id                  BIGINT IDENTITY(1,1) NOT NULL,
    agent               VARCHAR(20)    NOT NULL,                                -- EINKAUFS_AGENT | WAECHTER
    einkaufsauftrag_id  BIGINT         NULL,
    transaktion_id      BIGINT         NULL,
    typ                 VARCHAR(20)    NOT NULL,                                -- GEDANKE | TOOL_AUFRUF | TOOL_ERGEBNIS | NACHRICHT | URTEIL | FEHLER
    tool_name           VARCHAR(50)    NULL,                                    -- z. B. search_shop, simulate_transaction
    tool_aufruf_id      VARCHAR(100)   NULL,                                    -- tool_call_id von Grok, verbindet Aufruf und Ergebnis
    inhalt              NVARCHAR(MAX)  NULL,                                    -- Text oder JSON (Argumente / Ergebnis)
    dauer_ms            INT            NULL,
    erstellt_am         DATETIME2(3)   NOT NULL CONSTRAINT df_agent_ereignis_erstellt_am DEFAULT SYSUTCDATETIME(),

    CONSTRAINT pk_agent_ereignis PRIMARY KEY (id),
    CONSTRAINT fk_agent_ereignis_einkaufsauftrag FOREIGN KEY (einkaufsauftrag_id) REFERENCES dbo.einkaufsauftrag (id),
    CONSTRAINT fk_agent_ereignis_transaktion FOREIGN KEY (transaktion_id) REFERENCES dbo.transaktion (id),
    CONSTRAINT ck_agent_ereignis_agent CHECK (agent IN ('EINKAUFS_AGENT', 'WAECHTER')),
    CONSTRAINT ck_agent_ereignis_typ CHECK (typ IN ('GEDANKE', 'TOOL_AUFRUF', 'TOOL_ERGEBNIS', 'NACHRICHT', 'URTEIL', 'FEHLER')),
    CONSTRAINT ck_agent_ereignis_bezug CHECK (einkaufsauftrag_id IS NOT NULL OR transaktion_id IS NOT NULL),
    CONSTRAINT ck_agent_ereignis_tool CHECK (typ NOT IN ('TOOL_AUFRUF', 'TOOL_ERGEBNIS') OR tool_name IS NOT NULL),
    CONSTRAINT ck_agent_ereignis_dauer CHECK (dauer_ms >= 0)
);
CREATE INDEX ix_agent_ereignis_einkaufsauftrag ON dbo.agent_ereignis (einkaufsauftrag_id, id)
    WHERE einkaufsauftrag_id IS NOT NULL;
CREATE INDEX ix_agent_ereignis_transaktion ON dbo.agent_ereignis (transaktion_id, id)
    WHERE transaktion_id IS NOT NULL;
GO


PRINT N'Guardian-Schema v1 angelegt.';
GO
