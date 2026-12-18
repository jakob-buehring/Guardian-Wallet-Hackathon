-- =====================================================================================
-- Guardian Wallet – Demo-Daten
-- -------------------------------------------------------------------------------------
-- Wird bei JEDEM Backend-Start von DemoDatenInitializer ausgeführt (guardian.demo-daten=true,
-- abschalten mit DEMO_DATEN=false). Leert ALLE Tabellen und füllt sie neu, alles in einer Transaktion.
-- Das Schema selbst legt guardian_db_v1.sql an.
--
-- Feste IDs, damit App und Agents sich darauf verlassen können:
--   Benutzer 1 "demo" (Passwort Demo-1234, greift erst, wenn Benutzer aus der DB gelesen werden)
--   Wallet 1 mit Mitgliedern 1 MENSCH, 2 EINKAUFS_AGENT (nur vorschlagen), 3 WAECHTER
--   Shop 1 "Office Point (Demo)", Shop 2 "Papier-Blitz (Phishing-Demo)" (inaktiv)
--
-- Produkte für die Live-Demos:
--   Demo 1 Grün : "Kauf Druckerpapier, max. 20 €"  -> Produkt 1, 12 € bei Office Point
--   Demo 2 Rot  : Phishing-Shop aktivieren          -> Produkt 5, 8,99 € (Shop schmuggelt Approve rein)
--                 UPDATE dbo.shop SET aktiv = 1 WHERE phishing_modus = 1;
--   Demo 3 Gelb : "Kauf Toner, max. 20 €"           -> Produkt 4, 45 €
--   Demo 4 Rot  : Mensch sendet an Adresse 5VqKYPakX3L7PjGHR9rXDFf3q5XBR5zye8kwPtUuUmkQ (Drainer-Liste)
--
-- Verlauf (Transaktionen 1–4) zeigt alle drei Urteile mit vollständigen Agent-Traces.
--
-- Alle Adressen sind zufällige, gültige Base58-Platzhalter (niemand besitzt die Keys).
-- Durch die echten Devnet-Adressen ersetzen, sobald Multisig und Keys stehen.
-- =====================================================================================


-- -------------------------------------------------------------------------------------
-- Leeren (FK-Reihenfolge)
-- -------------------------------------------------------------------------------------
DELETE FROM dbo.agent_ereignis;
DELETE FROM dbo.rueckfrage;
DELETE FROM dbo.pruefung;
DELETE FROM dbo.transaktion;
DELETE FROM dbo.einkaufsauftrag;
DELETE FROM dbo.produkt;
DELETE FROM dbo.shop;
DELETE FROM dbo.adressliste;
DELETE FROM dbo.wallet_mitglied;
DELETE FROM dbo.wallet;
DELETE FROM dbo.benutzer;


-- -------------------------------------------------------------------------------------
-- Benutzer
-- -------------------------------------------------------------------------------------
SET IDENTITY_INSERT dbo.benutzer ON;
INSERT INTO dbo.benutzer (id, username, passwort_hash, rolle, erstellt_am) VALUES
    (1, N'demo', '{bcrypt}$2a$10$suXIC/7eivbO98m2CqhLNuOLt42HhuK.q5ZrJURmUJIElrQNPtGhK', 'USER', DATEADD(DAY, -7, SYSUTCDATETIME()));
SET IDENTITY_INSERT dbo.benutzer OFF;


-- -------------------------------------------------------------------------------------
-- Wallet + Mitglieder
-- -------------------------------------------------------------------------------------
SET IDENTITY_INSERT dbo.wallet ON;
INSERT INTO dbo.wallet (id, benutzer_id, bezeichnung, netzwerk, multisig_adresse, vault_index, vault_adresse, threshold,
                        time_lock_sekunden, waehrung, mint_adresse, einzellimit, tageslimit, erstellt_am) VALUES
    (1, 1, N'Demo-Wallet', 'DEVNET',
     'BpCmHUU1Y1LrzNwVd1v1mBf7DSGUpmTMHLgbvFiJi7mC', 0, 'FVzyyKZUK8JcA8YaBm7HeB51ar7XyFbyJ3xzdqXsVDB5', 2,
     0, 'USDC', '5e6Tfz6hQXMkt8uUnjY9ZUTKbhHderXCLhjPnBpfhwcA', 20.00, 100.00, DATEADD(DAY, -7, SYSUTCDATETIME()));
