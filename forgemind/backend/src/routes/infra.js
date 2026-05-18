import { Router } from "express";
import fetch from "node-fetch";
import { db } from "../index.js";

export const infraRouter = Router();
export const opsRouter = Router();

const MCP_URL = process.env.MCP_SERVER_URL || "http://mcp-server:3002";
const MCP_SECRET = process.env.MCP_SECRET || "mcp_internal_secret_change_me";

async function callMCP(tool, parameters = {}) {
  const res = await fetch(`${MCP_URL}/mcp/invoke`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-mcp-secret": MCP_SECRET },
    body: JSON.stringify({ tool, parameters }),
  });
  if (!res.ok) throw new Error(`MCP error: ${await res.text()}`);
  return res.json();
}

// ── Infrastructure endpoints ──────────────────────────────────
infraRouter.get("/status", async (req, res) => {
  try {
    const result = await callMCP("nginx_status");
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

infraRouter.get("/configs", async (req, res) => {
  try {
    const result = await callMCP("nginx_config_list");
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

infraRouter.get("/configs/:filename", async (req, res) => {
  try {
    const result = await callMCP("nginx_config_get", { filename: req.params.filename });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

infraRouter.post("/reload", async (req, res) => {
  try {
    const result = await callMCP("reload_nginx");
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

infraRouter.get("/upstreams", async (req, res) => {
  try {
    const result = await callMCP("list_upstreams");
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

infraRouter.get("/certificates", async (req, res) => {
  try {
    const result = await callMCP("list_certificates");
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

infraRouter.get("/mcp/tools", async (req, res) => {
  try {
    const result = await fetch(`${MCP_URL}/mcp/tools`, {
      headers: { "x-mcp-secret": MCP_SECRET },
    });
    res.json(await result.json());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

infraRouter.get("/environments", async (req, res) => {
  try {
    const result = await db.query("SELECT * FROM environments ORDER BY name");
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Operations log ────────────────────────────────────────────
opsRouter.get("/", async (req, res) => {
  try {
    const { limit = 50, offset = 0 } = req.query;
    const result = await db.query(
      `SELECT o.*, u.name as user_name, u.email as user_email
       FROM operations o
       LEFT JOIN users u ON o.user_id = u.id
       ORDER BY o.executed_at DESC
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

opsRouter.get("/stats", async (req, res) => {
  try {
    const result = await db.query(`
      SELECT
        COUNT(*) as total,
        COUNT(*) FILTER (WHERE status = 'success') as successful,
        COUNT(*) FILTER (WHERE status = 'error') as failed,
        COUNT(DISTINCT tool_name) as unique_tools,
        AVG(duration_ms) as avg_duration_ms
      FROM operations
      WHERE executed_at > NOW() - INTERVAL '24 hours'
    `);
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
