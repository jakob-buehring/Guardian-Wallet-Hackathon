package at.hackathon.guardian.api;

import at.hackathon.guardian.db.model.BenutzerRolle;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.httpBasic;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@ActiveProfiles("test")
@AutoConfigureMockMvc
class AuthApiTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    BenutzerRolle.BenutzerRepository benutzerRepository;

    private void register(String username, String password, int expectedStatus) throws Exception {
        mvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"%s\",\"password\":\"%s\"}".formatted(username, password)))
                .andExpect(status().is(expectedStatus));
    }

    @Test
    void registrierenUndAnmelden() throws Exception {
        register("alice", "Geheim-123", 201);

        mvc.perform(get("/api/auth/me").with(httpBasic("alice", "Geheim-123")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("alice"))
                .andExpect(jsonPath("$.rolle").value("USER"));
    }

    @Test
    void passwortWirdGehashtGespeichert() throws Exception {
        register("bob", "Geheim-123", 201);

        String hash = benutzerRepository.findByUsername("bob").orElseThrow().passwortHash();
        assertThat(hash).startsWith("{bcrypt}").doesNotContain("Geheim-123");
    }

    @Test
    void doppelterUsernameLiefert409() throws Exception {
        register("carol", "Geheim-123", 201);
        register("CAROL", "Geheim-456", 409);
    }

    @Test
    void ungueltigeRegistrierungLiefert400() throws Exception {
        register("x", "kurz", 400);
    }

    @Test
    void falschesPasswortLiefert401() throws Exception {
        register("dave", "Geheim-123", 201);

        mvc.perform(get("/api/auth/me").with(httpBasic("dave", "falsch")))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void ohneAnmeldungLiefert401() throws Exception {
        mvc.perform(get("/api/auth/me")).andExpect(status().isUnauthorized());
    }

    @Test
    void adminAusKonfigurationKannSichAnmelden() throws Exception {
        mvc.perform(get("/api/auth/me").with(httpBasic("admin", "Admin-Test-1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.rolle").value("ADMIN"));
    }

    @Test
    void demoUserKannSichAnmelden() throws Exception {
        mvc.perform(get("/api/auth/me").with(httpBasic("demo", "Demo-1234")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.rolle").value("USER"));
    }

    @Test
    void healthIstOhneAnmeldungErreichbar() throws Exception {
        mvc.perform(get("/actuator/health")).andExpect(status().isOk());
    }
}