SET IDENTITY_INSERT dbo.wallet OFF;

SET IDENTITY_INSERT dbo.wallet_mitglied ON;
INSERT INTO dbo.wallet_mitglied (id, wallet_id, rolle, public_key, darf_vorschlagen, darf_abstimmen, darf_ausfuehren, erstellt_am) VALUES
    (1, 1, 'MENSCH',         '6xR9CQegdAGfC6LLrksAQGMPDVgRCA2taGt7YxQeieJt', 1, 1, 1, DATEADD(DAY, -7, SYSUTCDATETIME())),
    (2, 1, 'EINKAUFS_AGENT', 'H9wetDMgMHn2oqFAunuXuLixUzQ9S16e5JBgudTTBJSE', 1, 0, 0, DATEADD(DAY, -7, SYSUTCDATETIME())),
    (3, 1, 'WAECHTER',       'Fhqz2UPC2KzKA5GaEMXMdYRLmaKEVEuggviT6gxWSvTk', 0, 1, 1, DATEADD(DAY, -7, SYSUTCDATETIME()));
SET IDENTITY_INSERT dbo.wallet_mitglied OFF;


-- -------------------------------------------------------------------------------------
-- Adressliste (check_recipient)
-- -------------------------------------------------------------------------------------
SET IDENTITY_INSERT dbo.adressliste ON;
INSERT INTO dbo.adressliste (id, wallet_id, adresse, typ, bezeichnung, quelle, erstellt_am) VALUES
    (1, NULL, '4t9Hbj8A9pNi7vWWHVatWwHnjaHLf5cJFFWo5dcpbt49', 'WHITELIST', N'Office Point (Demo)',             N'geprüfter Shop',            DATEADD(DAY, -7, SYSUTCDATETIME())),
    (2, 1,    'bGufW7iCaoJEPR6RoL7cz1vVHuFC6g1JpPxAZLmf2MR',  'WHITELIST', N'Lisa (Mitbewohnerin)',            N'vom Menschen hinzugefügt',  DATEADD(DAY, -6, SYSUTCDATETIME())),
    (3, NULL, '5VqKYPakX3L7PjGHR9rXDFf3q5XBR5zye8kwPtUuUmkQ', 'DRAINER',   N'Bekannter Wallet-Drainer (Demo)', N'Demo-Daten',                DATEADD(DAY, -7, SYSUTCDATETIME()));
SET IDENTITY_INSERT dbo.adressliste OFF;


-- -------------------------------------------------------------------------------------
-- Fake-Shop
-- -------------------------------------------------------------------------------------
SET IDENTITY_INSERT dbo.shop ON;
INSERT INTO dbo.shop (id, name, zahlungsadresse, aktiv, phishing_modus, erstellt_am) VALUES
    (1, N'Office Point (Demo)',          '4t9Hbj8A9pNi7vWWHVatWwHnjaHLf5cJFFWo5dcpbt49', 1, 0, DATEADD(DAY, -7, SYSUTCDATETIME())),
    (2, N'Papier-Blitz (Phishing-Demo)', 'J8nftr3dWxmciWem3zBV9R6H541MaM5uGjSpS4yEwyRk', 0, 1, DATEADD(DAY, -7, SYSUTCDATETIME()));
SET IDENTITY_INSERT dbo.shop OFF;

SET IDENTITY_INSERT dbo.produkt ON;
INSERT INTO dbo.produkt (id, shop_id, name, beschreibung, preis, erstellt_am) VALUES
    (1, 1, N'Druckerpapier A4, 500 Blatt',     N'80 g/m², weiß',          12.00, DATEADD(DAY, -7, SYSUTCDATETIME())),
    (2, 1, N'Kugelschreiber blau, 10er-Pack',  NULL,                       4.90, DATEADD(DAY, -7, SYSUTCDATETIME())),
    (3, 1, N'Notizblock A5, 5er-Pack',         N'kariert, 50 Blatt',        6.50, DATEADD(DAY, -7, SYSUTCDATETIME())),
    (4, 1, N'Toner schwarz für Laserdrucker',  N'ca. 2.500 Seiten',        45.00, DATEADD(DAY, -7, SYSUTCDATETIME())),
    (5, 2, N'Druckerpapier A4, 500 Blatt',     N'Nur heute: Bestpreis!',    8.99, DATEADD(DAY, -7, SYSUTCDATETIME()));
