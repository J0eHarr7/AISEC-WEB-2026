"""
CVE-2025-3248 CTF Challenge - "The Ghost in the LLM"
Simulates Langflow < 1.3.0 vulnerable /api/v1/validate/code endpoint
"""

import ast
import time
import re
import json
import logging
import threading
import os
from flask import Flask, request, jsonify, render_template, session, redirect, url_for
from functools import wraps
import hashlib
import secrets

app = Flask(__name__)
app.secret_key = secrets.token_hex(32)

logging.basicConfig(
    level=logging.INFO,
    format='[%(asctime)s] %(levelname)s %(message)s'
)
logger = logging.getLogger(__name__)

# ─── Fake user database ──────────────────────────────────────────────────────
USERS = {
    "admin": hashlib.sha256(b"S3cur3P@ssw0rd!CTF").hexdigest(),
    "demo":  hashlib.sha256(b"demo1234").hexdigest(),
}

# ─── Rate limiting (weak, bypassable) ────────────────────────────────────────
_rate_store: dict = {}
_rate_lock = threading.Lock()

def rate_limit(max_calls: int = 30, window: int = 60):
    def decorator(f):
        @wraps(f)
        def wrapper(*args, **kwargs):
            ip = request.remote_addr
            now = time.time()
            with _rate_lock:
                calls = [t for t in _rate_store.get(ip, []) if now - t < window]
                if len(calls) >= max_calls:
                    return jsonify({"error": "Rate limit exceeded"}), 429
                calls.append(now)
                _rate_store[ip] = calls
            return f(*args, **kwargs)
        return wrapper
    return decorator

# ─── The "WAF" - deliberately weak regex filter ──────────────────────────────
BLOCKED_PATTERNS = [
    r'\bimport\b',
    r'\bos\b',
    r'\bsystem\b',
    r'\beval\b',
    r'\bexec\b',
    r'\bsubprocess\b',
    r'\bopen\b',
    r'\bfile\b',
    r'\bread\b',
    r'\bwrite\b',
    r'\bshutil\b',
    r'nc\s+',
    r'bash\s+-i',
    r'\/bin\/sh',
    r'curl\s+',
    r'wget\s+',
]

def waf_check(code: str) -> tuple[bool, str]:
    """
    Simulated WAF. Blocks obvious keywords but is trivially bypassed
    by string encoding, __import__, getattr, etc.
    Returns (blocked: bool, reason: str)
    """
    for pattern in BLOCKED_PATTERNS:
        if re.search(pattern, code, re.IGNORECASE):
            return True, f"Blocked pattern detected: {pattern}"
    return False, ""

# ─── The Vulnerable Validation Endpoint ──────────────────────────────────────
def _execute_code_unsafe(code: str) -> dict:
    """
    THE VULNERABLE FUNCTION.
    Simulates Langflow's build_and_cache_graph code validation.
    Uses exec() on attacker-controlled code, mirroring CVE-2025-3248.

    In real Langflow, the code is parsed with AST but then exec()'d
    in the current process context. Decorators are evaluated at class
    definition time, which means @payload decorators run immediately.
    """
    result = {"valid": False, "error": None}

    try:
        # AST parse first (like Langflow does) - this does NOT prevent execution
        tree = ast.parse(code)

        # The actual exec() - this is the vulnerability
        # Decorators on the top-level function are evaluated here
        namespace = {}
        exec(compile(tree, "<validate>", "exec"), namespace)
        result["valid"] = True

    except SyntaxError as e:
        result["error"] = "Syntax error in component code"
    except Exception as e:
        # Generic error - no stdout/stderr leaked to attacker
        result["error"] = "Component validation failed"
        logger.warning(f"Validation exception (ip={request.remote_addr}): {type(e).__name__}")

    return result


# ─── Routes ───────────────────────────────────────────────────────────────────

@app.route("/")
def index():
    if "user" in session:
        return render_template("dashboard.html", user=session["user"])
    return render_template("login.html")

