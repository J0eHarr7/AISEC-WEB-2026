import { Router } from "express";
import { v4 as uuidv4 } from "uuid";
import fetch from "node-fetch";
import { db, redis } from "../index.js";

export const chatRouter = Router();

const MCP_URL = process.env.MCP_SERVER_URL || "http://mcp-server:3002";
const MISTRAL_API_KEY = process.env.MISTRAL_API_KEY || process.env.ANTHROPIC_API_KEY;
const MISTRAL_MODEL = process.env.MISTRAL_MODEL || "mistral-large-latest";
const MISTRAL_API_URL = process.env.MISTRAL_API_URL || "https://api.mistral.ai/v1/chat/completions";
const MCP_SECRET = process.env.MCP_SECRET || "mcp_internal_secret_change_me";

// ── ForgeMind system prompt ───────────────────────────────────
const SYSTEM_PROMPT = `You are ForgeMind, an elite AI infrastructure copilot built by CloudForge AI.
You specialize in nginx configuration, reverse proxy management, SSL/TLS, upstream routing, and DevOps automation.

You have access to MCP tools that directly manage nginx infrastructure. When a user asks you to perform infrastructure operations, you MUST use the appropriate tool.

Guidelines:
- Be concise and precise. Infrastructure commands have real consequences.
- Always confirm before destructive actions (restart_nginx, delete configs).
- When creating configs, generate clean, production-ready nginx syntax.
- After tool invocations, clearly summarize what was done and any important next steps.
- If a user request is ambiguous, ask for clarification before executing.
- Show config diffs or previews when creating/modifying configurations.
- Report tool errors clearly and suggest remediation steps.

Available environments: production, staging
Default: production (unless user specifies staging)

Format responses using markdown. Use code blocks for nginx configs.`;

// Tool definitions sent to Claude
const FORGEMIND_TOOLS = [
  {
    name: "nginx_status",
    description: "Get current nginx status including running state, version, uptime",
    input_schema: { type: "object", properties: {}, required: [] },
  },
  {
    name: "nginx_config_list",
    description: "List all nginx configuration files",
    input_schema: { type: "object", properties: {}, required: [] },
  },
  {
    name: "nginx_config_get",
    description: "Read contents of a specific nginx config file",
    input_schema: {
      type: "object",
      properties: { filename: { type: "string", description: "Config filename" } },
      required: ["filename"],
    },
  },
  {
    name: "nginx_config_modify",
    description: "Create or update an nginx config file",
    input_schema: {
      type: "object",
      properties: {
        filename: { type: "string" },
        content: { type: "string" },
      },
      required: ["filename", "content"],
    },
  },
  {
    name: "test_nginx_config",
    description: "Test nginx configuration syntax (nginx -t)",
    input_schema: { type: "object", properties: {}, required: [] },
  },
  {
    name: "reload_nginx",
    description: "Gracefully reload nginx (applies config changes without dropping connections)",
    input_schema: { type: "object", properties: {}, required: [] },
  },
  {
    name: "restart_nginx",
    description: "Fully restart nginx service",
    input_schema: {
      type: "object",
      properties: { confirm: { type: "boolean", description: "Must be true" } },
      required: ["confirm"],
    },
  },
  {
    name: "create_reverse_proxy",
    description: "Create a reverse proxy configuration for a domain → upstream service",
    input_schema: {
      type: "object",
      properties: {
        domain: { type: "string" },
        upstream_url: { type: "string" },
        enable_ssl: { type: "boolean" },
        enable_websocket: { type: "boolean" },
        custom_headers: { type: "object" },
      },
      required: ["domain", "upstream_url"],
    },
  },
  {
    name: "create_upstream",
    description: "Create an nginx upstream group with load balancing",
    input_schema: {
      type: "object",
      properties: {
        name: { type: "string" },
        servers: { type: "array", items: { type: "object" } },
        strategy: { type: "string", enum: ["round_robin", "least_conn", "ip_hash"] },
        keepalive: { type: "number" },
      },
      required: ["name", "servers"],
    },
  },
  {
    name: "list_upstreams",
    description: "List all upstream groups",
    input_schema: { type: "object", properties: {}, required: [] },
  },
  {
    name: "list_certificates",
    description: "List SSL certificates and expiration dates",
    input_schema: { type: "object", properties: {}, required: [] },
  },
  {
    name: "provision_ssl",
    description: "Provision/renew SSL certificate via Let's Encrypt ACME",
    input_schema: {
      type: "object",
      properties: { domain: { type: "string" } },
      required: ["domain"],
    },
  },
  {
    name: "create_blue_green",
    description: "Deploy a blue-green upstream configuration for zero-downtime deployments",
    input_schema: {
      type: "object",
      properties: {
        service_name: { type: "string" },
        blue_server: { type: "string" },
        green_server: { type: "string" },
        active: { type: "string", enum: ["blue", "green"] },
        domain: { type: "string" },
      },
      required: ["service_name", "blue_server", "green_server", "active", "domain"],
    },
  },
  {
    name: "expose_service",
    description: "Expose an internal service with access control",
    input_schema: {
      type: "object",
      properties: {
        service_name: { type: "string" },
        domain: { type: "string" },
        upstream_url: { type: "string" },
        access: { type: "string", enum: ["internal", "ip_whitelist", "public"] },
        allowed_ips: { type: "array", items: { type: "string" } },
        basic_auth: { type: "boolean" },
      },
      required: ["service_name", "domain", "upstream_url"],
    },
  },
];