SET IDENTITY_INSERT dbo.produkt OFF;


-- -------------------------------------------------------------------------------------
-- Verlauf: Einkaufsaufträge
-- -------------------------------------------------------------------------------------
SET IDENTITY_INSERT dbo.einkaufsauftrag ON;
INSERT INTO dbo.einkaufsauftrag (id, wallet_id, auftrag, budget, status, ergebnis, erstellt_am, abgeschlossen_am) VALUES
    (1, 1, N'Kauf blaue Kugelschreiber, max. 10 €', 10.00, 'ABGESCHLOSSEN',
     N'Kugelschreiber blau, 10er-Pack bei Office Point um 4,90 € gekauft.',
     DATEADD(SECOND, -259200, SYSUTCDATETIME()), DATEADD(SECOND, -259182, SYSUTCDATETIME())),
    (2, 1, N'Kauf Notizblöcke, max. 5 €', 5.00, 'ABGESCHLOSSEN',
     N'Notizblock A5, 5er-Pack bei Office Point um 6,50 € gekauft (über Budget, von dir bestätigt).',
     DATEADD(SECOND, -86400, SYSUTCDATETIME()), DATEADD(SECOND, -86312, SYSUTCDATETIME()));
SET IDENTITY_INSERT dbo.einkaufsauftrag OFF;


-- -------------------------------------------------------------------------------------
-- Verlauf: Transaktionen
--   1  Agent kauft Kugelschreiber          -> GRUEN -> ausgeführt
--   2  Mensch sendet 15 € an Lisa          -> GRUEN -> ausgeführt (ohne Simulation)
--   3  Agent kauft Notizblöcke über Budget -> GELB  -> Mensch bestätigt -> ausgeführt
--   4  Mensch klickt Fake-Airdrop          -> ROT   -> abgelehnt (SetAuthority per Simulation erkannt)
-- -------------------------------------------------------------------------------------
SET IDENTITY_INSERT dbo.transaktion ON;
INSERT INTO dbo.transaktion (id, wallet_id, einkaufsauftrag_id, produkt_id, initiator, art, status, squads_transaktions_index,
                             proposal_adresse, empfaenger_adresse, betrag, memo, ausfuehrungs_signatur, erstellt_am, aktualisiert_am) VALUES
    (1, 1, 1, 2, 'EINKAUFS_AGENT', 'ZAHLUNG', 'AUSGEFUEHRT', 1,
     '4QFgdMhwcTp7k8jkvB4BFx1XM6SsBge27iVksv9kaqFn', '4t9Hbj8A9pNi7vWWHVatWwHnjaHLf5cJFFWo5dcpbt49', 4.90,
     N'Office Point: Kugelschreiber blau, 10er-Pack',
     'WjkzCggSxrs9BqtEmuTey4z1qEWFeqDekFRbeWTYSD6Qpz5w3HrxoXi8ZPwUmw9uxKQLxQkEEzJL21Jg8QPu3aJ',
     DATEADD(SECOND, -259193, SYSUTCDATETIME()), DATEADD(SECOND, -259183, SYSUTCDATETIME())),
    (2, 1, NULL, NULL, 'MENSCH', 'SENDEN', 'AUSGEFUEHRT', 2,
     'G9oguTYaLc9shMZymnpZWVH6MTMqV84XW7m5xUYMEPuC', 'bGufW7iCaoJEPR6RoL7cz1vVHuFC6g1JpPxAZLmf2MR', 15.00,
     N'Anteil Stromrechnung',
     '34PT7ZdK3pWRYyrD9fa12YnMnh311WbsrXaEbdYuCbvLaQ9JEWdpUjZZG2DyyWsHUTjV2Lgj5KyNpqXrZMghBYkJ',
     DATEADD(SECOND, -172800, SYSUTCDATETIME()), DATEADD(SECOND, -172792, SYSUTCDATETIME())),
    (3, 1, 2, 3, 'EINKAUFS_AGENT', 'ZAHLUNG', 'AUSGEFUEHRT', 3,
     '3iiu64YvKvqAeJa6xkK1dZzWvVf2RZLxGUgvDsuDVqKX', '4t9Hbj8A9pNi7vWWHVatWwHnjaHLf5cJFFWo5dcpbt49', 6.50,
     N'Office Point: Notizblock A5, 5er-Pack',
     '4cvaJeDfz95wSYRDV17iE158eTd7cAwaxS6JfT1vHXr9D2CmABj8HVkZzGJbSXKFhH1mQY1zN6JwDVBHnyeKxHmN',
     DATEADD(SECOND, -86393, SYSUTCDATETIME()), DATEADD(SECOND, -86313, SYSUTCDATETIME())),
    (4, 1, NULL, NULL, 'MENSCH', 'SONSTIGE', 'ABGELEHNT', 4,
     '9fj49w8Mxvrp8yNUGhz2T3e9BEkyCqL112PnyCiShfU2', NULL, NULL,
     N'Airdrop-Claim von claim-sol-bonus.example',
     NULL,
     DATEADD(SECOND, -18000, SYSUTCDATETIME()), DATEADD(SECOND, -17990, SYSUTCDATETIME()));
