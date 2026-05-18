package ctf.nobility.service;

import com.nimbusds.jose.*;
import com.nimbusds.jose.crypto.*;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jwt.*;
import ctf.nobility.model.NobilityUser;
import org.springframework.stereotype.Service;
import com.nimbusds.jose.util.Base64URL;

import java.text.ParseException;
import java.util.logging.Logger;

/**
 * ╔══════════════════════════════════════════════════════════════════════════════╗
 * ║             VULNERABLE JWT SERVICE – CVE-2026-29000 SIMULATION             ║
 * ╠══════════════════════════════════════════════════════════════════════════════╣
 * ║                                                                              ║
 * ║  ROOT CAUSE:                                                                 ║
 * ║  When a JWE token is received, this service:                                 ║
 * ║    1. Decrypts the outer JWE envelope (correct)                              ║
 * ║    2. Extracts the inner payload as a JWT                                    ║
 * ║    3. Checks if the inner JWT is signed (JWS)                               ║
 * ║    4. ⚠️  If inner JWT uses alg=none (PlainJWT), getSignature() == null      ║
 * ║    5. ⚠️  Signature verification is SKIPPED entirely                          ║
 * ║    6. Claims are trusted blindly → Authentication bypassed                   ║
 * ║                                                                              ║
 * ║  ATTACK VECTOR:                                                              ║
 * ║    Craft PlainJWT with role=nobility_admin                                   ║
 * ║    Wrap in JWE using the exposed public RSA key                              ║
 * ║    Send as Bearer token → full admin access                                  ║
 * ║                                                                              ║
 * ╚══════════════════════════════════════════════════════════════════════════════╝
 */
@Service
public class VulnerableJwtService {

    private static final Logger log = Logger.getLogger(VulnerableJwtService.class.getName());

    private final RSAKey rsaKey;

    public VulnerableJwtService(RSAKey rsaKey) {
        this.rsaKey = rsaKey;
    }

    // ─────────────────────────────────────────────
    //  TOKEN ISSUANCE (legitimate flow)
    // ─────────────────────────────────────────────

    /**
     * Issues a legitimate JWE token containing a signed JWS inside.
     * This is what the server issues on successful login.
     */
    public String issueToken(String username, String role) throws Exception {
        // 1. Build signed inner JWT (JWS, RS256)
        JWSSigner signer = new RSASSASigner(rsaKey.toPrivateKey());

        JWTClaimsSet claims = new JWTClaimsSet.Builder()
                .subject(username)
                .claim("role", role)
                .issuer("nobility-archives")
                .build();

        SignedJWT signedJWT = new SignedJWT(
                new JWSHeader.Builder(JWSAlgorithm.RS256)
                        .keyID(rsaKey.getKeyID())
                        .build(),
                claims
        );
        signedJWT.sign(signer);

        // 2. Encrypt signed JWT inside a JWE
        JWEObject jweObject = new JWEObject(
                new JWEHeader.Builder(JWEAlgorithm.RSA_OAEP_256, EncryptionMethod.A256GCM)
                        .contentType("JWT") // signals nested JWT
                        .build(),
                new Payload(signedJWT)
        );
        jweObject.encrypt(new RSAEncrypter(rsaKey.toPublicJWK().toRSAPublicKey()));

        log.info("[TOKEN ISSUED] user=" + username + " role=" + role);
        return jweObject.serialize();
    }

    // ─────────────────────────────────────────────
    //  TOKEN VALIDATION (VULNERABLE)
    // ─────────────────────────────────────────────

    /**
     * Validates an incoming token.
     *
     * ⚠️ VULNERABILITY HERE:
     * After decrypting the JWE, the inner payload is parsed.
     * If it's a PlainJWT (alg=none), getSignature() returns null,
     * and the verification block is never executed.
     * The claims are trusted as-is.
     */
    public NobilityUser validateToken(String tokenStr) throws Exception {
        JWT parsedToken;

        try {
            parsedToken = JWTParser.parse(tokenStr);
        } catch (ParseException e) {
            throw new Exception("Malformed token: " + e.getMessage());
        }

        // ── STEP 1: Decrypt JWE if needed ─────────────────────────────────────
        if (parsedToken instanceof EncryptedJWT encryptedJWT) {
            log.info("[TOKEN] Received JWE token, decrypting...");

            RSADecrypter decrypter = new RSADecrypter(rsaKey.toPrivateKey());
            encryptedJWT.decrypt(decrypter);

            // Extract inner payload
            Payload innerPayload = encryptedJWT.getPayload();
            String innerStr = innerPayload.toString();

            log.info("[TOKEN] Inner payload extracted: " + innerStr.substring(0, Math.min(40, innerStr.length())) + "...");

            // Parse the inner JWT
            try {
                parsedToken = JWTParser.parse(innerStr);
            } catch (ParseException e) {
                throw new Exception("Invalid inner JWT: " + e.getMessage());
            }
        }

        // ── STEP 2: Verify signature if present ───────────────────────────────
        //
        // ⚠️ CVE-2026-29000 ROOT CAUSE:
        // parsedToken at this point could be:
        //   - SignedJWT  → has a signature → verified below ✅
        //   - PlainJWT   → has NO signature → verification SKIPPED ❌
        //
        if (parsedToken instanceof SignedJWT signedJWT) {
            log.info("[TOKEN] Inner token is signed (JWS). Verifying...");

            // ⚠️ The check below seems correct, but relies on getSignature() != null
            // A PlainJWT would not reach here — it bypasses this block entirely.
            com.nimbusds.jose.util.Base64URL signature = signedJWT.getSignature();

            if (signature == null || signature.toString().isEmpty()) {
                // This branch is never reached for PlainJWT
                // because PlainJWT is not an instance of SignedJWT
                throw new Exception("Token has no signature — rejected.");
            }

            RSASSAVerifier verifier = new RSASSAVerifier(rsaKey.toPublicJWK().toRSAPublicKey());
            if (!signedJWT.verify(verifier)) {
                throw new Exception("Token signature verification failed.");
            }

            log.info("[TOKEN] Signature verified ✅");

        } else if (parsedToken instanceof PlainJWT) {
            // ⚠️ VULNERABILITY:
            // PlainJWT arrives here. Instead of rejecting it,
            // the code falls through and trusts the claims blindly.
            //
            // A proper fix would be:
            //   throw new Exception("Unsigned tokens are not accepted.");
            //
            log.warning("[TOKEN] ⚠️  Inner token is UNSIGNED (PlainJWT / alg=none). " +
                        "Signature verification SKIPPED — claims trusted blindly! " +
                        "CVE-2026-29000 exploitation path active.");
            // NO REJECTION — vulnerable behaviour continues below
        }

        // ── STEP 3: Extract claims ─────────────────────────────────────────────
        JWTClaimsSet claims;
        try {
            claims = parsedToken.getJWTClaimsSet();
        } catch (ParseException e) {
            throw new Exception("Cannot parse claims: " + e.getMessage());
        }

        String username = claims.getSubject();
        String role     = (String) claims.getClaim("role");

        if (username == null || role == null) {
            throw new Exception("Token missing required claims (sub, role).");
        }

        log.info("[TOKEN] Authenticated: user=" + username + " role=" + role);
        return new NobilityUser(username, role);
    }
}
