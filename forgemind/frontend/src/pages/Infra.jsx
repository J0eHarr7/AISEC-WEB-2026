import React, { useState, useEffect } from "react";
import { api } from "../lib/api.js";

export default function InfraPage() {
  const [status, setStatus] = useState(null);
  const [configs, setConfigs] = useState([]);
  const [upstreams, setUpstreams] = useState([]);
  const [certs, setCerts] = useState([]);
  const [tools, setTools] = useState([]);
  const [envs, setEnvs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reloading, setReloading] = useState(false);
  const [selectedConfig, setSelectedConfig] = useState(null);
  const [configContent, setConfigContent] = useState(null);
  const [tab, setTab] = useState("overview");

  useEffect(() => {
    loadAll();
  }, []);

  const loadAll = async () => {
    setLoading(true);
    const [s, c, u, ce, t, e] = await Promise.allSettled([
      api.getNginxStatus(),
      api.getNginxConfigs(),
      api.getUpstreams(),
      api.getCertificates(),
      api.getMCPTools(),
      api.getEnvironments(),
    ]);
    if (s.status === "fulfilled") setStatus(s.value);
    if (c.status === "fulfilled") setConfigs(c.value?.configs || []);
    if (u.status === "fulfilled") setUpstreams(u.value?.upstreams || []);
    if (ce.status === "fulfilled") setCerts(ce.value?.certificates || []);
    if (t.status === "fulfilled") setTools(t.value?.tools || []);
    if (e.status === "fulfilled") setEnvs(e.value || []);
    setLoading(false);
  };

  const handleReload = async () => {
    setReloading(true);
    try {
      await api.reloadNginx();
      await loadAll();
    } catch {}
    setReloading(false);
  };

  const loadConfig = async (filename) => {
    setSelectedConfig(filename);
    try {
      const data = await api.getNginxConfig(filename);
      setConfigContent(data?.content || "");
    } catch {
      setConfigContent("# Could not load config");
    }
  };

  const TABS = ["overview", "configs", "upstreams", "ssl", "mcp tools"];

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Header */}
      <div className="px-6 py-4 border-b border-forge-border flex items-center justify-between bg-forge-surface">
        <div>
          <h1 className="font-display font-bold text-white text-lg">Infrastructure</h1>
          <p className="text-xs text-forge-text-muted font-mono">nginx environment management</p>
        </div>
        <div className="flex items-center gap-3">
          <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-mono ${
            status ? "border-forge-green/30 bg-forge-green/10 text-forge-green" : "border-forge-border text-forge-text-muted"
          }`}>
            <span className={`w-1.5 h-1.5 rounded-full ${status ? "bg-forge-green animate-pulse" : "bg-forge-text-muted"}`} />
            {status ? "nginx running" : "unknown"}
          </div>
          <button
            onClick={handleReload}
            disabled={reloading}
            className="px-3 py-1.5 rounded-lg border border-forge-border text-xs font-mono text-forge-text-muted hover:text-forge-accent hover:border-forge-accent/40 transition-all disabled:opacity-50"
          >
            {reloading ? "reloading..." : "↻ Reload nginx"}
          </button>
          <button onClick={loadAll} className="px-3 py-1.5 rounded-lg border border-forge-border text-xs font-mono text-forge-text-muted hover:text-white transition-all">
            Refresh
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 px-6 py-2 border-b border-forge-border bg-forge-surface">
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono capitalize transition-all ${
              tab === t ? "bg-forge-accent/10 text-forge-accent" : "text-forge-text-muted hover:text-white"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-6">
        {loading ? (
          <div className="flex items-center justify-center h-40">
            <div className="w-6 h-6 border-2 border-forge-accent border-t-transparent rounded-full animate-spin" />
          </div>
        ) : (
          <>
            {tab === "overview" && <OverviewTab status={status} configs={configs} upstreams={upstreams} certs={certs} envs={envs} />}
            {tab === "configs" && <ConfigsTab configs={configs} selectedConfig={selectedConfig} configContent={configContent} onSelect={loadConfig} />}
            {tab === "upstreams" && <UpstreamsTab upstreams={upstreams} />}
            {tab === "ssl" && <SSLTab certs={certs} />}
            {tab === "mcp tools" && <MCPToolsTab tools={tools} />}
          </>
        )}
      </div>
    </div>
  );
}

function StatCard({ label, value, sub, color = "accent" }) {
  const colors = { accent: "text-forge-accent", green: "text-forge-green", yellow: "text-forge-yellow", orange: "text-forge-orange" };
  return (
    <div className="bg-forge-surface border border-forge-border rounded-xl p-4">
      <div className="text-xs font-mono text-forge-text-muted uppercase tracking-wider mb-2">{label}</div>
      <div className={`font-display font-bold text-2xl ${colors[color]}`}>{value ?? "—"}</div>
      {sub && <div className="text-xs text-forge-text-muted font-mono mt-1">{sub}</div>}
    </div>
  );
}

function OverviewTab({ status, configs, upstreams, certs, envs }) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-4 gap-4">
        <StatCard label="nginx version" value={status?.version?.split("/")[1] || "1.x"} color="accent" />
        <StatCard label="config files" value={configs.length} sub="managed configs" color="green" />
        <StatCard label="upstreams" value={upstreams.length} sub="load balancer groups" color="yellow" />
        <StatCard label="certificates" value={certs.length} sub="SSL/TLS certs" color="orange" />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="bg-forge-surface border border-forge-border rounded-xl p-4">
          <h3 className="font-display font-semibold text-white text-sm mb-3">Environments</h3>
          <div className="space-y-2">
            {envs.map((env) => (
              <div key={env.id} className="flex items-center justify-between py-2 border-b border-forge-border last:border-0">
                <div>
                  <div className="text-sm font-mono text-white">{env.name}</div>
                  <div className="text-xs text-forge-text-muted">{env.description}</div>
                </div>
                <div className={`w-2 h-2 rounded-full ${env.is_active ? "bg-forge-green" : "bg-forge-text-muted"}`} />
              </div>
            ))}
          </div>
        </div>

        <div className="bg-forge-surface border border-forge-border rounded-xl p-4">
          <h3 className="font-display font-semibold text-white text-sm mb-3">nginx Status</h3>
          {status ? (
            <div className="space-y-2 font-mono text-xs">
              {Object.entries(status).map(([k, v]) => (
                <div key={k} className="flex justify-between py-1 border-b border-forge-border last:border-0">
                  <span className="text-forge-text-muted">{k}</span>
                  <span className="text-white">{typeof v === "object" ? JSON.stringify(v) : String(v)}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-forge-text-muted text-sm">Status unavailable</p>
          )}
        </div>
      </div>
    </div>
  );
}

function ConfigsTab({ configs, selectedConfig, configContent, onSelect }) {
  return (
    <div className="flex gap-4 h-full" style={{ minHeight: "400px" }}>
      <div className="w-56 flex-shrink-0 space-y-1">
        {configs.length === 0 && <p className="text-forge-text-muted text-sm font-mono">No configs found</p>}
        {configs.map((c) => (
          <button
            key={c.name}
            onClick={() => onSelect(c.name)}
            className={`w-full text-left px-3 py-2 rounded-lg text-xs font-mono transition-all border ${
              selectedConfig === c.name ? "border-forge-accent/40 bg-forge-accent/5 text-forge-accent" : "border-transparent text-forge-text-muted hover:text-white hover:bg-forge-muted"
            }`}
          >
            {c.name}
          </button>
        ))}
      </div>
      <div className="flex-1 bg-forge-surface border border-forge-border rounded-xl overflow-auto">
        {configContent ? (
          <pre className="p-4 text-xs font-mono text-forge-text whitespace-pre-wrap">{configContent}</pre>
        ) : (
          <div className="flex items-center justify-center h-full text-forge-text-muted text-sm font-mono">
            Select a config file to view
          </div>
        )}
      </div>
    </div>
  );
}

function UpstreamsTab({ upstreams }) {
  return (
    <div className="space-y-3">
      {upstreams.length === 0 && <p className="text-forge-text-muted text-sm font-mono">No upstreams configured</p>}
      {upstreams.map((u) => (
        <div key={u.filename} className="bg-forge-surface border border-forge-border rounded-xl p-4">
          <div className="flex items-center justify-between mb-3">
            <span className="font-mono font-medium text-white">{u.name}</span>
            <span className="text-xs text-forge-text-muted font-mono">{u.filename}</span>
          </div>
          <div className="space-y-1">
            {u.servers?.map((s, i) => (
              <div key={i} className="flex items-center gap-2 text-xs font-mono">
                <div className="w-1.5 h-1.5 rounded-full bg-forge-green" />
                <span className="text-forge-text">{s}</span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function SSLTab({ certs }) {
  return (
    <div className="space-y-3">
      {certs.length === 0 && <p className="text-forge-text-muted text-sm font-mono">No certificates found</p>}
      {certs.map((c, i) => (
        <div key={i} className="bg-forge-surface border border-forge-border rounded-xl p-4 flex items-center justify-between">
          <div>
            <div className="font-mono text-white text-sm">{c.domain || c.filename}</div>
            {c.expiry && <div className="text-xs text-forge-text-muted mt-1">Expires: {c.expiry}</div>}
          </div>
          <div className="w-2 h-2 rounded-full bg-forge-green" />
        </div>
      ))}
    </div>
  );
}

function MCPToolsTab({ tools }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {tools.map((tool) => (
        <div key={tool.name} className="bg-forge-surface border border-forge-border rounded-xl p-4">
          <div className="flex items-center gap-2 mb-2">
            <div className="w-5 h-5 bg-forge-accent/10 rounded flex items-center justify-center">
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#00d4ff" strokeWidth="2">
                <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>
              </svg>
            </div>
            <span className="font-mono text-forge-accent text-sm">{tool.name}</span>
          </div>
          <p className="text-xs text-forge-text-muted leading-relaxed">{tool.description}</p>
        </div>
      ))}
    </div>
  );
}
