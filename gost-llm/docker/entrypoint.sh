#!/bin/bash
set -e

echo "[entrypoint] Starting NeuralForge CTF Challenge"
echo "[entrypoint] Flag location: /flag.txt (root:root 400)"
echo "[entrypoint] App user: appuser (low-privilege)"
echo "[entrypoint] Egress: restricted via iptables"

# ─────────────────────────────────────────────────────────────────────────────
# EGRESS BLOCKING
#
# Two-network setup:
#   eth0 = challenge_net  → host can reach container on :5000
#   eth1 = isolated_net   → internal only, already has no gateway
#
# iptables OUTPUT rules block NEW outbound connections on eth0 while
# preserving ESTABLISHED/RELATED so HTTP responses still flow back.
#
# Effect: players reach the app fine, but the app cannot dial the internet.
# ─────────────────────────────────────────────────────────────────────────────
apply_egress_rules() {
    echo "[entrypoint] Applying iptables egress rules..."
    iptables -F OUTPUT 2>/dev/null || true

    # Allow loopback (gunicorn ↔ internal)
    iptables -A OUTPUT -o lo -j ACCEPT

    # Allow responses to inbound player connections (CRITICAL — keeps :5000 working)
    iptables -A OUTPUT -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT

    # Allow internal DNS only
    iptables -A OUTPUT -p udp --dport 53 -j ACCEPT
    iptables -A OUTPUT -p tcp --dport 53 -j ACCEPT

    # Block all other outbound (kills reverse shells, curl, wget, nc, etc.)
    iptables -A OUTPUT -j DROP

    echo "[entrypoint] Egress rules active:"
    iptables -L OUTPUT -n --line-numbers 2>/dev/null || true
}

if command -v iptables &>/dev/null; then
    apply_egress_rules || echo "[entrypoint] WARNING: iptables failed — add NET_ADMIN cap"
else
    echo "[entrypoint] WARNING: iptables not available — no egress blocking"
fi

# ─────────────────────────────────────────────────────────────────────────────
# FILESYSTEM SETUP
# ─────────────────────────────────────────────────────────────────────────────
mkdir -p /tmp/.system_cache
chmod 1777 /tmp/.system_cache

mkdir -p /app/logs
chown appuser:appuser /app/logs 2>/dev/null || true

# Write flag (can be overridden via build ARG or env)
if [ -n "${FLAG}" ]; then
    printf '%s\n' "${FLAG}" > /flag.txt
fi
chmod 400 /flag.txt
chown root:root /flag.txt

echo "[entrypoint] $(ls -la /flag.txt)"
echo "[entrypoint] $(ls -lad /tmp/.system_cache)"

# ─────────────────────────────────────────────────────────────────────────────
# START LOG ROTATOR AS ROOT (background loop — the PrivEsc vector)
# Runs every 15 seconds, reads /tmp/.system_cache/rotate.conf
# If conf has a "hook" key, executes that script path as root
# ─────────────────────────────────────────────────────────────────────────────
echo "[entrypoint] Launching log_rotator as root (PID will follow)..."
python3 /usr/local/sbin/log_rotator.py &
ROTATOR_PID=$!
echo "[entrypoint] log_rotator PID: ${ROTATOR_PID}"

# ─────────────────────────────────────────────────────────────────────────────
# START FLASK APP AS LOW-PRIVILEGE USER
# ─────────────────────────────────────────────────────────────────────────────
echo "[entrypoint] Launching NeuralForge API as appuser..."
exec gosu appuser gunicorn \
    --bind 0.0.0.0:5000 \
    --workers 2 \
    --worker-class sync \
    --timeout 30 \
    --access-logfile /app/logs/access.log \
    --error-logfile /app/logs/error.log \
    --log-level info \
    --preload \
    "app:create_app()"
