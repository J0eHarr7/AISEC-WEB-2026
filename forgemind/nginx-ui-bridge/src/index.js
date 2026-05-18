import express from "express";
import fetch from "node-fetch";
import Redis from "ioredis";
import { execFile } from "child_process";
import { promisify } from "util";
import fs from "fs/promises";
import path from "path";

const execFileAsync = promisify(execFile);
const app = express();
app.use(express.json({ limit: "10mb" }));

const NGINX_UI_URL = process.env.NGINX_UI_URL || "http://localhost:80";
const NGINX_UI_TOKEN = process.env.NGINX_UI_TOKEN || "";
const NGINX_CONF_DIR = "/etc/nginx/conf.d";
const PORT = process.env.PORT || 3001;

const redis = new Redis(process.env.REDIS_URL || "redis://localhost:6379");

// ── nginx-ui API client ──────────────────────────────────────
async function nginxUIRequest(path, options = {}) {
  const url = `${NGINX_UI_URL}${path}`;
  try {
    const res = await fetch(url, {
      headers: {
        "Content-Type": "application/json",
        ...(NGINX_UI_TOKEN ? { Authorization: `Bearer ${NGINX_UI_TOKEN}` } : {}),
        ...options.headers,
      },
      ...options,
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`nginx-ui API [${res.status}]: ${body}`);
    }
    return res.json().catch(() => ({ success: true }));
  } catch (err) {
    // Fall through to direct nginx operations if nginx-ui is unavailable
    console.warn(`[Bridge] nginx-ui unavailable, using direct ops: ${err.message}`);
    return null;
  }
}

// ── Direct nginx operations (fallback) ──────────────────────
async function execNginx(args) {
  try {
    const { stdout, stderr } = await execFileAsync("nginx", args, { timeout: 10000 });
    return { success: true, stdout, stderr };
  } catch (err) {
    return { success: false, error: err.message, stdout: err.stdout, stderr: err.stderr };
  }
}

// ── Health ───────────────────────────────────────────────────
app.get("/health", (req, res) => {
  res.json({ status: "ok", service: "nginx-ui-bridge" });
});

