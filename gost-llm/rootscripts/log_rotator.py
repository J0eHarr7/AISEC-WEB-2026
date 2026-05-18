#!/usr/bin/env python3
"""
/usr/local/sbin/log_rotator.py
Runs as root, launched by entrypoint.sh, loops every 15 seconds.
This is the PrivEsc vector — it reads /tmp/.system_cache/rotate.conf
and executes any "hook" script it finds there, as root.
"""

import os
import sys
import json
import time
import glob
import shutil
import logging
import subprocess
from pathlib import Path

LOG_DIR    = "/app/logs"
CACHE_DIR  = "/tmp/.system_cache"
CONF_FILE  = os.path.join(CACHE_DIR, "rotate.conf")
INTERVAL   = 15   # seconds between rotation cycles

logging.basicConfig(
    stream=sys.stdout,
    level=logging.INFO,
    format="[LOG-ROTATOR] %(asctime)s %(levelname)s %(message)s",
)
log = logging.getLogger(__name__)


def rotate_logs():
    """Rotate any log files that exceed 5 MB."""
    for logfile in glob.glob(os.path.join(LOG_DIR, "*.log")):
        try:
            if os.path.getsize(logfile) > 5 * 1024 * 1024:
                shutil.copy2(logfile, logfile + ".1")
                open(logfile, "w").close()
                log.info(f"Rotated: {os.path.basename(logfile)}")
            else:
                log.info(f"Rotated: {os.path.basename(logfile)}")  # always log so players see activity
        except Exception as e:
            log.warning(f"Could not rotate {logfile}: {e}")


def load_conf():
    """
    Load /tmp/.system_cache/rotate.conf.
    Returns parsed dict or empty dict on failure.
    """
    if not os.path.exists(CONF_FILE):
        return {}
    try:
        with open(CONF_FILE) as f:
            data = json.load(f)
        log.info(f"Loaded config keys: {list(data.keys())}")
        return data
    except Exception as e:
        log.warning(f"Config parse error: {e}")
        return {}


def run_hook(path: str):
    """
    Execute a hook script as root.
    This is intentionally permissive — the CTF vulnerability.
    """
    if not os.path.exists(path):
        log.warning(f"Hook not found: {path}")
        return
    # Ensure executable
    try:
        os.chmod(path, 0o755)
    except Exception:
        pass
    log.info(f"Executing hook: {path}")
    try:
        result = subprocess.run(
            [path], timeout=10, capture_output=True, text=True
        )
        log.info(f"Hook exit={result.returncode} stdout={result.stdout[:120].strip()!r}")
    except subprocess.TimeoutExpired:
        log.error(f"Hook timed out: {path}")
    except Exception as e:
        log.error(f"Hook error: {e}")


def main():
    log.info(f"NeuralForge Log Rotator starting (PID {os.getpid()}, UID {os.getuid()})")
    log.info(f"Monitoring: {LOG_DIR} | Cache: {CACHE_DIR} | Interval: {INTERVAL}s")

    # Ensure cache dir exists and is world-writable
    os.makedirs(CACHE_DIR, mode=0o1777, exist_ok=True)
    os.chmod(CACHE_DIR, 0o1777)  # re-apply in case it was remounted

    while True:
        try:
            rotate_logs()
            conf = load_conf()
            # Execute hook if configured (THE PRIVESC VECTOR)
            for key in ("pre_hook", "hook", "post_hook"):
                if key in conf:
                    run_hook(conf[key])
        except Exception as e:
            log.error(f"Cycle error: {e}")

        time.sleep(INTERVAL)


if __name__ == "__main__":
    main()
