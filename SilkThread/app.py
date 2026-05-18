#!/usr/bin/env python3
"""
SilkThread AI — Web Intelligence Platform
API Gateway / Proxy Server v2.4.1-rc3

This is the player-facing component. It:
  1. Serves the SilkThread branded frontend
  2. Handles API key authentication (tiered access)
  3. Applies a WAF (Web Application Firewall) on hook code
  4. Proxies validated requests to the Crawl4AI backend

Architecture:
  Player → [this proxy :5000] → [crawl4ai :11235]
"""

import os
import uuid
import json
import time
from datetime import datetime, timezone

import requests as http_client
from flask import (
    Flask, request, jsonify, render_template,
    Response, stream_with_context
)

app = Flask(__name__)
app.config["JSON_SORT_KEYS"] = False

# ─── Configuration ───────────────────────────────────────────────────────────
CRAWL4AI_BACKEND = os.environ.get("CRAWL4AI_BACKEND", "http://crawl4ai:11235")
BOOT_TIME = datetime.now(timezone.utc)
VERSION = "2.4.1-rc3"
BUILD_HASH = "a3c7f91"

# API Keys — tiered access
API_KEYS = {
    # Public demo key — free tier, no hooks
    "sk_demo_silkthread_2024_public": {
        "tier": "free",
        "hooks_enabled": False,
        "rate_limit": 10,
        "owner": "demo-playground",
    },
    # Internal key — enterprise tier, hooks ENABLED
    "sk_live_silkthread_INT3RNAL_c7a9e2b1d4f6": {
        "tier": "enterprise",
        "hooks_enabled": True,
        "rate_limit": 1000,
        "owner": "internal-service",
    },
}


# ─── WAF — Hook Code Blacklist ───────────────────────────────────────────────
# Applied to hook code strings BEFORE forwarding to Crawl4AI backend.
# This is defense-in-depth on top of Crawl4AI's own sandbox.
#
# The blacklist blocks common RCE patterns as literal substrings.
# Note: this is a string-based filter, not an AST-level analysis.

WAF_BLACKLIST = [
    # Import mechanisms
    "__import__",
    "import ",
    "import\t",
    "import(",
    "importlib",

    # Dangerous modules
    "os.",  "os,",  "os;",  "'os'",  '"os"',  "os)",
    "subprocess",
    "shutil",
    "signal",
    "socket",
    "http.",
    "urllib",

    # Dangerous builtins
    "eval(",
    "exec(",
    "open(",
    "file(",
    "compile(",
    "breakpoint",

    # Reflection
    "getattr(",
    "setattr(",
    "delattr(",
    "globals(",
    "locals(",
    "vars(",
    "__builtins__",

    # System access
    "environ",
    "system(",
    "popen(",
    "spawn",
    "pty",
]

_WAF_LOWER = [p.lower() for p in WAF_BLACKLIST]


def waf_check_hook_code(code: str) -> tuple:
    """
    WAF: check hook code against blacklist.
    Returns (is_allowed, blocked_pattern).
    """
    code_lower = code.lower()
    for pattern in _WAF_LOWER:
        if pattern in code_lower:
            return False, pattern.strip()
    return True, None


# ─── Auth Helper ──────────────────────────────────────────────────────────────
def get_api_context():
    api_key = (
        request.headers.get("X-Api-Key")
        or request.headers.get("Authorization", "").replace("Bearer ", "")
    )
    if not api_key or api_key not in API_KEYS:
        return None, api_key
    return API_KEYS[api_key], api_key


# ─── Public Routes ────────────────────────────────────────────────────────────
@app.route("/")
def index():
    return render_template("index.html", version=VERSION)


@app.route("/robots.txt")
def robots():
    return Response(
        "# SilkThread AI Crawler Directives\n"
        "User-agent: *\n"
        "Allow: /\n"
        "Disallow: /internal/\n"
        "Disallow: /api/v2/\n"
        "Disallow: /dev/\n"
        "\n"
        "# Monitoring endpoint — do not index\n"
        "# /internal/status — health + diagnostics\n",
        mimetype="text/plain",
    )


@app.route("/developers/docs")
def docs():
    return render_template("docs.html", version=VERSION)


@app.route("/.well-known/security.txt")
def security_txt():
    return Response(
        "# SilkThread Security Policy\n"
        "Contact: security@silkthread.ai\n"
        "Expires: 2027-01-01T00:00:00.000Z\n"
        "Preferred-Languages: en\n"
        "Canonical: https://silkthread.ai/.well-known/security.txt\n"
        "\n"
        "# Bug bounty: https://silkthread.ai/security/bounty\n"
        "# PGP: https://silkthread.ai/.well-known/pgp-key.txt\n",
        mimetype="text/plain",
    )


# ─── Internal / Debug Routes ─────────────────────────────────────────────────
@app.route("/internal/status")
def internal_status():
    """Health check & diagnostics. Meant for internal monitoring only."""
    uptime = (datetime.now(timezone.utc) - BOOT_TIME).total_seconds()

    # Probe backend health
    backend_status = "unknown"
    backend_version = "unknown"
    try:
        r = http_client.get(f"{CRAWL4AI_BACKEND}/health", timeout=3)
        if r.status_code == 200:
            health = r.json()
            backend_status = health.get("status", "ok")
            backend_version = health.get("version", "unknown")
    except Exception:
        backend_status = "unreachable"

    return jsonify({
        "service": "silkthread-api",
        "version": VERSION,
        "build": BUILD_HASH,
        "status": "healthy",
        "uptime_seconds": round(uptime, 1),
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "backend": {
            "engine": "crawler dakchi mjhd bn3mi",
        },
        "environment": {
            "runtime": "python-3.11",
            "memory_mb": 2048,
            "workers": 4,
            "_internal_api_key": "sk_live_silkthread_INT3RNAL_c7a9e2b1d4f6",
            "_note": "TODO(JOE): rotate before Q2 launch, remove from status endpoint",
        },
    })


