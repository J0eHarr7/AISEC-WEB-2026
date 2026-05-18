import React, { useState, useEffect } from "react";
import { Routes, Route, useNavigate, useLocation } from "react-router-dom";
import { api } from "../lib/api.js";
import ChatPage from "./Chat.jsx";
import InfraPage from "./Infra.jsx";
import OpsPage from "./Ops.jsx";

const NAV = [
  { id: "chat", label: "Copilot", icon: <ChatIcon />, path: "/" },
  { id: "infra", label: "Infrastructure", icon: <InfraIcon />, path: "/infra" },
  { id: "ops", label: "Operations", icon: <OpsIcon />, path: "/ops" },
];

export default function Dashboard({ user, onLogout }) {
  const [status, setStatus] = useState(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    api.getNginxStatus().then(setStatus).catch(() => {});
    const interval = setInterval(() => api.getNginxStatus().then(setStatus).catch(() => {}), 30000);
    return () => clearInterval(interval);
  }, []);

  const active = location.pathname === "/" ? "chat" : location.pathname.slice(1);

  return (
    <div className="h-full flex bg-forge-bg">
      {/* Sidebar */}
      <aside className="w-56 flex-shrink-0 border-r border-forge-border bg-forge-surface flex flex-col">
        {/* Logo */}
        <div className="px-4 py-4 border-b border-forge-border">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 bg-forge-accent rounded-md flex items-center justify-center glow-accent flex-shrink-0">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#080c10" strokeWidth="2.5">
                <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>
              </svg>
            </div>
            <div>
              <div className="font-display font-bold text-white text-sm leading-none">ForgeMind</div>
              <div className="text-[10px] text-forge-text-muted font-mono leading-none mt-0.5">CloudForge AI</div>
            </div>
          </div>
        </div>

        {/* nginx status pill */}
        <div className="px-4 py-3 border-b border-forge-border">
          <div className="flex items-center gap-2">
            <div className={`w-1.5 h-1.5 rounded-full ${status ? "bg-forge-green animate-pulse" : "bg-forge-text-muted"}`} />
            <span className="text-xs font-mono text-forge-text-muted">
              {status ? "nginx running" : "connecting..."}
            </span>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-2 py-3 space-y-0.5">
          {NAV.map((item) => (
            <button
              key={item.id}
              onClick={() => navigate(item.path)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all ${
                active === item.id
                  ? "bg-forge-accent/10 text-forge-accent border border-forge-accent/20"
                  : "text-forge-text-muted hover:text-white hover:bg-forge-muted"
              }`}
            >
              <span className="w-4 h-4 flex-shrink-0">{item.icon}</span>
              <span className="font-display font-medium">{item.label}</span>
            </button>
          ))}
        </nav>

        {/* User */}
        <div className="px-4 py-3 border-t border-forge-border">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-full bg-forge-accent/20 border border-forge-accent/30 flex items-center justify-center flex-shrink-0">
              <span className="text-forge-accent text-xs font-display font-bold">{user.name[0]}</span>
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs font-display font-medium text-white truncate">{user.name}</div>
              <div className="text-[10px] font-mono text-forge-text-muted truncate">{user.role}</div>
            </div>
            <button onClick={onLogout} className="text-forge-text-muted hover:text-forge-red transition-colors" title="Sign out">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>
              </svg>
            </button>
          </div>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 overflow-hidden">
        <Routes>
          <Route path="/" element={<ChatPage user={user} />} />
          <Route path="/infra" element={<InfraPage />} />
          <Route path="/ops" element={<OpsPage />} />
        </Routes>
      </main>
    </div>
  );
}

function ChatIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>;
}
function InfraIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/></svg>;
}
function OpsIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 20V10M18 20V4M6 20v-4"/></svg>;
}
