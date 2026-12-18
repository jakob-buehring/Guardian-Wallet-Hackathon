package at.hackathon.guardian.db.service;

import at.hackathon.guardian.db.model.Benutzer;
import at.hackathon.guardian.db.model.BenutzerRolle;
import at.hackathon.guardian.db.repository.BenutzerRepository;
import at.hackathon.guardian.exception.ConflictException;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.util.Optional;

@Service
@RequiredArgsConstructor
@Slf4j
public class BenutzerService {

    private final BenutzerRepository benutzerRepository;
    private final PasswordEncoder passwordEncoder;

    public Benutzer registrieren(String username, String rawPassword, BenutzerRolle rolle) {
        String hash = passwordEncoder.encode(rawPassword);
        Benutzer benutzer = benutzerRepository.saveIfAbsent(new Benutzer(null, username.trim(), hash, rolle))
                .orElseThrow(() -> new ConflictException("Username '%s' ist bereits vergeben.".formatted(username)));
        log.info("Benutzer '{}' ({}) angelegt, ID {}", benutzer.username(), rolle, benutzer.id());
        return benutzer;
    }

    public Optional<Benutzer> findByUsername(String username) {
        return benutzerRepository.findByUsername(username);
    }

    public Benutzer getByUsername(String username) {
        return findByUsername(username)
                .orElseThrow(() -> new EntityNotFoundException("Benutzer '%s' nicht gefunden.".formatted(username)));
    }
}
