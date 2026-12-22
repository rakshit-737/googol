"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  ShieldCheck,
  Sparkles,
  UserPlus,
} from "lucide-react";
import { soundEngine } from "@/lib/audio";
import { useWarp } from "@/components/motion/CosmicCanvas";

function localStrength(pw: string) {
  if (!pw) return { score: 0, label: "", color: "bg-slate-600" };
  if (pw.length < 10)
    return { score: 1, label: "Min 10 chars", color: "bg-rose-500" };
  let score = 1;
  if (pw.length >= 12) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw) || /[^a-zA-Z0-9]/.test(pw)) score++;
  const meta = [
    ["Too short", "bg-rose-500"],
    ["Fair", "bg-amber-500"],
    ["Good", "bg-cyan-400"],
    ["Strong", "bg-emerald-400"],
    ["Cosmic", "bg-amber-300"],
  ][Math.min(4, score)];
  return { score, label: meta[0], color: meta[1] };
}

export default function AuthPage() {
  const router = useRouter();
  const { triggerWarp } = useWarp();
  const [tab, setTab] = useState<"login" | "register" | "forgot">("login");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [mergeGuest, setMergeGuest] = useState(true);
  const [guestPreview, setGuestPreview] = useState<{
    currentStreak: number;
    bestRunScore: number;
    totalRuns: number;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; devUrl?: string } | null>(
    null,
  );

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d.user) {
          router.replace("/account");
          return;
        }
        if (d.guestPreview) setGuestPreview(d.guestPreview);
      })
      .catch(() => {});
  }, [router]);

  const strength = localStrength(password);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      if (tab === "forgot") {
        const res = await fetch("/api/auth/forgot-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Could not send reset link.");
        } else {
          setNotice({
            text:
              data.message ||
              "If that email is registered, a reset link is on its way.",
            devUrl: data.devResetUrl,
          });
        }
        setSubmitting(false);
        return;
      }

      const endpoint =
        tab === "register" ? "/api/auth/register" : "/api/auth/login";
      const payload =
        tab === "register"
          ? { email, displayName, password, mergeGuest }
          : { email, password, mergeGuest };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        soundEngine.playReject();
        setError(data.error || "Authentication failed.");
        setSubmitting(false);
        return;
      }

      soundEngine.playJoin();
      triggerWarp(4.5, "#f59e0b");
      if (data.devVerifyUrl) {
        setNotice({
          text: "Account created! Verify your email via the link below (dev console mode).",
          devUrl: data.devVerifyUrl,
        });
        setSubmitting(false);
        setTimeout(() => router.push("/account"), 1200);
        return;
      }
      router.push("/account");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-5 py-6">
      <div className="text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-300">
          <ShieldCheck className="h-3.5 w-3.5" />
          Secured with scrypt &amp; hashed sessions
        </span>
        <h1 className="font-display mt-3 text-3xl font-bold">
          {tab === "register"
            ? "Create Pilot Account"
            : tab === "forgot"
              ? "Reset Password"
              : "Welcome Back"}
        </h1>
        <p className="mt-1.5 text-sm text-[var(--text-muted)]">
          Sync streaks, unlock probes across devices, and appear on Global
          Leaderboards. Guest play always stays free!
        </p>
      </div>

      {guestPreview && tab !== "forgot" && (
        <label className="glass-panel flex cursor-pointer items-start gap-3 rounded-2xl border-cyan-400/30 bg-cyan-500/5 p-3.5 text-xs">
          <input
            type="checkbox"
            checked={mergeGuest}
            onChange={(e) => setMergeGuest(e.target.checked)}
            className="mt-0.5 accent-amber-400"
          />
          <div>
            <div className="flex items-center gap-1 font-semibold text-cyan-300">
              <Sparkles className="h-3.5 w-3.5" />
              Import your guest progress automatically
            </div>
            <div className="mt-0.5 text-[var(--text-muted)]">
              {guestPreview.totalRuns} run(s) · {guestPreview.currentStreak}d
              streak · Best {guestPreview.bestRunScore}/700
            </div>
          </div>
        </label>
      )}

      <div className="glass-panel rounded-3xl p-6">
        {tab !== "forgot" && (
          <div className="relative mb-5 grid grid-cols-2 rounded-xl border border-[var(--border)] bg-[var(--bg-input)] p-1 text-xs font-semibold">
            {(["login", "register"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setTab(t);
                  setError(null);
                  setNotice(null);
                }}
                className={`relative z-10 flex items-center justify-center gap-1.5 rounded-lg py-2 transition ${
                  tab === t ? "text-slate-950" : "text-[var(--text-muted)]"
                }`}
              >
                {tab === t && (
                  <motion.span
                    layoutId="auth-tab-pill"
                    className="absolute inset-0 -z-10 rounded-lg bg-amber-500"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                  />
                )}
                {t === "login" ? (
                  <>
                    <LogIn className="h-3.5 w-3.5" /> Sign In
                  </>
                ) : (
                  <>
                    <UserPlus className="h-3.5 w-3.5" /> Sign Up
                  </>
                )}
              </button>
            ))}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
          {tab === "register" && (
            <label className="flex flex-col gap-1 text-xs font-medium">
              <span>Display Name</span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={32}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="CosmicExplorer"
                className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-input)] px-3.5 py-2.5 text-sm outline-none focus:border-amber-400"
              />
            </label>
          )}

          <label className="flex flex-col gap-1 text-xs font-medium">
            <span>Email</span>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="pilot@example.com"
              className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-input)] px-3.5 py-2.5 text-sm outline-none focus:border-amber-400"
            />
          </label>

          {tab !== "forgot" && (
            <label className="flex flex-col gap-1 text-xs font-medium">
              <span className="flex items-center justify-between">
                <span>Password</span>
                {tab === "login" && (
                  <button
                    type="button"
                    onClick={() => {
                      setTab("forgot");
                      setError(null);
                      setNotice(null);
                    }}
                    className="text-[11px] text-cyan-400 hover:underline"
                  >
                    Forgot password?
                  </button>
                )}
              </span>
              <div className="relative">
                <input
                  type={showPw ? "text" : "password"}
                  required
                  minLength={tab === "register" ? 10 : 1}
                  autoComplete={
                    tab === "register" ? "new-password" : "current-password"
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    tab === "register" ? "At least 10 characters" : "••••••••••"
                  }
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-input)] py-2.5 pl-3.5 pr-10 text-sm outline-none focus:border-amber-400"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((s) => !s)}
                  aria-label="Toggle password visibility"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-soft)] hover:text-[var(--text)]"
                >
                  {showPw ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              {tab === "register" && password && (
                <div className="mt-1 flex items-center gap-2">
                  <div className="flex flex-1 gap-1">
                    {[1, 2, 3, 4].map((n) => (
                      <span
                        key={n}
                        className={`h-1 flex-1 rounded-full ${
                          n <= strength.score ? strength.color : "bg-slate-700/50"
                        }`}
                      />
                    ))}
                  </div>
                  <span className="text-[10px] font-semibold text-[var(--text-muted)]">
                    {strength.label}
                  </span>
                </div>
              )}
            </label>
          )}

          {error && (
            <p className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-200">
              {error}
            </p>
          )}

          {notice && (
            <div className="flex flex-col gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
              <div className="flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{notice.text}</span>
              </div>
              {notice.devUrl && (
                <Link
                  href={notice.devUrl}
                  className="font-mono-num text-[11px] text-cyan-300 underline"
                >
                  Open dev link → {notice.devUrl}
                </Link>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="mt-1 inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-amber-500 text-sm font-bold text-slate-950 transition hover:bg-amber-400 disabled:opacity-60"
          >
            {tab === "forgot" ? (
              <>
                <KeyRound className="h-4 w-4" />
                {submitting ? "Sending..." : "Send Reset Link"}
              </>
            ) : tab === "register" ? (
              submitting ? "Creating..." : "Create Account"
            ) : submitting ? (
              "Signing in..."
            ) : (
              "Sign In"
            )}
          </button>

          {tab === "forgot" && (
            <button
              type="button"
              onClick={() => setTab("login")}
              className="text-center text-xs text-[var(--text-muted)] hover:text-[var(--text)]"
            >
              ← Back to Sign In
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
