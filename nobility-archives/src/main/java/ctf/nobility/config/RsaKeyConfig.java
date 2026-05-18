package ctf.nobility.config;

import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.logging.Logger;

/**
 * Generates the RSA key pair at startup.
 *
 * ⚠️ CTF Design Note:
 * The PUBLIC key is intentionally exposed at /api/public-key
 * so participants can use it to encrypt their forged PlainJWT inside a JWE.
 *
 * The PRIVATE key is kept server-side for decryption.
 */
@Configuration
public class RsaKeyConfig {

    private static final Logger log = Logger.getLogger(RsaKeyConfig.class.getName());

    @Bean
    public RSAKey rsaKey() throws Exception {
        RSAKey key = new RSAKeyGenerator(2048)
                .keyID("nobility-key-2026")
                .generate();
        log.info("[NOBILITY ARCHIVES] RSA Key pair generated. Key ID: " + key.getKeyID());
        return key;
    }
}
