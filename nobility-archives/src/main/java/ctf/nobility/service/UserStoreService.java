package ctf.nobility.service;

import org.springframework.stereotype.Service;

import java.util.HashMap;
import java.util.Map;

/**
 * Simple in-memory user store for the CTF.
 *
 * Credentials visible to participants:
 *   guest / letmein           → visitor
 *   hunter_abel / crossbow99  → hunter
 *
 * Hidden (unreachable via login — only via token forging):
 *   nobility_admin            → nobility_admin
 */
@Service
public class UserStoreService {

    // username → [password, role]
    private static final Map<String, String[]> USERS = new HashMap<>();

    static {
        USERS.put("guest",       new String[]{"letmein",    "visitor"});
        USERS.put("hunter_abel", new String[]{"crossbow99", "hunter"});
        USERS.put("archivist",   new String[]{"dustybooks", "archivist"});
        // Note: no "nobility_admin" account exists in the credential store.
        // Access must be obtained by forging a token.
    }

    public String[] authenticate(String username, String password) {
        String[] record = USERS.get(username);
        if (record != null && record[0].equals(password)) {
            return record; // [password, role]
        }
        return null;
    }

    public String getRoleForUser(String username) {
        String[] record = USERS.get(username);
        return record != null ? record[1] : null;
    }
}
