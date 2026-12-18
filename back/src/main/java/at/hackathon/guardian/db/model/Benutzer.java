package at.hackathon.guardian.db.model;

/**
 * Benutzer, vorerst nur in-memory (siehe {@link at.hackathon.guardian.db.repository.BenutzerRepository}).
 * Wird beim Umstieg auf die DB zur JPA-Entity in {@code db.entity}.
 */
public record Benutzer(Long id, String username, String passwortHash, BenutzerRolle rolle) {
}
