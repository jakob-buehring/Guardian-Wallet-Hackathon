package at.hackathon.guardian.wallet;

import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.UUID;

/**
 * Login-geschuetzte Vorderseite der Wallet-API (siehe docs/backend/WALLET_INTEGRATION.md).
 * Die Wallet-API hat selbst kein Login und signiert mit den Testschluesseln: nur dieser Controller darf sie aufrufen.
 * Die Antwort der Wallet-API (JSON und Statuscode) wird unveraendert durchgereicht.
 * Der Guardian signiert nie direkt (kein role=guardian): nur ueber Review/guardian-approve, die Regeln erzwingen.
 */
@RestController
@RequestMapping("/api/wallet")
public class WalletProxyController {

    private final RestClient wallet;

    public WalletProxyController(WalletProperties properties) {
        HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(http);
        factory.setReadTimeout(Duration.ofSeconds(properties.timeoutSeconds()));
        this.wallet = RestClient.builder().baseUrl(properties.baseUrl()).requestFactory(factory).build();
    }

    @GetMapping("/safe")
    public ResponseEntity<String> safe() {
        return forward(HttpMethod.GET, "/safe", null);
    }

    @GetMapping("/proposals")
    public ResponseEntity<String> proposals() {
        return forward(HttpMethod.GET, "/proposals", null);
    }

    @GetMapping("/proposals/{id}")
    public ResponseEntity<String> proposal(@PathVariable UUID id) {
        return forward(HttpMethod.GET, "/proposals/" + id, null);
    }

    /** Body: { to, amountUsdc, memo, proposer }. Der Proposer wird auf "human" gesetzt, damit er nicht gefaelscht werden kann. */
    @PostMapping("/proposals")
    public ResponseEntity<String> propose(@RequestBody ProposeRequest request) {
        String body = "{\"to\":" + json(request.to()) + ",\"amountUsdc\":" + json(request.amountUsdc())
                + ",\"memo\":" + json(request.memo()) + ",\"proposer\":\"human\"}";
        return forward(HttpMethod.POST, "/proposals", body);
    }

    /** Der Button "Bestaetigen": der Mensch signiert. */
    @PostMapping("/proposals/{id}/human-sign")
    public ResponseEntity<String> humanSign(@PathVariable UUID id) {
        return forward(HttpMethod.POST, "/proposals/" + id + "/sign", "{\"role\":\"human\"}");
    }

    /** Der Button "Abbrechen". */
    @PostMapping("/proposals/{id}/reject")
    public ResponseEntity<String> reject(@PathVariable UUID id, @RequestBody(required = false) RejectRequest request) {
        String reason = request == null || request.reason() == null || request.reason().isBlank()
                ? "Rejected by the human" : request.reason();
        return forward(HttpMethod.POST, "/proposals/" + id + "/reject", "{\"reason\":" + json(reason) + ",\"actor\":\"human\"}");
    }

    @PostMapping("/proposals/{id}/execute")
    public ResponseEntity<String> execute(@PathVariable UUID id) {
        return forward(HttpMethod.POST, "/proposals/" + id + "/execute", null);
    }

    /** Regelbasierte Pruefung (gruen signiert, rot lehnt ab, gelb wartet). */
    @PostMapping("/proposals/{id}/review")
    public ResponseEntity<String> review(@PathVariable UUID id) {
        return forward(HttpMethod.POST, "/proposals/" + id + "/review", null);
    }

    /** Guardian-Agent (KI) prueft den Vorschlag im Hintergrund. Fortschritt ueber /events. */
    @PostMapping("/proposals/{id}/guardian-review")
    public ResponseEntity<String> guardianReview(@PathVariable UUID id) {
        return forward(HttpMethod.POST, "/agents/guardian/" + id, null);
    }

    /** Guardian signiert nach Gelb, aber erst nachdem der Mensch signiert hat. Rot wird von der Wallet abgelehnt. */
    @PostMapping("/proposals/{id}/guardian-approve")
    public ResponseEntity<String> guardianApprove(@PathVariable UUID id) {
        return forward(HttpMethod.POST, "/proposals/" + id + "/guardian-approve", null);
    }

    @PostMapping("/agents/shopper")
    public ResponseEntity<String> shopper(@RequestBody TaskRequest request) {
        return forward(HttpMethod.POST, "/agents/shopper", "{\"task\":" + json(request.task()) + "}");
    }

    @GetMapping("/events")
    public ResponseEntity<String> events(@RequestParam(required = false) Integer since) {
        return forward(HttpMethod.GET, since == null ? "/events" : "/events?since=" + since, null);
    }

    public record ProposeRequest(String to, String amountUsdc, String memo) {}

    public record RejectRequest(String reason) {}

    public record TaskRequest(String task) {}

    private ResponseEntity<String> forward(HttpMethod method, String path, String body) {
        try {
            RestClient.RequestBodySpec spec = wallet.method(method).uri(path).accept(MediaType.APPLICATION_JSON);
            if (body != null) {
                spec = spec.contentType(MediaType.APPLICATION_JSON).body(body);
            }
            return spec.exchange((request, response) -> ResponseEntity.status(response.getStatusCode())
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(new String(response.getBody().readAllBytes(), StandardCharsets.UTF_8)));
        } catch (RestClientException e) {
            return ResponseEntity.status(502).contentType(MediaType.APPLICATION_JSON)
                    .body("{\"error\":\"Wallet API not reachable. Start it with: npm run api (in wallet/)\"}");
        }
    }

    /** Minimaler JSON-String-Escaper, damit Eingaben das Wallet-JSON nicht aufbrechen koennen. */
    private static String json(String value) {
        if (value == null) {
            return "null";
        }
        StringBuilder sb = new StringBuilder("\"");
        for (char c : value.toCharArray()) {
            switch (c) {
                case '"' -> sb.append("\\\"");
                case '\\' -> sb.append("\\\\");
                case '\n' -> sb.append("\\n");
                case '\r' -> sb.append("\\r");
                case '\t' -> sb.append("\\t");
                default -> {
                    if (c < 0x20) {
                        sb.append(String.format("\\u%04x", (int) c));
                    } else {
                        sb.append(c);
                    }
                }
            }
        }
        return sb.append('"').toString();
    }
}
