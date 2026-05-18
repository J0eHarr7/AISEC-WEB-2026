import React, { useEffect, useState } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { api } from "./lib/api.js";
import Login from "./pages/Login.jsx";
import Dashboard from "./pages/Dashboard.jsx";

export default function App() {
  const [auth, setAuth] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (api.token) {
      api.me()
        .then((data) => setAuth(data.user))
        .catch(() => { api.setToken(null); setAuth(null); })
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, []);

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center bg-forge-bg">
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 border-2 border-forge-accent border-t-transparent rounded-full animate-spin" />
          <span className="font-mono text-forge-text-muted text-sm">initializing forgemind...</span>
        </div>
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/login" element={auth ? <Navigate to="/" /> : <Login onAuth={setAuth} />} />
      <Route path="/*" element={auth ? <Dashboard user={auth} onLogout={() => { api.setToken(null); setAuth(null); }} /> : <Navigate to="/login" />} />
    </Routes>
  );
}
