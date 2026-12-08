import React, { useEffect, useState } from "react";
import { signInWithPopup } from "firebase/auth";
import { X, Loader2, ShieldCheck, Car, Lock } from "lucide-react";
import { auth, googleProvider } from "../firebase";
import { BrandLogo } from "./BrandLogo";

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAdminSessionLogin: (token: string, email: string) => void;
}

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen,
  onClose,
  onAdminSessionLogin,
}) => {
  const [mode, setMode] = useState<"google" | "admin">("google");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [adminConfigured, setAdminConfigured] = useState<boolean>(true);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  useEffect(() => {
    if (!isOpen || mode !== "admin") return;
    let active = true;
    setCheckingStatus(true);
    fetch("/api/admin/auth/status")
      .then((res) => res.json())
      .then((data: { configured?: boolean }) => {
        if (active) {
          setAdminConfigured(Boolean(data.configured));
        }
      })
      .catch(() => {
        if (active) setAdminConfigured(true);
      })
      .finally(() => {
        if (active) setCheckingStatus(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, mode]);

  if (!isOpen) return null;

  const handleGoogleLogin = async () => {
    setLoading(true);
    setError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to sign in with Google.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!adminConfigured && adminPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const endpoint = adminConfigured
        ? "/api/admin/auth/login"
        : "/api/admin/auth/claim";

      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: adminEmail.trim(),
          password: adminPassword,
        }),
      });

      const data = (await response.json()) as {
        token?: string;
        email?: string;
        error?: string;
      };

      if (!response.ok || !data.token || !data.email) {
        throw new Error(data.error || "Admin sign in failed.");
      }

      onAdminSessionLogin(data.token, data.email);
      setAdminPassword("");
      setConfirmPassword("");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to authenticate admin.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#020d20]/80 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-modal-title"
    >
      <div className="relative w-full max-w-md rounded-2xl groar-card-surface border border-slate-300 dark:border-[#2c394a] shadow-2xl overflow-hidden">
        <div
          className="h-1 w-full"
          style={{
            background: "linear-gradient(90deg, #25afd2 0%, #6de18b 50%, #e2b000 100%)",
          }}
        />
        <div className="pointer-events-none absolute -top-20 -right-20 w-48 h-48 rounded-full bg-[#25afd2]/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 -left-20 w-48 h-48 rounded-full bg-[#6de18b]/10 blur-3xl" />

        <div className="relative p-6 sm:p-8">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in modal"
            className="absolute top-4 right-4 p-2 rounded-lg text-slate-500 dark:text-[#9cb4cb] hover:bg-slate-200 dark:hover:bg-[#132741] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex flex-col items-center text-center mb-5">
            <BrandLogo className="w-12 h-12 mb-3" />
            <h2
              id="login-modal-title"
              className="font-display text-xl font-bold text-slate-900 dark:text-[#e9f3fb]"
            >
              Maranatha Academy Driving Theory
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-[#9cb4cb]">
              Sign in to access Botswana learner's licence practice tests and results.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-200/80 dark:bg-[#091628] border border-slate-300 dark:border-[#2c394a] mb-5">
            <button
              type="button"
              onClick={() => {
                setMode("google");
                setError(null);
              }}
              className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                mode === "google"
                  ? "bg-[#132741] text-[#e9f3fb]"
                  : "text-slate-600 dark:text-[#9cb4cb]"
              }`}
            >
              Google Sign-In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("admin");
                setError(null);
              }}
              className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                mode === "admin"
                  ? "bg-[#132741] text-[#e9f3fb]"
                  : "text-slate-600 dark:text-[#9cb4cb]"
              }`}
            >
              Admin Credentials
            </button>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-300">
              {error}
            </div>
          )}

          {mode === "google" ? (
            <button
              type="button"
              disabled={loading}
              onClick={handleGoogleLogin}
              className="w-full flex items-center justify-center gap-3 px-4 py-3 rounded-xl font-semibold text-sm bg-[#25afd2] hover:bg-[#3cc0e1] text-[#020d20] transition-colors disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Signing in...
                </>
              ) : (
                <>
                  <Car className="w-4 h-4" />
                  Continue with Google
                </>
              )}
            </button>
          ) : checkingStatus ? (
            <div className="py-6 flex items-center justify-center gap-2 text-xs text-[#9cb4cb]">
              <Loader2 className="w-4 h-4 animate-spin" />
              Checking admin configuration...
            </div>
          ) : (
            <form onSubmit={handleAdminSubmit} className="space-y-3">
              {!adminConfigured && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-[#e2b000]">
                  First-run admin setup: choose your admin email or username and password to secure the admin portal.
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-[#9cb4cb] mb-1">
                  Admin Email or Username
                </label>
                <input
                  type="text"
                  required
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  placeholder="Enter admin email or username"
                  className="w-full px-3 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-[#091628] border border-slate-300 dark:border-[#2c394a] text-slate-900 dark:text-[#e9f3fb]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-[#9cb4cb] mb-1">
                  Password
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full px-3 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-[#091628] border border-slate-300 dark:border-[#2c394a] text-slate-900 dark:text-[#e9f3fb]"
                />
              </div>

              {!adminConfigured && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-[#9cb4cb] mb-1">
                    Confirm Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm password"
                    className="w-full px-3 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-[#091628] border border-slate-300 dark:border-[#2c394a] text-slate-900 dark:text-[#e9f3fb]"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl font-semibold text-sm bg-[#e2b000] hover:bg-[#f0bf14] text-[#020d20] transition-colors disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Verifying...
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4" />
                    {adminConfigured ? "Sign In as Admin" : "Set & Claim Admin Account"}
                  </>
                )}
              </button>
            </form>
          )}

          <div className="mt-5 pt-4 border-t border-slate-200 dark:border-[#2c394a] flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-[#9cb4cb]">
            <ShieldCheck className="w-4 h-4 text-[#6de18b] shrink-0" />
            <span>Progress and exam records sync securely</span>
          </div>
        </div>
      </div>
    </div>
  );
};
