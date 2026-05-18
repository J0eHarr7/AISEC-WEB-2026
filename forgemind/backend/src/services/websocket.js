import jwt from "jsonwebtoken";
import { JWT_SECRET } from "../index.js";

export function setupWebSocket(wss, { redis }) {
  const sub = redis.duplicate();

  sub.subscribe("mcp:tool-result", "mcp:tool-error", "nginx:reloaded", "nginx:config-changed");

  sub.on("message", (channel, message) => {
    const data = JSON.parse(message);
    broadcast(wss, { type: channel, ...data });
  });

  wss.on("connection", (ws, req) => {
    // Auth via query param token
    const url = new URL(req.url, "http://localhost");
    const token = url.searchParams.get("token");

    try {
      ws.user = jwt.verify(token, JWT_SECRET);
    } catch {
      ws.close(1008, "Unauthorized");
      return;
    }

    ws.isAlive = true;
    ws.on("pong", () => (ws.isAlive = true));

    ws.send(JSON.stringify({ type: "connected", user: ws.user.name, timestamp: new Date().toISOString() }));

    ws.on("message", (raw) => {
      try {
        const msg = JSON.parse(raw);
        if (msg.type === "ping") ws.send(JSON.stringify({ type: "pong" }));
      } catch {}
    });

    ws.on("close", () => {
      ws.isAlive = false;
    });
  });

  // Heartbeat
  setInterval(() => {
    wss.clients.forEach((ws) => {
      if (!ws.isAlive) return ws.terminate();
      ws.isAlive = false;
      ws.ping();
    });
  }, 30000);
}

function broadcast(wss, data) {
  const msg = JSON.stringify(data);
  wss.clients.forEach((client) => {
    if (client.readyState === 1) client.send(msg);
  });
}
