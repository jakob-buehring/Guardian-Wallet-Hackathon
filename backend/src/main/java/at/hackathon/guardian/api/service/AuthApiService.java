package at.hackathon.guardian.api.service;

import at.hackathon.guardian.api.AuthApiDelegate;
import at.hackathon.guardian.api.mapper.BenutzerMapper;
import at.hackathon.guardian.api.model.BenutzerResponse;
import at.hackathon.guardian.api.model.RegistrierungRequest;
import at.hackathon.guardian.db.model.BenutzerRolle;
import at.hackathon.guardian.db.service.BenutzerService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class AuthApiService implements AuthApiDelegate {

    private final BenutzerService benutzerService;
    private final BenutzerMapper benutzerMapper;

    @Override
    public ResponseEntity<BenutzerResponse> register(RegistrierungRequest request) {
        var benutzer = benutzerService.registrieren(request.getUsername(), request.getPassword(), BenutzerRolle.USER);
        return ResponseEntity.status(HttpStatus.CREATED).body(benutzerMapper.toDto(benutzer));
    }

    @Override
    public ResponseEntity<BenutzerResponse> getMe() {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        return ResponseEntity.ok(benutzerMapper.toDto(benutzerService.getByUsername(username)));
    }
}
