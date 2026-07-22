import React, { useState, useEffect } from "react";
import { Settings, CheckCircle2, HardDrive, LogOut } from "lucide-react";
import { initAuth, googleSignIn, googleLogout, getAccessToken } from "../lib/google-workspace";
import { User } from "firebase/auth";

export default function SettingsView() {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [needsAuth, setNeedsAuth] = useState(true);

  useEffect(() => {
    const unsubscribe = initAuth(
      (authUser, authToken) => {
        setUser(authUser);
        setToken(authToken);
        setNeedsAuth(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
      }
    );
    return () => unsubscribe();
  }, []);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    try {
      const result = await googleSignIn();
      if (result) {
        setToken(result.accessToken);
        setUser(result.user);
        setNeedsAuth(false);
      }
    } catch (err) {
      console.error("Login failed:", err);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    try {
      await googleLogout();
      setNeedsAuth(true);
    } catch (err) {
      console.error("Logout failed:", err);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-in fade-in duration-300">
      <div className="bg-gradient-to-br from-white to-slate-50/50 rounded-2xl border border-indigo-100/50 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.05)] shadow-sm p-8">
        <div className="flex items-start gap-4 mb-8 border-b border-slate-100 pb-6">
          <div className="p-3 bg-amber-50 text-amber-600 rounded-xl">
            <Settings className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-xl font-display font-bold text-slate-900">System Settings</h2>
            <p className="text-sm text-slate-500 mt-1">
              Configure system integrations and workspace settings.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="space-y-4">
            <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
              <HardDrive className="h-5 w-5 text-sky-500" />
              Google Drive Integration
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Connect your Google Workspace account to securely store all customer documents, 
              site photos, and generated DCR certificates directly in Google Drive. 
              When connected, documents will not use Firebase storage and will only be referenced by URL.
            </p>
          </div>

          <div className="bg-slate-50/50 rounded-2xl border border-slate-200/60 p-6 flex flex-col items-center justify-center text-center">
            {needsAuth ? (
              <div className="space-y-4 w-full">
                <div className="h-16 w-16 bg-white rounded-full shadow-sm flex items-center justify-center mx-auto border border-slate-200">
                  <svg className="w-8 h-8" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
                    <path fill="#FFC107" d="M17 7.029L3.483 30.647l6.818 11.758L23.818 18.787z" />
                    <path fill="#1976D2" d="M30.647 30.647L17.03 7.029h13.618l13.618 23.618z" />
                    <path fill="#4CAF50" d="M44.266 30.647L30.647 7.029l-6.829 11.758L37.436 42.405z" />
                  </svg>
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-800">Not Connected</h4>
                  <p className="text-xs text-slate-500 mt-1">Authenticate to enable Drive storage</p>
                </div>
                <button
                  onClick={handleLogin}
                  disabled={isLoggingIn}
                  className="w-full flex items-center justify-center gap-3 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 px-4 py-2.5 rounded-xl text-sm font-semibold transition shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {isLoggingIn ? (
                    <span className="h-4 w-4 border-2 border-slate-400 border-t-transparent rounded-full animate-spin"></span>
                  ) : (
                    <svg className="w-5 h-5" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
                      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                      <path fill="none" d="M0 0h48v48H0z" />
                    </svg>
                  )}
                  Sign in with Google
                </button>
              </div>
            ) : (
              <div className="space-y-4 w-full">
                <div className="h-16 w-16 bg-emerald-50 text-emerald-600 rounded-full shadow-sm flex items-center justify-center mx-auto border border-emerald-100">
                  <CheckCircle2 className="h-8 w-8" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-800 flex items-center justify-center gap-1.5">
                    Connected to Drive
                  </h4>
                  <p className="text-xs text-slate-500 mt-1 truncate px-4" title={user?.email || ""}>
                    {user?.email || "Authenticated account"}
                  </p>
                </div>
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center justify-center gap-2 bg-white border border-slate-200 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 text-slate-600 px-4 py-2.5 rounded-xl text-sm font-semibold transition cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                  Disconnect Account
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
