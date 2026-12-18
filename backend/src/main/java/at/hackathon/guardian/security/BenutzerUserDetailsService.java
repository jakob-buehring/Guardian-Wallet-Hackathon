package at.hackathon.guardian.security;

import at.hackathon.guardian.db.service.BenutzerService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class BenutzerUserDetailsService implements UserDetailsService {

    private final BenutzerService benutzerService;

    @Override
    public UserDetails loadUserByUsername(String username) {
        return benutzerService.findByUsername(username)
                .map(b -> User.withUsername(b.username())
                        .password(b.passwortHash())
                        .roles(b.rolle().name())
                        .build())
                .orElseThrow(() -> new UsernameNotFoundException(username));
    }
}
