package at.hackathon.guardian.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.List;

/**
 * @param adminPassword Initial-Admin wird nur angelegt, wenn gesetzt (Env ADMIN_PASSWORD)
 * @param corsAllowedOrigins erlaubte Frontend-Origins
 */
@ConfigurationProperties(prefix = "guardian")
public record GuardianProperties(String adminUsername, String adminPassword, List<String> corsAllowedOrigins) {

    public GuardianProperties {
        adminUsername = adminUsername == null || adminUsername.isBlank() ? "admin" : adminUsername;
        corsAllowedOrigins = corsAllowedOrigins == null ? List.of() : List.copyOf(corsAllowedOrigins);
    }
}
