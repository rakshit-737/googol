"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, KeyRound } from "lucide-react";

function ResetInner() {
  const params = useSearchParams();
  const token = params.get("token") || "";
  const [password, setPassword] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, password }),
    });
    const d = await res.json();
    if (res.ok) {
      setDone(true);
    } else {
      setError(d.error || "Could not reset password.");
    }
    setBusy(false);
  }

  return (
    <div className="glass-panel mx-auto my-20 w-full max-w-md rounded-3xl p-7">
      {done ? (
        <div className="flex flex-col items-center text-center">
          <CheckCircle2 className="h-10 w-10 text-emerald-400" />
          <h1 className="font-display mt-3 text-xl font-bold">Password Updated</h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            All previous sessions have been revoked for security. Sign in with
            your new password.
          </p>
          <Link
            href="/auth"
            className="mt-5 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950"
          >
            Sign In
          </Link>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <div className="flex items-center gap-2 text-cyan-400">
            <KeyRound className="h-5 w-5" />
            <h1 className="font-display text-xl font-bold text-[var(--text)]">
              Choose a New Password
            </h1>
          </div>
          <input
            type="password"
            required
            minLength={10}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="New password (min 10 chars)"
            className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-input)] px-3.5 py-2.5 text-sm outline-none focus:border-cyan-400"
          />
          {error && <p className="text-xs text-rose-300">{error}</p>}
          <button
            type="submit"
            disabled={busy || !token}
            className="h-11 rounded-xl bg-amber-500 text-sm font-bold text-slate-950 disabled:opacity-50"
          >
            {busy ? "Updating..." : "Reset Password"}
          </button>
        </form>
      )}
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="py-20 text-center text-sm">Loading…</div>}>
      <ResetInner />
    </Suspense>
  );
}
