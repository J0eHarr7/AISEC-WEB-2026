package ctf.nobility.controller;

import com.nimbusds.jose.jwk.RSAKey;
import ctf.nobility.model.LoginRequest;
import ctf.nobility.service.UserStoreService;
import ctf.nobility.service.VulnerableJwtService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/**
 * Handles authentication and key exposure.
 *
 * CTF Notes:
 *  - /api/login issues a JWE token on success
 *  - /api/public-key deliberately leaks the RSA public key (needed for exploit)
 */
@RestController
@RequestMapping("/api")
public class AuthController {

    private final VulnerableJwtService jwtService;
    private final UserStoreService userStore;
    private final RSAKey rsaKey;

    public AuthController(VulnerableJwtService jwtService,
                          UserStoreService userStore,
                          RSAKey rsaKey) {
        this.jwtService = jwtService;
        this.userStore = userStore;
        this.rsaKey = rsaKey;
    }

    /**
     * POST /api/login
     * Returns a JWE token if credentials are valid.
     */
    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody LoginRequest req) {
        String[] record = userStore.authenticate(req.getUsername(), req.getPassword());

        if (record == null) {
            return ResponseEntity.status(401).body(Map.of(
                "error", "Invalid credentials",
                "hint", "Access denied by the Nobility Archives security system."
            ));
        }

        String role = record[1];
        try {
            String token = jwtService.issueToken(req.getUsername(), role);
            return ResponseEntity.ok(Map.of(
                "token", token,
                "username", req.getUsername(),
                "role", role,
                "message", "Welcome, Hunter. Your access token has been issued."
            ));
        } catch (Exception e) {
            return ResponseEntity.internalServerError().body(Map.of(
                "error", "Token issuance failed: " + e.getMessage()
            ));
        }
    }

    /**
     * GET /api/public-key
     *
     * ⚠️ CTF INTENTIONAL EXPOSURE:
     * The public key is deliberately exposed here.
     * Participants need it to encrypt their forged PlainJWT inside a JWE.
     *
     * In the lore, this is described as the "Seal of Authentication" —
     * the public verification key used by all Nobility-approved systems.
     */
    @GetMapping("/public-key")
    public ResponseEntity<?> getPublicKey() {
        try {
            RSAKey publicKey = rsaKey.toPublicJWK();
            return ResponseEntity.ok(Map.of(
                "description", "The Nobility Archives Seal of Authentication – Public Verification Key",
                "note", "This key is used to verify the integrity of all access tokens issued by this system.",
                "jwk", publicKey.toJSONObject(),
                "pem", "-----BEGIN PUBLIC KEY-----\n" +
                        java.util.Base64.getMimeEncoder(64, new byte[]{'\n'})
                              .encodeToString(publicKey.toRSAPublicKey().getEncoded()) +
                        "\n-----END PUBLIC KEY-----"
            ));
        } catch (Exception e) {
            return ResponseEntity.internalServerError().body(Map.of("error", e.getMessage()));
        }
    }

    /**
     * GET /api/whoami
     * Returns current user info from the validated JWT.
     */
    @GetMapping("/whoami")
    public ResponseEntity<?> whoami(org.springframework.security.core.Authentication auth) {
        if (auth == null || !auth.isAuthenticated()) {
            return ResponseEntity.status(401).body(Map.of("error", "Not authenticated"));
        }
        ctf.nobility.model.NobilityUser user = (ctf.nobility.model.NobilityUser) auth.getPrincipal();
        return ResponseEntity.ok(Map.of(
            "username", user.getUsername(),
            "role", user.getRole(),
            "isAdmin", user.isAdmin()
        ));
    }
}