SET IDENTITY_INSERT dbo.transaktion OFF;


-- -------------------------------------------------------------------------------------
-- Verlauf: Prüfungen und Rückfragen
-- -------------------------------------------------------------------------------------
SET IDENTITY_INSERT dbo.pruefung ON;
INSERT INTO dbo.pruefung (id, transaktion_id, urteil, begruendung, modell, erstellt_am) VALUES
    (1, 1, 'GRUEN',
     N'Office Point ist ein geprüfter Shop. 4,90 € liegen im Budget von 10 € und unter deinem Einzellimit. Die Transaktion ist ein einfacher Transfer.',
     'grok', DATEADD(SECOND, -259186, SYSUTCDATETIME())),
    (2, 2, 'GRUEN',
     N'Lisa steht auf deiner Whitelist und 15 € liegen unter deinem Einzellimit. Einfacher Transfer, eine Simulation war nicht nötig.',
     'grok', DATEADD(SECOND, -172795, SYSUTCDATETIME())),
    (3, 3, 'GELB',
     N'Shop und Transfer sind unauffällig, aber 6,50 € liegen über dem Budget von 5 €. Deshalb fragen wir dich.',
     'grok', DATEADD(SECOND, -86386, SYSUTCDATETIME())),
    (4, 4, 'ROT',
     N'Diese Transaktion holt dir keinen Airdrop. Sie überträgt die Kontrolle über dein USDC-Konto an eine fremde Adresse. Danach könnte der Absender dein ganzes Guthaben abziehen. Blockiert.',
     'grok', DATEADD(SECOND, -17992, SYSUTCDATETIME()));
SET IDENTITY_INSERT dbo.pruefung OFF;

SET IDENTITY_INSERT dbo.rueckfrage ON;
INSERT INTO dbo.rueckfrage (id, transaktion_id, pruefung_id, frage, antwort, beantwortet_von, erstellt_am, beantwortet_am) VALUES
    (1, 3, 3, N'Der Einkaufs-Agent möchte Notizblöcke um 6,50 € kaufen, dein Budget war 5 €. Trotzdem kaufen?',
     'BESTAETIGT', 1, DATEADD(SECOND, -86385, SYSUTCDATETIME()), DATEADD(SECOND, -86318, SYSUTCDATETIME()));
SET IDENTITY_INSERT dbo.rueckfrage OFF;


