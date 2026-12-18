package at.hackathon.guardian.wallet;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.httpBasic;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Die Wallet-API laeuft im Test nicht (Port 1): geprueft werden Login-Pflicht, Validierung und der 502-Fehler. */
@SpringBootTest
@ActiveProfiles("test")
@AutoConfigureMockMvc
@TestPropertySource(properties = "guardian.wallet.base-url=http://127.0.0.1:1")
class WalletProxyTest {

    @Autowired
    MockMvc mvc;

    private void register() throws Exception {
        mvc.perform(post("/api/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"username\":\"walletuser\",\"password\":\"Geheim-123\"}"));
    }

    @Test
    void ohneLoginKeinZugriff() throws Exception {
        mvc.perform(get("/api/wallet/safe")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/wallet/proposals/6f1c1f0e-0000-4000-8000-000000000000/execute"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void walletNichtErreichbarLiefert502() throws Exception {
        register();
        mvc.perform(get("/api/wallet/safe").with(httpBasic("walletuser", "Geheim-123")))
                .andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.error").exists());
    }

    @Test
    void keineIdsMitPfadzeichen() throws Exception {
        register();
        mvc.perform(get("/api/wallet/proposals/..%2Fsafe").with(httpBasic("walletuser", "Geheim-123")))
                .andExpect(status().is4xxClientError());
    }

    @Test
    void guardianSignaturDirektGibtEsNicht() throws Exception {
        register();
        mvc.perform(post("/api/wallet/proposals/6f1c1f0e-0000-4000-8000-000000000000/sign")
                        .with(httpBasic("walletuser", "Geheim-123"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"role\":\"guardian\"}"))
                .andExpect(status().is4xxClientError());
    }
}
