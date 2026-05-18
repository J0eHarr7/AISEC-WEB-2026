import React, { useState } from "react";
import { api } from "../lib/api.js";

export default function Login({ onAuth }) {
  const [email, setEmail] = useState("admin@cloudforge.ai");
  const [password, setPassword] = useState("Admin@1234");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await api.login(email, password);
      onAuth(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="h-full flex items-center justify-center bg-forge-bg forge-grid relative overflow-hidden">
      {/* Ambient glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-forge-accent opacity-5 rounded-full blur-3xl pointer-events-none" />

      <div className="relative w-full max-w-sm mx-4 animate-slideUp">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 mb-3">
            <div className="w-8 h-8 bg-forge-accent rounded-lg flex items-center justify-center glow-accent">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#080c10" strokeWidth="2.5">
                <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>
              </svg>
            </div>
            <span className="font-display font-bold text-xl text-white">ForgeMind</span>
          </div>
          <p className="text-forge-text-muted text-sm font-mono">CloudForge AI Infrastructure Copilot</p>
        </div>

        {/* Card */}
        <div className="bg-forge-surface border border-forge-border rounded-xl p-6">
          <h1 className="font-display font-semibold text-white text-lg mb-1">Sign in</h1>
          <p className="text-forge-text-muted text-sm mb-5">Access your infrastructure workspace</p>

          {error && (
            <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-sm rounded-lg px-3 py-2 mb-4 font-mono">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-mono text-forge-text-muted mb-1.5 uppercase tracking-wider">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-forge-bg border border-forge-border rounded-lg px-3 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-forge-accent transition-colors"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-mono text-forge-text-muted mb-1.5 uppercase tracking-wider">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-forge-bg border border-forge-border rounded-lg px-3 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-forge-accent transition-colors"
                required
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-forge-accent text-forge-bg font-display font-semibold rounded-lg py-2.5 text-sm hover:bg-cyan-300 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? "Authenticating..." : "Sign in"}
            </button>
          </form>

          <div className="mt-4 pt-4 border-t border-forge-border">
            <p className="text-xs text-forge-text-muted font-mono text-center">
              Default: admin@cloudforge.ai / Admin@1234
            </p>
          </div>
        </div>

        <p className="text-center text-xs text-forge-text-muted mt-6 font-mono">
          CloudForge AI © {new Date().getFullYear()} — ForgeMind v1.0
        </p>
      </div>
    </div>
  );
}
