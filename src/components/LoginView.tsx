import React, { useState } from "react";
import { FIXED_USERS } from "../initialData";
import { AppUser } from "../types";
import { Sun, ShieldAlert, KeyRound, User } from "lucide-react";

interface LoginViewProps {
  onLoginSuccess: (user: AppUser) => void;
}

export default function LoginView({ onLoginSuccess }: LoginViewProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      setError("Please enter both username and password.");
      return;
    }

    const foundUser = FIXED_USERS.find(
      u => u.username.toLowerCase() === username.trim().toLowerCase() && u.pass === password.trim()
    );

    if (foundUser) {
      setError("");
      onLoginSuccess(foundUser);
    } else {
      setError("Incorrect username or password PIN. Please check your credentials.");
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-slate-850 to-slate-900 p-4">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -left-40 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-sky-500/10 rounded-full blur-3xl" />
      </div>

      <div className="w-full max-w-md bg-slate-900/80 border border-slate-800 rounded-2xl shadow-2xl p-8 backdrop-blur-xl relative z-10">
        <div className="text-center mb-8">
          <div className="inline-flex p-3 bg-amber-500/10 text-amber-400 rounded-xl mb-3 border border-amber-500/20">
            <Sun className="h-8 w-8 animate-pulse" />
          </div>
          <h1 className="text-2xl font-display font-bold text-white tracking-tight">
            Solar Software Bhandari
          </h1>
          <p className="text-sm text-slate-400 mt-1 font-sans">
            Enterprise Management System
          </p>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs rounded-xl flex items-start gap-3">
            <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-5">
          <div>
            <label className="block text-xs font-medium text-slate-300 uppercase tracking-wider mb-2">
              Staff Member Username
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                <User className="h-4 w-4" />
              </div>
              <input
                type="text"
                placeholder="Enter Username (e.g. SUMIT)"
                value={username}
                onChange={e => setUsername(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 text-slate-250 text-sm rounded-xl pl-10 pr-4 py-3 focus:border-amber-500 focus:ring-1 focus:ring-amber-500 outline-none transition"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 uppercase tracking-wider mb-2">
              Enter Access PIN / Pass
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                <KeyRound className="h-4 w-4" />
              </div>
              <input
                type="password"
                placeholder="••••"
                maxLength={10}
                value={password}
                onChange={e => setPassword(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 text-slate-100 text-sm rounded-xl pl-10 pr-4 py-3 tracking-widest focus:border-amber-500 focus:ring-1 focus:ring-amber-500 outline-none transition"
                required
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full bg-amber-500 hover:bg-amber-600 active:bg-amber-700 text-slate-950 text-sm font-semibold rounded-xl py-3.5 mt-2 transition shadow-lg shadow-amber-500/10 cursor-pointer"
          >
            Access Dashboard
          </button>
        </form>

        <div className="mt-8 pt-6 border-t border-slate-800/60 text-center">
          <p className="text-[11px] text-slate-500 font-mono">
            SECURE LOGIN • FIRESTORE PERSISTENT DB
          </p>
        </div>
      </div>
    </div>
  );
}
