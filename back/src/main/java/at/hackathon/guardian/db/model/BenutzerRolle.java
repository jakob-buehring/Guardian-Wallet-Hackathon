package at.hackathon.guardian.db.model;

import org.springframework.stereotype.Repository;

import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

public enum BenutzerRolle {
    USER,
    ADMIN;

    /**
     * In-memory-Ablage, Daten gehen beim Neustart verloren.
     * Methodennamen entsprechen Spring Data: später durch
     * {@code interface BenutzerRepository extends JpaRepository<Benutzer, Long>} ersetzen.
     */
    @Repository
    public static class BenutzerRepository {

        private final Map<String, Benutzer> byUsername = new ConcurrentHashMap<>();
        private final AtomicLong idSequence = new AtomicLong();

        public Optional<Benutzer> findByUsername(String username) {
            return Optional.ofNullable(byUsername.get(key(username)));
        }

        public boolean existsByUsername(String username) {
            return byUsername.containsKey(key(username));
        }

        /** Legt atomar an; liefert empty, wenn der Username bereits vergeben ist. */
        public Optional<Benutzer> saveIfAbsent(Benutzer benutzer) {
            String key = key(benutzer.username());
            if (byUsername.containsKey(key)) {
                return Optional.empty();
            }
            // computeIfAbsent ist atomar: ID wird nur für tatsächlich angelegte Benutzer vergeben
            Benutzer[] angelegt = new Benutzer[1];
            byUsername.computeIfAbsent(key, k -> angelegt[0] = new Benutzer(
                    idSequence.incrementAndGet(), benutzer.username(), benutzer.passwortHash(), benutzer.rolle()));
            return Optional.ofNullable(angelegt[0]);
        }

        // Usernames sind case-insensitiv eindeutig (wie Standard-Collation in MSSQL)
        private static String key(String username) {
            return username.toLowerCase();
        }
    }
}
