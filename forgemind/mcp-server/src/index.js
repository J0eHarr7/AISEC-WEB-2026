import express from "express";
import { createServer } from "http";
import { v4 as uuidv4 } from "uuid";
import Redis from "ioredis";
import { toolRegistry } from "./tools/registry.js";
import { BridgeClient } from "./bridge-client.js";

const app = express();
app.use(express.json({ limit: "10mb" }));

const redis = new Redis(process.env.REDIS_URL || "redis://localhost:6379");
const bridge = new BridgeClient(process.env.BRIDGE_URL || "http://localhost:3001");
const MCP_SECRET = process.env.MCP_SECRET || "mcp_internal_secret_change_me";
const PORT = process.env.PORT || 3002;

// ── Auth middleware ─────────────────────────────────────────
const auth = (req, res, next) => {
  const token = req.headers["x-mcp-secret"] || req.query.secret;
  if (token !== MCP_SECRET) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
};

// ── Health ──────────────────────────────────────────────────
app.get("/health", (req, res) => {
  res.json({ status: "ok", service: "forgemind-mcp", tools: toolRegistry.list().length });
});

// ── MCP Manifest ────────────────────────────────────────────
app.get("/mcp/manifest", auth, (req, res) => {
  res.json({
    name: "ForgeMind Infrastructure Copilot",
    version: "1.0.0",
    description: "AI-assisted nginx and infrastructure management",
    tools: toolRegistry.list().map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: t.inputSchema,
    })),
  });
});

// ── SSE Transport (MCP over SSE) ────────────────────────────
const sseClients = new Map();

app.get("/mcp/sse", auth, (req, res) => {
  const clientId = uuidv4();
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  sseClients.set(clientId, res);

  // Send initialization
  sendSSE(res, "connected", { clientId, tools: toolRegistry.list().map((t) => t.name) });

  // Heartbeat
  const hb = setInterval(() => sendSSE(res, "ping", { ts: Date.now() }), 15000);

  req.on("close", () => {
    clearInterval(hb);
    sseClients.delete(clientId);
  });
});

function sendSSE(res, event, data) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

// ── Tool invocation endpoint ─────────────────────────────────
app.post("/mcp/invoke", auth, async (req, res) => {
  const { tool, parameters = {}, requestId = uuidv4(), conversationId } = req.body;

  if (!tool) {
    return res.status(400).json({ error: "tool is required" });
  }

  const toolDef = toolRegistry.get(tool);
  if (!toolDef) {
    return res.status(404).json({ error: `Unknown tool: ${tool}`, available: toolRegistry.list().map((t) => t.name) });
  }

  const startTime = Date.now();

  try {
    // Validate parameters
    const parsed = toolDef.inputSchema ? toolDef.validate(parameters) : parameters;

    // Execute tool
    const result = await toolDef.execute(parsed, { bridge, redis, conversationId });

    const duration = Date.now() - startTime;

    // Publish to Redis for real-time streaming
    await redis.publish(
      "mcp:tool-result",
      JSON.stringify({ requestId, tool, result, duration, conversationId, timestamp: new Date().toISOString() })
    );

    // Broadcast to SSE clients
    for (const [, client] of sseClients) {
      sendSSE(client, "tool-result", { requestId, tool, result, duration });
    }

    res.json({ requestId, tool, result, duration, status: "success" });
  } catch (err) {
    const duration = Date.now() - startTime;
    console.error(`[MCP] Tool ${tool} failed:`, err.message);

    await redis.publish(
      "mcp:tool-error",
      JSON.stringify({ requestId, tool, error: err.message, duration, conversationId })
    );

    res.status(500).json({ requestId, tool, error: err.message, status: "error", duration });
  }
});

// ── List tools ───────────────────────────────────────────────
app.get("/mcp/tools", auth, (req, res) => {
  res.json({ tools: toolRegistry.list() });
});

// ── Start ────────────────────────────────────────────────────
const server = createServer(app);
server.listen(PORT, () => {
  console.log(`[ForgeMind MCP] Server running on port ${PORT}`);
  console.log(`[ForgeMind MCP] ${toolRegistry.list().length} tools registered`);
});

process.on("SIGTERM", () => {
  server.close(() => {
    redis.disconnect();
    process.exit(0);
  });
});
