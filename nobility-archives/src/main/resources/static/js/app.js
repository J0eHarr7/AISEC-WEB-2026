/**
 * Nobility Archives — Frontend Utilities
 */

// ─── Token helpers ────────────────────────────────────────────────────────────

function getToken() {
    return document.cookie.split(';')
        .map(c => c.trim().split('='))
        .find(([k]) => k === 'nobility_token')?.[1] ?? null;
}

function clearToken() {
    document.cookie = 'nobility_token=; Max-Age=0; path=/';
}

// ─── Authenticated fetch ──────────────────────────────────────────────────────

async function authFetch(url, options = {}) {
    const token = getToken();
    if (token) {
        options.headers = {
            ...(options.headers || {}),
            'Authorization': `Bearer ${token}`
        };
    }
    return fetch(url, options);
}

// ─── Console Easter Egg ───────────────────────────────────────────────────────

console.log(`
%c🧛 NOBILITY ARCHIVES — SECURITY SYSTEM
%c
Authentication: pac4j-jwt v3.0.1
Token format: JWE (RSA-OAEP-256 / A256GCM)
Inner format: JWS (RS256) — or is it?

Public key: GET /api/public-key
Whoami:     GET /api/whoami

%c"Encryption conceals. Signatures protect. One without the other is nothing."
`,
'color: #c9973a; font-size: 14px; font-weight: bold;',
'color: #888; font-size: 12px;',
'color: #8b1a1a; font-style: italic; font-size: 11px;'
);
