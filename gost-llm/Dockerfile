# ─────────────────────────────────────────────────────────────────────────────
# CTF Challenge: "The Ghost in the LLM"
# CVE-2025-3248 — Langflow < 1.3.0 Unauthenticated RCE
#
# Architecture (matches your running logs):
#   - gunicorn binds 0.0.0.0:5000 as low-privilege "appuser"
#   - log_rotator.py runs as root in the background (the PrivEsc vector)
#   - NO nginx (direct gunicorn), NO supervisor, NO system cron
#   - entrypoint.sh is the sole PID 1 orchestrator
# ─────────────────────────────────────────────────────────────────────────────
FROM python:3.11-slim-bookworm

LABEL challenge="The Ghost in the LLM" cve="CVE-2025-3248" difficulty="Hard"

ARG FLAG="AISEC{gh0st_1n_th3_llm_4st_byp4ss_rce_priv3sc}"
ENV FLAG=${FLAG}

# ─── System packages ─────────────────────────────────────────────────────────
RUN apt-get update && apt-get install -y --no-install-recommends \
        iptables \
        iproute2 \
        gosu \
        procps \
        curl \
        netcat-openbsd \
        ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# ─── Python dependencies ─────────────────────────────────────────────────────
COPY app/requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r /app/requirements.txt

# ─── Application code ────────────────────────────────────────────────────────
COPY app/ /app/
WORKDIR /app

# ─── Low-privilege user (runs the Flask app) ─────────────────────────────────
RUN groupadd -r appuser && \
    useradd -r -g appuser -d /app -s /usr/sbin/nologin appuser && \
    chown -R appuser:appuser /app

# ─── Log rotator (root-owned, runs as root — the PrivEsc vector) ─────────────
COPY rootscripts/log_rotator.py /usr/local/sbin/log_rotator.py
RUN chmod 700 /usr/local/sbin/log_rotator.py && \
    chown root:root /usr/local/sbin/log_rotator.py

# ─── Log directory ───────────────────────────────────────────────────────────
RUN mkdir -p /app/logs && chown appuser:appuser /app/logs

# ─── Flag (root-only read) ───────────────────────────────────────────────────
RUN printf '%s\n' "${FLAG}" > /flag.txt && \
    chmod 400 /flag.txt && \
    chown root:root /flag.txt

# ─── World-writable cache dir (PrivEsc landing zone) ─────────────────────────
RUN mkdir -p /tmp/.system_cache && chmod 1777 /tmp/.system_cache

# ─── Entrypoint ──────────────────────────────────────────────────────────────
COPY docker/entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

EXPOSE 5000

HEALTHCHECK --interval=20s --timeout=5s --start-period=15s --retries=3 \
    CMD curl -sf http://localhost:5000/health || exit 1

ENTRYPOINT ["/entrypoint.sh"]