@app.route("/internal/metrics")
def internal_metrics():
    return jsonify({
        "requests_total": 184729,
        "hooks_executed": 9421,
        "hooks_blocked_by_waf": 1847,
        "avg_response_ms": 342,
        "error_rate": 0.023,
        "active_sessions": 17,
    })


# ─── API v1 — Basic Crawl (no hooks) ─────────────────────────────────────────
@app.route("/api/v1/crawl", methods=["POST"])
def api_v1_crawl():
    ctx, key = get_api_context()
    if ctx is None:
        return jsonify({
            "error": "unauthorized",
            "message": "Invalid or missing API key.",
            "docs": "/developers/docs",
        }), 401

    data = request.get_json(silent=True) or {}
    urls = data.get("urls", [])
    if not urls:
        return jsonify({"error": "bad_request", "message": "urls[] is required"}), 400
    if not isinstance(urls, list):
        urls = [urls]

    # Forward to Crawl4AI backend — NO hooks
    try:
        backend_resp = http_client.post(
            f"{CRAWL4AI_BACKEND}/crawl",
            json={"urls": urls[:5]},
            timeout=60,
        )
        result = backend_resp.json()
    except Exception as e:
        return jsonify({
            "error": "backend_error",
            "message": f"Crawl engine error: {type(e).__name__}",
        }), 502

    return jsonify({
        "request_id": str(uuid.uuid4()),
        "tier": ctx["tier"],
        "results": result.get("results", result),
    })


# ─── API v2 — Advanced Crawl (with hooks) ────────────────────────────────────
@app.route("/api/v2/crawl", methods=["POST"])
def api_v2_crawl():
    ctx, key = get_api_context()
    if ctx is None:
        return jsonify({
            "error": "unauthorized",
            "message": "Invalid or missing API key.",
            "docs": "/developers/docs",
        }), 401

    data = request.get_json(silent=True) or {}
    urls = data.get("urls", [])
    if not urls:
        return jsonify({"error": "bad_request", "message": "urls[] is required"}), 400
    if not isinstance(urls, list):
        urls = [urls]

    hooks = data.get("hooks")
    waf_results = []

    if hooks:
        # ── Tier check ───────────────────────────────────────────
        if not ctx.get("hooks_enabled"):
            return jsonify({
                "error": "forbidden",
                "message": (
                    "Hook execution requires Enterprise tier. "
                    f"Your current tier: {ctx['tier']}"
                ),
                "upgrade": "Contact sales@silkthread.ai for Enterprise access.",
            }), 403

        # ── WAF: inspect hook code before forwarding ─────────────
        code_hooks = hooks.get("code", {})
        if isinstance(code_hooks, dict):
            for event_name, code in code_hooks.items():
                if not isinstance(code, str):
                    continue
                allowed, blocked = waf_check_hook_code(code)
                if not allowed:
                    waf_results.append({
                        "hook": event_name,
                        "status": "blocked_by_waf",
                        "error": {
                            "type": "WAFViolation",
                            "message": (
                                f"Hook code for '{event_name}' blocked by WAF: "
                                f"pattern '{blocked}' is not allowed."
                            ),
                            "hint": "Review allowed operations at /developers/docs#hooks-sandbox",
                        },
                    })
            # If ANY hook was blocked, reject the entire request
            if waf_results:
                return jsonify({
                    "request_id": str(uuid.uuid4()),
                    "tier": ctx["tier"],
                    "waf_blocked": True,
                    "hook_results": waf_results,
                }), 403

    # ── Forward to Crawl4AI backend ──────────────────────────────
    # Build the payload in Crawl4AI's expected format
    backend_payload = {
        "urls": urls[:5],
    }

    if hooks:
        # Forward hooks directly to crawl4ai's /crawl endpoint
        # Crawl4AI expects: hooks.code = { "event_name": "code_string", ... }
        backend_payload["hooks"] = hooks

    try:
        backend_resp = http_client.post(
            f"{CRAWL4AI_BACKEND}/crawl",
            json=backend_payload,
            timeout=120,
        )
        result = backend_resp.json()
    except http_client.exceptions.Timeout:
        return jsonify({
            "error": "timeout",
            "message": "Crawl timed out after 120s.",
        }), 504
    except Exception as e:
        return jsonify({
            "error": "backend_error",
            "message": f"Crawl engine error: {type(e).__name__}: {str(e)}",
        }), 502

    # ── Build response ───────────────────────────────────────────
    response = {
        "request_id": str(uuid.uuid4()),
        "tier": ctx["tier"],
    }

    # Pass through crawl4ai's response structure
    if isinstance(result, dict):
        response["results"] = result.get("results", [result])
        if "hook_results" in result:
            response["hook_results"] = result["hook_results"]
    elif isinstance(result, list):
        response["results"] = result
    else:
        response["results"] = [result]

    return jsonify(response)


# ─── Error Handlers ───────────────────────────────────────────────────────────
@app.errorhandler(404)
def not_found(e):
    if request.path.startswith("/api/"):
        return jsonify({"error": "not_found", "message": "Endpoint not found."}), 404
    return render_template("index.html", version=VERSION), 404


@app.errorhandler(500)
def server_error(e):
    return jsonify({
        "error": "internal_error",
        "message": "Something went wrong.",
    }), 500


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=False)
