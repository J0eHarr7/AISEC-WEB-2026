const API_BASE = import.meta.env.VITE_API_URL || "/api";

class API {
  constructor() {
    this.token = localStorage.getItem("forge_token");
  }

  setToken(token) {
    this.token = token;
    if (token) localStorage.setItem("forge_token", token);
    else localStorage.removeItem("forge_token");
  }

  headers() {
    return {
      "Content-Type": "application/json",
      ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
    };
  }

  async request(path, options = {}) {
    const res = await fetch(`${API_BASE}${path}`, {
      headers: this.headers(),
      ...options,
    });
    if (res.status === 401) {
      this.setToken(null);
      window.location.href = "/login";
      throw new Error("Session expired");
    }
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || "Request failed");
    }
    return res.json();
  }

  // Auth
  async login(email, password) {
    const data = await this.request("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    this.setToken(data.token);
    return data;
  }

  async me() {
    return this.request("/auth/me");
  }

  // Conversations
  async getConversations() {
    return this.request("/chat/conversations");
  }

  async createConversation(title) {
    return this.request("/chat/conversations", {
      method: "POST",
      body: JSON.stringify({ title }),
    });
  }

  async getMessages(conversationId) {
    return this.request(`/chat/conversations/${conversationId}/messages`);
  }

  // Infrastructure
  async getNginxStatus() {
    return this.request("/infra/status");
  }

  async getNginxConfigs() {
    return this.request("/infra/configs");
  }

  async getNginxConfig(filename) {
    return this.request(`/infra/configs/${encodeURIComponent(filename)}`);
  }

  async reloadNginx() {
    return this.request("/infra/reload", { method: "POST" });
  }

  async getUpstreams() {
    return this.request("/infra/upstreams");
  }

  async getCertificates() {
    return this.request("/infra/certificates");
  }

  async getMCPTools() {
    return this.request("/infra/mcp/tools");
  }

  async getEnvironments() {
    return this.request("/infra/environments");
  }

  // Operations
  async getOperations() {
    return this.request("/ops");
  }

  async getOpsStats() {
    return this.request("/ops/stats");
  }

  // Streaming message
  sendMessage(conversationId, content, callbacks) {
    const { onText, onToolStart, onToolInvoke, onToolResult, onToolError, onDone, onError } = callbacks;

    const fetchStream = async () => {
      const res = await fetch(`${API_BASE}/chat/conversations/${conversationId}/message`, {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify({ content }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Failed" }));
        onError?.(err.error);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop();

        for (const line of lines) {
          if (line.startsWith("event: ")) {
            const event = line.slice(7).trim();
            const dataLine = lines[lines.indexOf(line) + 1];
            if (dataLine?.startsWith("data: ")) {
              try {
                const data = JSON.parse(dataLine.slice(6));
                if (event === "text") onText?.(data.text);
                else if (event === "tool-start") onToolStart?.(data);
                else if (event === "tool-invoke") onToolInvoke?.(data);
                else if (event === "tool-result") onToolResult?.(data);
                else if (event === "tool-error") onToolError?.(data);
                else if (event === "done") onDone?.(data);
                else if (event === "error") onError?.(data.error);
              } catch {}
            }
          }
        }
      }
    };

    fetchStream().catch((err) => onError?.(err.message));
  }
}

export const api = new API();