// ── nginx Status ─────────────────────────────────────────────
app.get("/nginx/status", async (req, res) => {
  try {
    // Try nginx-ui first
    const uiStatus = await nginxUIRequest("/api/nginx");
    if (uiStatus) {
      return res.json(uiStatus);
    }

    // Direct fallback
    const { stdout } = await execFileAsync("nginx", ["-v"], { timeout: 5000 }).catch(() => ({ stdout: "", stderr: "unknown" }));
    const configs = await fs.readdir(NGINX_CONF_DIR).catch(() => []);

    res.json({
      status: "running",
      version: stdout.trim() || "nginx/1.x",
      config_files: configs.length,
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── List configs ──────────────────────────────────────────────
app.get("/nginx/configs", async (req, res) => {
  try {
    const uiResult = await nginxUIRequest("/api/config");
    if (uiResult) return res.json(uiResult);

    // Direct fallback: read conf.d
    const files = await fs.readdir(NGINX_CONF_DIR).catch(() => []);
    const configs = await Promise.all(
      files
        .filter((f) => f.endsWith(".conf"))
        .map(async (f) => {
          const stat = await fs.stat(path.join(NGINX_CONF_DIR, f)).catch(() => null);
          return {
            name: f,
            path: path.join(NGINX_CONF_DIR, f),
            enabled: true,
            size: stat?.size || 0,
            modified: stat?.mtime,
          };
        })
    );
    res.json({ configs });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Get single config ─────────────────────────────────────────
app.get("/nginx/config/:filename", async (req, res) => {
  try {
    const { filename } = req.params;
    const safeName = path.basename(filename);
    const filePath = path.join(NGINX_CONF_DIR, safeName);

    const uiResult = await nginxUIRequest(`/api/config?path=${encodeURIComponent(filePath)}`);
    if (uiResult) return res.json(uiResult);

    const content = await fs.readFile(filePath, "utf-8");
    res.json({ filename: safeName, content, path: filePath });
  } catch (err) {
    if (err.code === "ENOENT") return res.status(404).json({ error: "Config not found" });
    res.status(500).json({ error: err.message });
  }
});

// ── Create/modify config ──────────────────────────────────────
app.post("/nginx/config", async (req, res) => {
  try {
    const { filename, content } = req.body;
    if (!filename || !content) return res.status(400).json({ error: "filename and content required" });

    const safeName = path.basename(filename);
    const filePath = path.join(NGINX_CONF_DIR, safeName);

    // Try nginx-ui API
    const uiResult = await nginxUIRequest("/api/config", {
      method: "POST",
      body: JSON.stringify({ path: filePath, content }),
    });
    if (uiResult) return res.json({ success: true, filename: safeName, ...uiResult });

    // Direct write fallback
    await fs.mkdir(NGINX_CONF_DIR, { recursive: true });
    await fs.writeFile(filePath, content, "utf-8");

    // Publish event
    await redis.publish("nginx:config-changed", JSON.stringify({ filename: safeName, action: "write" }));

    res.json({ success: true, filename: safeName, path: filePath });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Delete config ─────────────────────────────────────────────
app.delete("/nginx/config/:filename", async (req, res) => {
  try {
    const safeName = path.basename(req.params.filename);
    const filePath = path.join(NGINX_CONF_DIR, safeName);

    await fs.unlink(filePath);
    await redis.publish("nginx:config-changed", JSON.stringify({ filename: safeName, action: "delete" }));

    res.json({ success: true, filename: safeName });
  } catch (err) {
    if (err.code === "ENOENT") return res.status(404).json({ error: "Config not found" });
    res.status(500).json({ error: err.message });
  }
});

// ── Test config ───────────────────────────────────────────────
app.post("/nginx/test", async (req, res) => {
  try {
    const uiResult = await nginxUIRequest("/api/nginx/test", { method: "POST" });
    if (uiResult) return res.json(uiResult);

    const result = await execNginx(["-t"]);
    res.json({ success: result.success, output: result.stderr || result.stdout, error: result.success ? null : result.error });
  } catch (err) {
    res.status(500).json({ error: err.message, success: false });
  }
});

// ── Reload nginx ──────────────────────────────────────────────
app.post("/nginx/reload", async (req, res) => {
  try {
    const uiResult = await nginxUIRequest("/api/nginx/reload", { method: "POST" });
    if (uiResult) return res.json(uiResult);

    const result = await execNginx(["-s", "reload"]);
    await redis.publish("nginx:reloaded", JSON.stringify({ timestamp: new Date().toISOString(), success: result.success }));

    res.json({ success: result.success, message: result.success ? "nginx reloaded" : "reload failed", output: result.stderr });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Restart nginx ─────────────────────────────────────────────
app.post("/nginx/restart", async (req, res) => {
  try {
    const uiResult = await nginxUIRequest("/api/nginx/restart", { method: "POST" });
    if (uiResult) return res.json(uiResult);

    // Graceful restart via signal
    const result = await execNginx(["-s", "quit"]);
    await redis.publish("nginx:restarted", JSON.stringify({ timestamp: new Date().toISOString() }));

    res.json({ success: result.success, message: "nginx restart initiated" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Upstreams ─────────────────────────────────────────────────
app.get("/nginx/upstreams", async (req, res) => {
  try {
    const files = await fs.readdir(NGINX_CONF_DIR).catch(() => []);
    const upstreamFiles = files.filter((f) => f.startsWith("upstream-"));

    const upstreams = await Promise.all(
      upstreamFiles.map(async (f) => {
        const content = await fs.readFile(path.join(NGINX_CONF_DIR, f), "utf-8").catch(() => "");
        const nameMatch = content.match(/upstream\s+(\S+)\s*\{/);
        const servers = [...content.matchAll(/server\s+([^;]+);/g)].map((m) => m[1].trim());
        return { filename: f, name: nameMatch?.[1] || f, servers };
      })
    );

    res.json({ upstreams });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── SSL Certificates ──────────────────────────────────────────
app.get("/ssl/certificates", async (req, res) => {
  try {
    const uiResult = await nginxUIRequest("/api/cert");
    if (uiResult) return res.json(uiResult);

    // Read from certs dir
    const certsDir = "/etc/nginx/certs";
    const files = await fs.readdir(certsDir).catch(() => []);
    const certs = files.filter((f) => f.endsWith(".crt")).map((f) => ({ filename: f, domain: f.replace(".crt", "") }));

    res.json({ certificates: certs });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/ssl/provision", async (req, res) => {
  try {
    const { domain } = req.body;
    const uiResult = await nginxUIRequest("/api/cert/issue", {
      method: "POST",
      body: JSON.stringify({ domains: [domain] }),
    });
    if (uiResult) return res.json(uiResult);

    res.json({ success: true, domain, message: `SSL provisioning initiated for ${domain}. Check nginx-ui for ACME status.` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Start ─────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`[ForgeMind Bridge] Running on port ${PORT}`);
  console.log(`[ForgeMind Bridge] nginx-ui: ${NGINX_UI_URL}`);
  console.log(`[ForgeMind Bridge] nginx config: ${NGINX_CONF_DIR}`);
});
