import fetch from "node-fetch";

export class BridgeClient {
  constructor(baseUrl) {
    this.baseUrl = baseUrl.replace(/\/$/, "");
  }

  async request(path, options = {}) {
    const url = `${this.baseUrl}${path}`;
    const res = await fetch(url, {
      headers: { "Content-Type": "application/json", ...options.headers },
      ...options,
    });

    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Bridge request failed [${res.status}]: ${body}`);
    }

    return res.json();
  }

  // nginx-ui bridge methods
  async getNginxStatus() {
    return this.request("/nginx/status");
  }

  async getNginxConfig(filename) {
    return this.request(`/nginx/config/${encodeURIComponent(filename)}`);
  }

  async listNginxConfigs() {
    return this.request("/nginx/configs");
  }

  async modifyNginxConfig(filename, content) {
    return this.request("/nginx/config", {
      method: "POST",
      body: JSON.stringify({ filename, content }),
    });
  }

  async deleteNginxConfig(filename) {
    return this.request(`/nginx/config/${encodeURIComponent(filename)}`, {
      method: "DELETE",
    });
  }

  async reloadNginx() {
    return this.request("/nginx/reload", { method: "POST" });
  }

  async restartNginx() {
    return this.request("/nginx/restart", { method: "POST" });
  }

  async testNginxConfig() {
    return this.request("/nginx/test", { method: "POST" });
  }

  async listUpstreams() {
    return this.request("/nginx/upstreams");
  }

  async createUpstream(config) {
    return this.request("/nginx/upstream", {
      method: "POST",
      body: JSON.stringify(config),
    });
  }

  async listCertificates() {
    return this.request("/ssl/certificates");
  }

  async provisionCertificate(domain) {
    return this.request("/ssl/provision", {
      method: "POST",
      body: JSON.stringify({ domain }),
    });
  }

  async getHealthCheck() {
    return this.request("/health");
  }
}
