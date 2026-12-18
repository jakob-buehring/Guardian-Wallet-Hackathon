package at.hackathon.guardian.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.List;

/**
 * @param adminPassword Initial-Admin wird nur angelegt, wenn gesetzt (Env ADMIN_PASSWORD)
 * @param corsAllowedOrigins erlaubte Frontend-Origins
 * @param demoDaten setzt bei jedem Start alle Tabellen auf die Demo-Daten zurück (Env DEMO_DATEN)
 */
@ConfigurationProperties(prefix = "guardian")
public record GuardianProperties(String adminUsername, String adminPassword, List<String> corsAllowedOrigins,
                                 boolean demoDaten) {

    public GuardianProperties {
        adminUsername = adminUsername == null || adminUsername.isBlank() ? "admin" : adminUsername;
        corsAllowedOrigins = corsAllowedOrigins == null ? List.of() : List.copyOf(corsAllowedOrigins);
    }
}
