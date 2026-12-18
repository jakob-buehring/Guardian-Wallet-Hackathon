package at.hackathon.guardian.security;

import at.hackathon.guardian.config.GuardianProperties;
import at.hackathon.guardian.db.model.BenutzerRolle;
import at.hackathon.guardian.db.service.BenutzerService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

/** Legt beim Start den Admin an, solange Benutzer nur in-memory gehalten werden. */
@Component
@RequiredArgsConstructor
@Slf4j
public class AdminInitializer implements ApplicationRunner {

    private final GuardianProperties properties;
    private final BenutzerService benutzerService;

    @Override
    public void run(ApplicationArguments args) {
        String password = properties.adminPassword();
        if (password == null || password.isBlank()) {
            log.warn("ADMIN_PASSWORD nicht gesetzt - kein Admin-Benutzer angelegt.");
            return;
        }
        if (benutzerService.findByUsername(properties.adminUsername()).isEmpty()) {
            benutzerService.registrieren(properties.adminUsername(), password, BenutzerRolle.ADMIN);
        }
    }
}
