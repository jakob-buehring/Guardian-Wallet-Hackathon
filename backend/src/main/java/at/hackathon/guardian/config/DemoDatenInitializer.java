package at.hackathon.guardian.config;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import javax.sql.DataSource;
import java.nio.charset.StandardCharsets;

/**
 * Setzt bei jedem Start alle Tabellen auf {@code db/demo-daten.sql} zurück ({@code guardian.demo-daten=true}).
 * Vorhandene Daten gehen dabei verloren. Das Schema legt {@code guardian_db_v1.sql} an; fehlt es, wird nur gewarnt.
 * <p>
 * Läuft vor allen anderen Runnern, damit z. B. der {@code AdminInitializer} später nicht weggelöscht wird.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
@RequiredArgsConstructor
@Slf4j
public class DemoDatenInitializer implements ApplicationRunner {

    private static final String SKRIPT = "db/demo-daten.sql";

    private final GuardianProperties properties;
    private final DataSource dataSource;
    private final JdbcClient jdbcClient;

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (!properties.demoDaten()) {
            log.info("Demo-Daten deaktiviert (DEMO_DATEN=false), Datenbank bleibt unverändert.");
            return;
        }
        if (!schemaVorhanden()) {
            log.warn("Tabellen fehlen, Demo-Daten übersprungen. Zuerst guardian_db_v1.sql ausführen.");
            return;
        }
        // Läuft über die Verbindung der laufenden Transaktion: bei einem Fehler bleibt die DB unverändert
        new ResourceDatabasePopulator(false, false, StandardCharsets.UTF_8.name(), new ClassPathResource(SKRIPT))
                .execute(dataSource);
        log.info("Demo-Daten geladen ({}), alle Tabellen wurden zurückgesetzt.", SKRIPT);
    }

    private boolean schemaVorhanden() {
        return jdbcClient.sql("SELECT CASE WHEN OBJECT_ID(N'dbo.agent_ereignis', N'U') IS NULL THEN 0 ELSE 1 END")
                .query(Integer.class)
                .single() == 1;
    }
}