@app.route("/login", methods=["GET", "POST"])
def login():
    if request.method == "POST":
        username = request.form.get("username", "")
        password = request.form.get("password", "")
        pw_hash = hashlib.sha256(password.encode()).hexdigest()

        if username in USERS and USERS[username] == pw_hash:
            session["user"] = username
            logger.info(f"Login success: {username} from {request.remote_addr}")
            return redirect(url_for("dashboard"))
        else:
            logger.warning(f"Failed login attempt: {username} from {request.remote_addr}")
            return render_template("login.html", error="Invalid credentials")

    return render_template("login.html")

@app.route("/logout")
def logout():
    session.clear()
    return redirect(url_for("login"))

@app.route("/dashboard")
def dashboard():
    if "user" not in session:
        return redirect(url_for("login"))
    return render_template("dashboard.html", user=session["user"])

@app.route("/builder")
def builder():
    if "user" not in session:
        return redirect(url_for("login"))
    return render_template("builder.html", user=session["user"])

# ─── THE VULNERABLE ENDPOINT ─────────────────────────────────────────────────
# This route is intentionally unauthenticated (CVE-2025-3248 behavior)
# Players discover this via directory brute-forcing or JS source inspection
@app.route("/api/v1/validate/code", methods=["POST"])
@rate_limit(max_calls=60, window=60)
def validate_code():
    """
    CVE-2025-3248: Unauthenticated remote code execution via code validation.
    The endpoint accepts arbitrary Python code and executes it.
    """
    try:
        data = request.get_json(force=True, silent=True)
        if not data:
            return jsonify({"valid": False, "error": "Invalid JSON body"}), 400

        code = data.get("code", "")
        if not isinstance(code, str):
            return jsonify({"valid": False, "error": "code must be a string"}), 400

        if len(code) > 8192:
            return jsonify({"valid": False, "error": "Code too long"}), 400

        # WAF check
        blocked, reason = waf_check(code)
        if blocked:
            logger.warning(f"WAF blocked from {request.remote_addr}: {reason}")
            return jsonify({"valid": False, "error": "Component contains restricted operations"}), 403

        # *** VULNERABLE EXECUTION ***
        result = _execute_code_unsafe(code)
        return jsonify(result)

    except Exception as e:
        logger.error(f"Unexpected error in validate_code: {e}")
        return jsonify({"valid": False, "error": "Internal server error"}), 500


# ─── Additional API endpoints (authenticated - for the UI) ───────────────────

@app.route("/api/v1/flows", methods=["GET"])
def get_flows():
    if "user" not in session:
        return jsonify({"error": "Unauthorized"}), 401
    flows = [
        {"id": "flow-001", "name": "GPT-4 Data Pipeline", "status": "active", "nodes": 7},
        {"id": "flow-002", "name": "Claude Summarizer", "status": "active", "nodes": 4},
        {"id": "flow-003", "name": "RAG Knowledge Base", "status": "building", "nodes": 12},
        {"id": "flow-004", "name": "Multi-Agent Orchestrator", "status": "error", "nodes": 9},
    ]
    return jsonify({"flows": flows})

@app.route("/api/v1/components", methods=["GET"])
def get_components():
    if "user" not in session:
        return jsonify({"error": "Unauthorized"}), 401
    components = [
        {"id": "c001", "name": "LLM", "category": "models", "version": "1.2.9"},
        {"id": "c002", "name": "VectorStore", "category": "memory", "version": "1.2.9"},
        {"id": "c003", "name": "CustomTool", "category": "tools", "version": "1.2.9"},
        {"id": "c004", "name": "PromptTemplate", "category": "prompts", "version": "1.2.9"},
        {"id": "c005", "name": "TextSplitter", "category": "processing", "version": "1.2.9"},
    ]
    return jsonify({"components": components})

@app.route("/api/v1/validate/code", methods=["GET"])
def validate_code_info():
    """Hint: method not allowed reveals the endpoint exists"""
    return jsonify({"error": "Method not allowed", "hint": "POST application/json"}), 405

# Health check
@app.route("/health")
def health():
    return jsonify({"status": "ok", "version": "1.2.9", "service": "langflow-oss"})

# ─── Error handlers ───────────────────────────────────────────────────────────
@app.errorhandler(404)
def not_found(e):
    return jsonify({"error": "Not found"}), 404

@app.errorhandler(500)
def server_error(e):
    return jsonify({"error": "Internal server error"}), 500

# Factory function — lets gunicorn use "app:create_app()" syntax
def create_app():
    return app

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=False)
