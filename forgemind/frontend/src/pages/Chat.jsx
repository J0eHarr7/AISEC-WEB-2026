import React, { useState, useEffect, useRef, useCallback } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { api } from "../lib/api.js";
import { formatDistanceToNow } from "date-fns";

const SUGGESTIONS = [
  "Show nginx status and running configurations",
  "Create a reverse proxy for staging.api.internal → http://app:3000",
  "List all SSL certificates with expiration dates",
  "Deploy a blue-green upstream for the payments service",
  "Expose the monitoring dashboard on internal networks only",
  "Reload nginx safely after configuration changes",
  "Create an upstream group with 3 load-balanced backend servers",
];

export default function ChatPage({ user }) {
  const [conversations, setConversations] = useState([]);
  const [activeConvId, setActiveConvId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [streamingMsg, setStreamingMsg] = useState(null);
  const [toolEvents, setToolEvents] = useState([]);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    api.getConversations().then(setConversations).catch(() => {});
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamingMsg]);

  const loadConversation = async (convId) => {
    setActiveConvId(convId);
    setMessages([]);
    setStreamingMsg(null);
    try {
      const msgs = await api.getMessages(convId);
      setMessages(msgs);
    } catch {}
  };

  const newConversation = async () => {
    try {
      const conv = await api.createConversation("New session");
      setConversations((prev) => [conv, ...prev]);
      setActiveConvId(conv.id);
      setMessages([]);
    } catch {}
  };

  const sendMessage = useCallback(
    async (text) => {
      if (!text.trim() || streaming) return;

      let convId = activeConvId;
      if (!convId) {
        const conv = await api.createConversation(text.slice(0, 60));
        setConversations((prev) => [conv, ...prev]);
        setActiveConvId(conv.id);
        convId = conv.id;
      }

      const userMsg = { id: Date.now(), role: "user", content: text, created_at: new Date().toISOString() };
      setMessages((prev) => [...prev, userMsg]);
      setInput("");
      setStreaming(true);
      setToolEvents([]);
      setStreamingMsg({ role: "assistant", content: "", created_at: new Date().toISOString() });

      let fullText = "";

      api.sendMessage(convId, text, {
        onText: (chunk) => {
          fullText += chunk;
          setStreamingMsg((prev) => ({ ...prev, content: fullText }));
        },
        onToolStart: (data) => {
          setToolEvents((prev) => [...prev, { type: "start", ...data, ts: Date.now() }]);
        },
        onToolInvoke: (data) => {
          setToolEvents((prev) => [...prev, { type: "invoke", ...data, ts: Date.now() }]);
        },
        onToolResult: (data) => {
          setToolEvents((prev) => [...prev, { type: "result", ...data, ts: Date.now() }]);
        },
        onToolError: (data) => {
          setToolEvents((prev) => [...prev, { type: "error", ...data, ts: Date.now() }]);
        },
        onDone: () => {
          const assistantMsg = { id: Date.now() + 1, role: "assistant", content: fullText, created_at: new Date().toISOString() };
          setMessages((prev) => [...prev, assistantMsg]);
          setStreamingMsg(null);
          setStreaming(false);
          setConversations((prev) =>
            prev.map((c) => (c.id === convId ? { ...c, updated_at: new Date().toISOString() } : c))
          );
        },
        onError: (err) => {
          setStreamingMsg(null);
          setStreaming(false);
          setMessages((prev) => [
            ...prev,
            { id: Date.now() + 1, role: "assistant", content: `⚠️ Error: ${err}`, created_at: new Date().toISOString() },
          ]);
        },
      });
    },
    [activeConvId, streaming]
  );

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  };

  return (
    <div className="h-full flex">
      {/* Conversation list */}
      <div className="w-48 flex-shrink-0 border-r border-forge-border bg-forge-bg flex flex-col">
        <div className="p-3 border-b border-forge-border">
          <button
            onClick={newConversation}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg border border-forge-border text-forge-text-muted hover:text-forge-accent hover:border-forge-accent/40 text-xs font-mono transition-all"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 5v14M5 12h14"/></svg>
            New Session
          </button>
        </div>
        <div className="flex-1 overflow-y-auto py-2">
          {conversations.map((conv) => (
            <button
              key={conv.id}
              onClick={() => loadConversation(conv.id)}
              className={`w-full text-left px-3 py-2.5 text-xs transition-all border-l-2 ${
                activeConvId === conv.id
                  ? "border-forge-accent text-white bg-forge-accent/5"
                  : "border-transparent text-forge-text-muted hover:text-white hover:bg-forge-muted"
              }`}
            >
              <div className="font-mono truncate">{conv.title || "Session"}</div>
              <div className="text-[10px] text-forge-text-muted mt-0.5">
                {formatDistanceToNow(new Date(conv.updated_at), { addSuffix: true })}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Chat area */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-4 py-6 space-y-6">
          {messages.length === 0 && !streamingMsg && (
            <div className="h-full flex flex-col items-center justify-center">
              <div className="text-center mb-8">
                <div className="w-14 h-14 bg-forge-accent/10 border border-forge-accent/20 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#00d4ff" strokeWidth="1.8">
                    <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>
                  </svg>
                </div>
                <h2 className="font-display font-bold text-white text-xl mb-2">ForgeMind Copilot</h2>
                <p className="text-forge-text-muted text-sm max-w-sm">
                  Your AI-native infrastructure assistant. Manage nginx, reverse proxies, SSL, and upstreams with natural language.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-2 w-full max-w-lg">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    onClick={() => sendMessage(s)}
                    className="text-left px-4 py-3 rounded-lg border border-forge-border hover:border-forge-accent/40 hover:bg-forge-accent/5 transition-all group"
                  >
                    <span className="text-xs font-mono text-forge-text-muted group-hover:text-forge-accent transition-colors">→ </span>
                    <span className="text-sm text-forge-text group-hover:text-white transition-colors">{s}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => (
            <Message key={msg.id} msg={msg} />
          ))}

          {/* Tool events during streaming */}
          {toolEvents.length > 0 && (
            <div className="space-y-1.5 animate-fadeIn">
              {toolEvents.map((evt, i) => (
                <ToolEvent key={i} event={evt} />
              ))}
            </div>
          )}

          {streamingMsg && (
            <Message msg={streamingMsg} streaming />
          )}

          <div ref={bottomRef} />
        </div>

        {/* Input */}
        <div className="px-4 pb-4">
          <div className={`flex items-end gap-2 bg-forge-surface border rounded-xl px-4 py-3 transition-colors ${streaming ? "border-forge-accent/30" : "border-forge-border focus-within:border-forge-accent/60"}`}>
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={streaming ? "ForgeMind is working..." : "Ask ForgeMind anything about your infrastructure..."}
              disabled={streaming}
              rows={1}
              style={{ resize: "none", minHeight: "24px", maxHeight: "120px" }}
              className="flex-1 bg-transparent text-sm text-white placeholder-forge-text-muted outline-none font-mono leading-6"
              onInput={(e) => {
                e.target.style.height = "auto";
                e.target.style.height = Math.min(e.target.scrollHeight, 120) + "px";
              }}
            />
            <button
              onClick={() => sendMessage(input)}
              disabled={!input.trim() || streaming}
              className="w-8 h-8 bg-forge-accent rounded-lg flex items-center justify-center hover:bg-cyan-300 transition-colors disabled:opacity-30 disabled:cursor-not-allowed flex-shrink-0"
            >
              {streaming ? (
                <div className="w-3.5 h-3.5 border-2 border-forge-bg border-t-transparent rounded-full animate-spin" />
              ) : (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#080c10" strokeWidth="2.5">
                  <path d="M22 2L11 13M22 2L15 22l-4-9-9-4 19-7z"/>
                </svg>
              )}
            </button>
          </div>
          <p className="text-[10px] text-forge-text-muted font-mono text-center mt-2">
            Enter to send · Shift+Enter for newline · ForgeMind can make real infrastructure changes
          </p>
        </div>
      </div>
    </div>
  );
}

function Message({ msg, streaming }) {
  const isUser = msg.role === "user";
  return (
    <div className={`flex gap-3 animate-slideUp ${isUser ? "justify-end" : "justify-start"}`}>
      {!isUser && (
        <div className="w-7 h-7 rounded-lg bg-forge-accent/10 border border-forge-accent/20 flex items-center justify-center flex-shrink-0 mt-0.5">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#00d4ff" strokeWidth="2">
            <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>
          </svg>
        </div>
      )}
      <div className={`max-w-2xl ${isUser ? "order-first" : ""}`}>
        {isUser ? (
          <div className="bg-forge-accent/10 border border-forge-accent/20 rounded-xl px-4 py-3">
            <p className="text-sm text-white font-mono whitespace-pre-wrap">{msg.content}</p>
          </div>
        ) : (
          <div className={`prose-forge text-sm ${streaming ? "typing-cursor" : ""}`}>
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
          </div>
        )}
        <div className="text-[10px] text-forge-text-muted font-mono mt-1 px-1">
          {formatDistanceToNow(new Date(msg.created_at), { addSuffix: true })}
        </div>
      </div>
    </div>
  );
}

function ToolEvent({ event }) {
  const colors = {
    start: "border-forge-accent/30 text-forge-accent",
    invoke: "border-forge-yellow/30 text-forge-yellow",
    result: "border-forge-green/30 text-forge-green",
    error: "border-forge-red/30 text-forge-red",
  };
  const icons = {
    start: "⚙",
    invoke: "↗",
    result: "✓",
    error: "✗",
  };

  return (
    <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border bg-forge-surface text-xs font-mono ${colors[event.type] || colors.start}`}>
      <span>{icons[event.type]}</span>
      <span className="opacity-70">{event.type === "result" ? "completed" : event.type}</span>
      <span className="font-bold">{event.tool || event.name}</span>
      {event.duration && <span className="opacity-50 ml-auto">{event.duration}ms</span>}
    </div>
  );
}
