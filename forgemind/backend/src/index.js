import express from "express";
import cors from "cors";
import { createServer } from "http";
import { WebSocketServer } from "ws";
import jwt from "jsonwebtoken";
import pg from "pg";
import Redis from "ioredis";
import { authRouter } from "./routes/auth.js";
import { chatRouter } from "./routes/chat.js";
import { infraRouter } from "./routes/infra.js";
import { opsRouter } from "./routes/ops.js";
import { setupWebSocket } from "./services/websocket.js";

const app = express();
const server = createServer(app);

// ── Config ───────────────────────────────────────────────────
export const JWT_SECRET = process.env.JWT_SECRET || "jwt_super_secret";
export const PORT = process.env.PORT || 4000;

// ── DB Pool ───────────────────────────────────────────────────
export const db = new pg.Pool({
  connectionString: process.env.DATABASE_URL || "postgresql://forgemind:forgemind_secret@localhost:5432/forgemind",
  max: 20,
});

// ── Redis ─────────────────────────────────────────────────────
export const redis = new Redis(process.env.REDIS_URL || "redis://localhost:6379");

// ── Middleware ────────────────────────────────────────────────
// For development: allow requests from any origin (no CORS restrictions).
// NOTE: In production, set `CORS_ORIGIN` to a specific origin list.
app.use(cors());
app.use(express.json({ limit: "10mb" }));

// Auth middleware
export const requireAuth = (req, res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return res.status(401).json({ error: "Unauthorized" });
  try {
    req.user = jwt.verify(header.slice(7), JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: "Invalid token" });
  }
};

// ── Routes ────────────────────────────────────────────────────
app.get("/health", async (req, res) => {
  try {
    await db.query("SELECT 1");
    await redis.ping();
    res.json({ status: "ok", service: "forgemind-backend", timestamp: new Date().toISOString() });
  } catch (err) {
    res.status(500).json({ status: "error", error: err.message });
  }
});

app.use("/auth", authRouter);
app.use("/chat", requireAuth, chatRouter);
app.use("/infra", requireAuth, infraRouter);
app.use("/ops", requireAuth, opsRouter);

// ── WebSocket ─────────────────────────────────────────────────
const wss = new WebSocketServer({ server, path: "/ws" });
setupWebSocket(wss, { db, redis });

// ── Start ─────────────────────────────────────────────────────
server.listen(PORT, () => {
  console.log(`[ForgeMind Backend] Running on port ${PORT}`);
});

process.on("SIGTERM", () => {
  server.close(() => {
    db.end();
    redis.disconnect();
    process.exit(0);
  });
});
