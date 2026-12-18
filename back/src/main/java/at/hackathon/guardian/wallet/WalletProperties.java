package at.hackathon.guardian.wallet;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * @param baseUrl Adresse der Wallet-API (Node-Modul unter wallet/), nur serverseitig erreichbar
 * @param timeoutSeconds Lesezeitout; Execute und Guardian-Review brauchen einige Sekunden
 */
@ConfigurationProperties(prefix = "guardian.wallet")
public record WalletProperties(String baseUrl, Integer timeoutSeconds) {

    public WalletProperties {
        baseUrl = baseUrl == null || baseUrl.isBlank() ? "http://127.0.0.1:3001" : baseUrl.replaceAll("/+$", "");
        timeoutSeconds = timeoutSeconds == null ? 90 : timeoutSeconds;
    }
}