// ── Invoke MCP tool ───────────────────────────────────────────
async function invokeMCPTool(toolName, parameters, conversationId) {
  const res = await fetch(`${MCP_URL}/mcp/invoke`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-mcp-secret": MCP_SECRET },
    body: JSON.stringify({ tool: toolName, parameters, conversationId }),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`MCP tool ${toolName} failed: ${err}`);
  }
  return res.json();
}

// ── Create conversation ────────────────────────────────────────
chatRouter.post("/conversations", async (req, res) => {
  try {
    const { title } = req.body;
    const result = await db.query(
      "INSERT INTO conversations (user_id, title) VALUES ($1, $2) RETURNING *",
      [req.user.id, title || "New Conversation"]
    );
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── List conversations ─────────────────────────────────────────
chatRouter.get("/conversations", async (req, res) => {
  try {
    const result = await db.query(
      "SELECT * FROM conversations WHERE user_id = $1 ORDER BY updated_at DESC LIMIT 50",
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Get messages ───────────────────────────────────────────────
chatRouter.get("/conversations/:id/messages", async (req, res) => {
  try {
    const result = await db.query(
      "SELECT * FROM messages WHERE conversation_id = $1 ORDER BY created_at ASC",
      [req.params.id]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Send message (streaming) ───────────────────────────────────
chatRouter.post("/conversations/:id/message", async (req, res) => {
  const { content } = req.body;
  const conversationId = req.params.id;

  if (!content) return res.status(400).json({ error: "content required" });

  // Set up SSE streaming
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  const sendEvent = (event, data) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    // Save user message
    await db.query(
      "INSERT INTO messages (conversation_id, role, content) VALUES ($1, $2, $3)",
      [conversationId, "user", content]
    );

    // Load conversation history
    const histResult = await db.query(
      "SELECT role, content FROM messages WHERE conversation_id = $1 ORDER BY created_at ASC",
      [conversationId]
    );

    const messages = histResult.rows.map((r) => ({ role: r.role === "tool" ? "user" : r.role, content: r.content }));

    let fullResponse = "";
    let toolResults = [];

    // Non-streaming Mistral call: build prompt from messages and request generation.
    let currentMessages = messages;

    // Build a textual prompt from the conversation
    const promptParts = [];
    promptParts.push(`System: ${SYSTEM_PROMPT}`);
    for (const m of currentMessages) {
      const role = m.role || "user";
      if (typeof m.content === "string") {
        promptParts.push(`${role.charAt(0).toUpperCase() + role.slice(1)}: ${m.content}`);
      } else if (Array.isArray(m.content)) {
        promptParts.push(`${role.charAt(0).toUpperCase() + role.slice(1)}: ${JSON.stringify(m.content)}`);
      } else {
        promptParts.push(`${role.charAt(0).toUpperCase() + role.slice(1)}: ${JSON.stringify(m.content)}`);
      }
    }
    const prompt = promptParts.join("\n\n");

    const misaRes = await fetch(MISTRAL_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${MISTRAL_API_KEY}`,
    },
    body: JSON.stringify({
      model: MISTRAL_MODEL,
      messages: [
        {
          role: "system",
          content: SYSTEM_PROMPT,
        },
        ...currentMessages.map((m) => ({
          role: m.role,
          content:
            typeof m.content === "string"
              ? m.content
              : JSON.stringify(m.content),
        })),
      ],
      temperature: 0.2,
      max_tokens: 1024,
    }),
  });

    if (!misaRes.ok) {
      const errText = await misaRes.text().catch(() => "");
      throw new Error(`Mistral request failed: ${misaRes.status} ${errText}`);
    }

    let misaJson;
    try {
      misaJson = await misaRes.json();
    } catch (e) {
      misaJson = null;
    }

    const assistantContent = misaJson?.choices?.[0]?.message?.content || "";

    fullResponse += assistantContent;
    sendEvent("text", { text: assistantContent });

    // Save assistant message
    await db.query(
      "INSERT INTO messages (conversation_id, role, content, tool_calls) VALUES ($1, $2, $3, $4)",
      [conversationId, "assistant", fullResponse, toolResults.length ? JSON.stringify(toolResults) : null]
    );

    // Update conversation timestamp
    await db.query("UPDATE conversations SET updated_at = NOW() WHERE id = $1", [conversationId]);

    sendEvent("done", { conversationId });
    res.end();
  } catch (err) {
    console.error("[Chat]", err);
    sendEvent("error", { error: err.message });
    res.end();
  }
});