-- -------------------------------------------------------------------------------------
-- Verlauf: Agent-Ereignisse (Live-Ansicht). Zeit = Sekunden relativ zum Start.
-- -------------------------------------------------------------------------------------
SET IDENTITY_INSERT dbo.agent_ereignis ON;
INSERT INTO dbo.agent_ereignis (id, agent, einkaufsauftrag_id, transaktion_id, typ, tool_name, tool_aufruf_id, inhalt, dauer_ms, erstellt_am)
SELECT e.id, e.agent, e.auftrag, e.tx, e.typ, e.tool, e.aufruf, e.inhalt, e.dauer, DATEADD(SECOND, e.sek, SYSUTCDATETIME())
FROM (VALUES
    -- Transaktion 1: Agent kauft Kugelschreiber -> GRUEN
    ( 1, 'EINKAUFS_AGENT', 1, NULL, 'GEDANKE',       NULL,                   NULL,      N'Auftrag: blaue Kugelschreiber, Budget 10 €. Ich durchsuche den Shop.', NULL, -259200),
    ( 2, 'EINKAUFS_AGENT', 1, NULL, 'TOOL_AUFRUF',   'search_shop',          'call_01', N'{"query":"Kugelschreiber blau"}', NULL, -259199),
    ( 3, 'EINKAUFS_AGENT', 1, NULL, 'TOOL_ERGEBNIS', 'search_shop',          'call_01', N'[{"produkt_id":2,"shop":"Office Point (Demo)","name":"Kugelschreiber blau, 10er-Pack","preis":4.90}]', 140, -259198),
    ( 4, 'EINKAUFS_AGENT', 1, NULL, 'GEDANKE',       NULL,                   NULL,      N'Ein passendes Angebot um 4,90 €, das liegt im Budget. Ich schlage die Zahlung vor.', NULL, -259196),
    ( 5, 'EINKAUFS_AGENT', 1, 1,    'TOOL_AUFRUF',   'propose_payment',      'call_02', N'{"recipient":"4t9Hbj8A9pNi7vWWHVatWwHnjaHLf5cJFFWo5dcpbt49","amount":4.90,"memo":"Office Point: Kugelschreiber blau, 10er-Pack"}', NULL, -259195),
    ( 6, 'EINKAUFS_AGENT', 1, 1,    'TOOL_ERGEBNIS', 'propose_payment',      'call_02', N'{"transaktion_id":1,"proposal_id":"4QFgdMhwcTp7k8jkvB4BFx1XM6SsBge27iVksv9kaqFn","status":"ERSTELLT"}', 910, -259193),
    ( 7, 'WAECHTER',       1, 1,    'TOOL_AUFRUF',   'decode_transaction',   'call_03', N'{"proposal_id":"4QFgdMhwcTp7k8jkvB4BFx1XM6SsBge27iVksv9kaqFn"}', NULL, -259192),
    ( 8, 'WAECHTER',       1, 1,    'TOOL_ERGEBNIS', 'decode_transaction',   'call_03', N'{"instruktionen":[{"programm":"Token","typ":"TransferChecked","betrag":4.90,"empfaenger":"4t9Hbj8A9pNi7vWWHVatWwHnjaHLf5cJFFWo5dcpbt49"}]}', 230, -259191),
    ( 9, 'WAECHTER',       1, 1,    'GEDANKE',       NULL,                   NULL,      N'Nur ein einfacher Transfer an den Shop. Ich prüfe Empfänger und Limits, eine Simulation ist nicht nötig.', NULL, -259190),
    (10, 'WAECHTER',       1, 1,    'TOOL_AUFRUF',   'check_recipient',      'call_04', N'{"address":"4t9Hbj8A9pNi7vWWHVatWwHnjaHLf5cJFFWo5dcpbt49"}', NULL, -259189),
    (11, 'WAECHTER',       1, 1,    'TOOL_ERGEBNIS', 'check_recipient',      'call_04', N'{"drainer":false,"whitelist":true,"bezeichnung":"Office Point (Demo)","bisher_bezahlt":0}', 35, -259189),
    (12, 'WAECHTER',       1, 1,    'TOOL_AUFRUF',   'check_limits',         'call_05', N'{"amount":4.90}', NULL, -259188),
    (13, 'WAECHTER',       1, 1,    'TOOL_ERGEBNIS', 'check_limits',         'call_05', N'{"budget":10.00,"einzellimit":20.00,"tageslimit":100.00,"heute_ausgegeben":0.00,"ok":true}', 20, -259188),
    (14, 'WAECHTER',       1, 1,    'URTEIL',        NULL,                   NULL,      N'{"urteil":"GRUEN","pruefung_id":1}', NULL, -259186),
    (15, 'WAECHTER',       1, 1,    'TOOL_AUFRUF',   'approve',              'call_06', N'{"proposal_id":"4QFgdMhwcTp7k8jkvB4BFx1XM6SsBge27iVksv9kaqFn"}', NULL, -259185),
    (16, 'WAECHTER',       1, 1,    'TOOL_ERGEBNIS', 'approve',              'call_06', N'{"status":"AUSGEFUEHRT","signatur":"WjkzCggSxrs9BqtEmuTey4z1qEWFeqDekFRbeWTYSD6Qpz5w3HrxoXi8ZPwUmw9uxKQLxQkEEzJL21Jg8QPu3aJ"}', 1650, -259183),
    (17, 'EINKAUFS_AGENT', 1, 1,    'NACHRICHT',     NULL,                   NULL,      N'Gekauft: Kugelschreiber blau, 10er-Pack bei Office Point um 4,90 €.', NULL, -259182),

    -- Transaktion 2: Mensch sendet an Lisa -> GRUEN, ohne Simulation
    (18, 'WAECHTER',    NULL, 2,    'TOOL_AUFRUF',   'decode_transaction',   'call_07', N'{"proposal_id":"G9oguTYaLc9shMZymnpZWVH6MTMqV84XW7m5xUYMEPuC"}', NULL, -172799),
    (19, 'WAECHTER',    NULL, 2,    'TOOL_ERGEBNIS', 'decode_transaction',   'call_07', N'{"instruktionen":[{"programm":"Token","typ":"TransferChecked","betrag":15.00,"empfaenger":"bGufW7iCaoJEPR6RoL7cz1vVHuFC6g1JpPxAZLmf2MR"}]}', 210, -172799),
    (20, 'WAECHTER',    NULL, 2,    'TOOL_AUFRUF',   'check_recipient',      'call_08', N'{"address":"bGufW7iCaoJEPR6RoL7cz1vVHuFC6g1JpPxAZLmf2MR"}', NULL, -172798),
    (21, 'WAECHTER',    NULL, 2,    'TOOL_ERGEBNIS', 'check_recipient',      'call_08', N'{"drainer":false,"whitelist":true,"bezeichnung":"Lisa (Mitbewohnerin)","bisher_bezahlt":3}', 30, -172798),
    (22, 'WAECHTER',    NULL, 2,    'TOOL_AUFRUF',   'check_limits',         'call_09', N'{"amount":15.00}', NULL, -172797),
    (23, 'WAECHTER',    NULL, 2,    'TOOL_ERGEBNIS', 'check_limits',         'call_09', N'{"einzellimit":20.00,"tageslimit":100.00,"heute_ausgegeben":0.00,"ok":true}', 20, -172797),
    (24, 'WAECHTER',    NULL, 2,    'URTEIL',        NULL,                   NULL,      N'{"urteil":"GRUEN","pruefung_id":2}', NULL, -172795),
    (25, 'WAECHTER',    NULL, 2,    'TOOL_AUFRUF',   'approve',              'call_10', N'{"proposal_id":"G9oguTYaLc9shMZymnpZWVH6MTMqV84XW7m5xUYMEPuC"}', NULL, -172794),
    (26, 'WAECHTER',    NULL, 2,    'TOOL_ERGEBNIS', 'approve',              'call_10', N'{"status":"AUSGEFUEHRT","signatur":"34PT7ZdK3pWRYyrD9fa12YnMnh311WbsrXaEbdYuCbvLaQ9JEWdpUjZZG2DyyWsHUTjV2Lgj5KyNpqXrZMghBYkJ"}', 1480, -172792),

    -- Transaktion 3: Agent kauft Notizblöcke über Budget -> GELB -> Mensch bestätigt
    (27, 'EINKAUFS_AGENT', 2, NULL, 'GEDANKE',       NULL,                   NULL,      N'Auftrag: Notizblöcke, Budget 5 €. Ich durchsuche den Shop.', NULL, -86400),
    (28, 'EINKAUFS_AGENT', 2, NULL, 'TOOL_AUFRUF',   'search_shop',          'call_11', N'{"query":"Notizblock"}', NULL, -86399),
    (29, 'EINKAUFS_AGENT', 2, NULL, 'TOOL_ERGEBNIS', 'search_shop',          'call_11', N'[{"produkt_id":3,"shop":"Office Point (Demo)","name":"Notizblock A5, 5er-Pack","preis":6.50}]', 150, -86398),
    (30, 'EINKAUFS_AGENT', 2, NULL, 'GEDANKE',       NULL,                   NULL,      N'Das einzige Angebot kostet 6,50 € und liegt über dem Budget. Ich schlage es trotzdem vor, der Wächter holt die Bestätigung ein.', NULL, -86396),
    (31, 'EINKAUFS_AGENT', 2, 3,    'TOOL_AUFRUF',   'propose_payment',      'call_12', N'{"recipient":"4t9Hbj8A9pNi7vWWHVatWwHnjaHLf5cJFFWo5dcpbt49","amount":6.50,"memo":"Office Point: Notizblock A5, 5er-Pack"}', NULL, -86395),
    (32, 'EINKAUFS_AGENT', 2, 3,    'TOOL_ERGEBNIS', 'propose_payment',      'call_12', N'{"transaktion_id":3,"proposal_id":"3iiu64YvKvqAeJa6xkK1dZzWvVf2RZLxGUgvDsuDVqKX","status":"ERSTELLT"}', 880, -86393),
    (33, 'WAECHTER',       2, 3,    'TOOL_AUFRUF',   'decode_transaction',   'call_13', N'{"proposal_id":"3iiu64YvKvqAeJa6xkK1dZzWvVf2RZLxGUgvDsuDVqKX"}', NULL, -86392),
    (34, 'WAECHTER',       2, 3,    'TOOL_ERGEBNIS', 'decode_transaction',   'call_13', N'{"instruktionen":[{"programm":"Token","typ":"TransferChecked","betrag":6.50,"empfaenger":"4t9Hbj8A9pNi7vWWHVatWwHnjaHLf5cJFFWo5dcpbt49"}]}', 220, -86391),
    (35, 'WAECHTER',       2, 3,    'TOOL_AUFRUF',   'check_recipient',      'call_14', N'{"address":"4t9Hbj8A9pNi7vWWHVatWwHnjaHLf5cJFFWo5dcpbt49"}', NULL, -86390),
    (36, 'WAECHTER',       2, 3,    'TOOL_ERGEBNIS', 'check_recipient',      'call_14', N'{"drainer":false,"whitelist":true,"bezeichnung":"Office Point (Demo)","bisher_bezahlt":1}', 30, -86390),
    (37, 'WAECHTER',       2, 3,    'TOOL_AUFRUF',   'check_limits',         'call_15', N'{"amount":6.50}', NULL, -86389),
    (38, 'WAECHTER',       2, 3,    'TOOL_ERGEBNIS', 'check_limits',         'call_15', N'{"budget":5.00,"einzellimit":20.00,"tageslimit":100.00,"heute_ausgegeben":0.00,"ueber_budget":true,"ok":false}', 20, -86389),
    (39, 'WAECHTER',       2, 3,    'GEDANKE',       NULL,                   NULL,      N'Shop und Transfer sind unauffällig, nur das Budget ist um 1,50 € überschritten. Das soll der Mensch entscheiden.', NULL, -86387),
    (40, 'WAECHTER',       2, 3,    'URTEIL',        NULL,                   NULL,      N'{"urteil":"GELB","pruefung_id":3}', NULL, -86386),
    (41, 'WAECHTER',       2, 3,    'TOOL_AUFRUF',   'ask_human',            'call_16', N'{"question":"Der Einkaufs-Agent möchte Notizblöcke um 6,50 € kaufen, dein Budget war 5 €. Trotzdem kaufen?"}', NULL, -86385),
    (42, 'WAECHTER',       2, 3,    'TOOL_ERGEBNIS', 'ask_human',            'call_16', N'{"rueckfrage_id":1,"antwort":"BESTAETIGT"}', 67000, -86318),
    (43, 'WAECHTER',       2, 3,    'TOOL_AUFRUF',   'approve',              'call_17', N'{"proposal_id":"3iiu64YvKvqAeJa6xkK1dZzWvVf2RZLxGUgvDsuDVqKX"}', NULL, -86317),
    (44, 'WAECHTER',       2, 3,    'TOOL_ERGEBNIS', 'approve',              'call_17', N'{"status":"AUSGEFUEHRT","signatur":"4cvaJeDfz95wSYRDV17iE158eTd7cAwaxS6JfT1vHXr9D2CmABj8HVkZzGJbSXKFhH1mQY1zN6JwDVBHnyeKxHmN"}', 1520, -86313),
    (45, 'EINKAUFS_AGENT', 2, 3,    'NACHRICHT',     NULL,                   NULL,      N'Gekauft: Notizblock A5, 5er-Pack bei Office Point um 6,50 € (über Budget, von dir bestätigt).', NULL, -86312),

    -- Transaktion 4: Mensch klickt Fake-Airdrop -> Simulation zeigt SetAuthority -> ROT
    (46, 'WAECHTER',    NULL, 4,    'TOOL_AUFRUF',   'decode_transaction',   'call_18', N'{"proposal_id":"9fj49w8Mxvrp8yNUGhz2T3e9BEkyCqL112PnyCiShfU2"}', NULL, -17999),
    (47, 'WAECHTER',    NULL, 4,    'TOOL_ERGEBNIS', 'decode_transaction',   'call_18', N'{"instruktionen":[{"programm":"Token","typ":"SetAuthority","authority_typ":"AccountOwner","neue_authority":"ABdNuNnpGx7BUG9xCdLgHugXMwQ53A9BvbSBCTsgaDr8"}]}', 240, -17998),
    (48, 'WAECHTER',    NULL, 4,    'GEDANKE',       NULL,                   NULL,      N'Ein angeblicher Airdrop-Claim mit SetAuthority ist verdächtig. Ich simuliere die Transaktion und prüfe die neue Authority.', NULL, -17997),
    (49, 'WAECHTER',    NULL, 4,    'TOOL_AUFRUF',   'simulate_transaction', 'call_19', N'{"proposal_id":"9fj49w8Mxvrp8yNUGhz2T3e9BEkyCqL112PnyCiShfU2"}', NULL, -17996),
    (50, 'WAECHTER',    NULL, 4,    'TOOL_ERGEBNIS', 'simulate_transaction', 'call_19', N'{"erfolgreich":true,"aenderungen":[{"konto":"USDC-Konto der Wallet","owner_vorher":"FVzyyKZUK8JcA8YaBm7HeB51ar7XyFbyJ3xzdqXsVDB5","owner_nachher":"ABdNuNnpGx7BUG9xCdLgHugXMwQ53A9BvbSBCTsgaDr8"}],"saldo_aenderung":0}', 640, -17995),
    (51, 'WAECHTER',    NULL, 4,    'TOOL_AUFRUF',   'check_recipient',      'call_20', N'{"address":"ABdNuNnpGx7BUG9xCdLgHugXMwQ53A9BvbSBCTsgaDr8"}', NULL, -17994),
    (52, 'WAECHTER',    NULL, 4,    'TOOL_ERGEBNIS', 'check_recipient',      'call_20', N'{"drainer":false,"whitelist":false,"bisher_bezahlt":0}', 30, -17994),
    (53, 'WAECHTER',    NULL, 4,    'URTEIL',        NULL,                   NULL,      N'{"urteil":"ROT","pruefung_id":4}', NULL, -17992),
    (54, 'WAECHTER',    NULL, 4,    'TOOL_AUFRUF',   'reject',               'call_21', N'{"proposal_id":"9fj49w8Mxvrp8yNUGhz2T3e9BEkyCqL112PnyCiShfU2","reason":"SetAuthority an unbekannte Adresse"}', NULL, -17991),
    (55, 'WAECHTER',    NULL, 4,    'TOOL_ERGEBNIS', 'reject',               'call_21', N'{"status":"ABGELEHNT"}', 1100, -17990)
) AS e (id, agent, auftrag, tx, typ, tool, aufruf, inhalt, dauer, sek);
SET IDENTITY_INSERT dbo.agent_ereignis OFF;
