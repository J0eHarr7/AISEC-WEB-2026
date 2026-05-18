import React, { useState, useEffect } from "react";
import { api } from "../lib/api.js";
import { formatDistanceToNow, format } from "date-fns";

export default function OpsPage() {
  const [ops, setOps] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [filter, setFilter] = useState("all");

  useEffect(() => {
    loadAll();
    const interval = setInterval(loadAll, 15000);
    return () => clearInterval(interval);
  }, []);

  const loadAll = async () => {
    const [o, s] = await Promise.allSettled([api.getOperations(), api.getOpsStats()]);
    if (o.status === "fulfilled") setOps(o.value || []);
    if (s.status === "fulfilled") setStats(s.value);
    setLoading(false);
  };

  const filtered = filter === "all" ? ops : ops.filter((o) => o.status === filter);

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Header */}
      <div className="px-6 py-4 border-b border-forge-border bg-forge-surface flex items-center justify-between">
        <div>
          <h1 className="font-display font-bold text-white text-lg">Operations</h1>
          <p className="text-xs text-forge-text-muted font-mono">real-time infrastructure audit log</p>
        </div>
        <button onClick={loadAll} className="px-3 py-1.5 rounded-lg border border-forge-border text-xs font-mono text-forge-text-muted hover:text-white transition-all">
          ↻ Refresh
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {/* Stats */}
        {stats && (
          <div className="grid grid-cols-5 gap-3 mb-6">
            <StatCard label="Total ops (24h)" value={stats.total} color="accent" />
            <StatCard label="Successful" value={stats.successful} color="green" />
            <StatCard label="Failed" value={stats.failed} color="red" />
            <StatCard label="Unique tools" value={stats.unique_tools} color="yellow" />
            <StatCard label="Avg duration" value={stats.avg_duration_ms ? `${Math.round(stats.avg_duration_ms)}ms` : "—"} color="orange" />
          </div>
        )}

        {/* Filter tabs */}
        <div className="flex gap-1 mb-4">
          {["all", "success", "error", "pending"].map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono capitalize transition-all ${
                filter === f ? "bg-forge-accent/10 text-forge-accent" : "text-forge-text-muted hover:text-white"
              }`}
            >
              {f}
            </button>
          ))}
        </div>

        {/* Operations table */}
        {loading ? (
          <div className="flex items-center justify-center h-40">
            <div className="w-6 h-6 border-2 border-forge-accent border-t-transparent rounded-full animate-spin" />
          </div>
        ) : (
          <div className="flex gap-4">
            {/* List */}
            <div className="flex-1 space-y-1.5">
              {filtered.length === 0 && (
                <div className="text-center py-12 text-forge-text-muted font-mono text-sm">
                  No operations found
                </div>
              )}
              {filtered.map((op) => (
                <button
                  key={op.id}
                  onClick={() => setSelected(op)}
                  className={`w-full text-left rounded-xl border p-3 transition-all hover:border-forge-accent/30 ${
                    selected?.id === op.id ? "border-forge-accent/40 bg-forge-accent/5" : "border-forge-border bg-forge-surface"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <StatusDot status={op.status} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-forge-accent">{op.tool_name || op.operation_type}</span>
                        {op.user_name && (
                          <span className="text-[10px] text-forge-text-muted font-mono">by {op.user_name}</span>
                        )}
                      </div>
                      {op.error_message && (
                        <div className="text-xs text-forge-red font-mono mt-0.5 truncate">{op.error_message}</div>
                      )}
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      {op.duration_ms && (
                        <span className="text-[10px] font-mono text-forge-text-muted">{op.duration_ms}ms</span>
                      )}
                      <span className="text-[10px] font-mono text-forge-text-muted">
                        {formatDistanceToNow(new Date(op.executed_at), { addSuffix: true })}
                      </span>
                    </div>
                  </div>
                </button>
              ))}
            </div>

            {/* Detail panel */}
            {selected && (
              <div className="w-80 flex-shrink-0 bg-forge-surface border border-forge-border rounded-xl p-4 self-start sticky top-0 animate-fadeIn">
                <div className="flex items-center justify-between mb-4">
                  <span className="font-display font-semibold text-white text-sm">Operation Detail</span>
                  <button onClick={() => setSelected(null)} className="text-forge-text-muted hover:text-white">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
                  </button>
                </div>
                <div className="space-y-3 text-xs font-mono">
                  <DetailRow label="Tool" value={selected.tool_name} accent />
                  <DetailRow label="Status" value={<StatusBadge status={selected.status} />} />
                  <DetailRow label="Type" value={selected.operation_type} />
                  <DetailRow label="User" value={selected.user_name || "system"} />
                  <DetailRow label="Duration" value={selected.duration_ms ? `${selected.duration_ms}ms` : "—"} />
                  <DetailRow label="Executed" value={format(new Date(selected.executed_at), "MMM d, yyyy HH:mm:ss")} />
                  {selected.error_message && (
                    <div>
                      <div className="text-forge-text-muted mb-1">Error</div>
                      <div className="text-forge-red bg-forge-red/10 border border-forge-red/20 rounded-lg p-2 leading-relaxed">{selected.error_message}</div>
                    </div>
                  )}
                  {selected.parameters && Object.keys(selected.parameters).length > 0 && (
                    <div>
                      <div className="text-forge-text-muted mb-1">Parameters</div>
                      <pre className="bg-forge-bg border border-forge-border rounded-lg p-2 text-forge-text overflow-auto max-h-32 text-[10px]">
                        {JSON.stringify(selected.parameters, null, 2)}
                      </pre>
                    </div>
                  )}
                  {selected.result && (
                    <div>
                      <div className="text-forge-text-muted mb-1">Result</div>
                      <pre className="bg-forge-bg border border-forge-border rounded-lg p-2 text-forge-green overflow-auto max-h-32 text-[10px]">
                        {JSON.stringify(selected.result, null, 2)}
                      </pre>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({ label, value, color }) {
  const colors = {
    accent: "text-forge-accent",
    green: "text-forge-green",
    red: "text-forge-red",
    yellow: "text-forge-yellow",
    orange: "text-forge-orange",
  };
  return (
    <div className="bg-forge-surface border border-forge-border rounded-xl p-3">
      <div className="text-[10px] font-mono text-forge-text-muted uppercase tracking-wider mb-1">{label}</div>
      <div className={`font-display font-bold text-xl ${colors[color]}`}>{value ?? "—"}</div>
    </div>
  );
}

function StatusDot({ status }) {
  const colors = { success: "bg-forge-green", error: "bg-forge-red", pending: "bg-forge-yellow" };
  return <div className={`w-2 h-2 rounded-full flex-shrink-0 ${colors[status] || "bg-forge-text-muted"}`} />;
}

function StatusBadge({ status }) {
  const styles = {
    success: "text-forge-green",
    error: "text-forge-red",
    pending: "text-forge-yellow",
  };
  return <span className={styles[status] || "text-forge-text-muted"}>{status}</span>;
}

function DetailRow({ label, value, accent }) {
  return (
    <div className="flex justify-between items-start gap-2">
      <span className="text-forge-text-muted flex-shrink-0">{label}</span>
      <span className={`text-right ${accent ? "text-forge-accent" : "text-white"}`}>{value}</span>
    </div>
  );
}
