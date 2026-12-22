"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";

function VerifyInner() {
  const params = useSearchParams();
  const token = params.get("token") || "";
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!token) {
      setStatus("error");
      setMessage("Missing verification token.");
      return;
    }
    fetch("/api/auth/verify-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then(async (r) => {
        const d = await r.json();
        if (r.ok) {
          setStatus("ok");
          setMessage("Your email is verified! You now show a verified badge on Global Leaderboards.");
        } else {
          setStatus("error");
          setMessage(d.error || "Invalid or expired link.");
        }
      })
      .catch(() => {
        setStatus("error");
        setMessage("Network error.");
      });
  }, [token]);

  return (
    <div className="glass-panel mx-auto my-20 flex w-full max-w-md flex-col items-center rounded-3xl p-8 text-center">
      {status === "loading" ? (
        <Loader2 className="h-8 w-8 animate-spin text-cyan-400" />
      ) : status === "ok" ? (
        <CheckCircle2 className="h-10 w-10 text-emerald-400" />
      ) : (
        <XCircle className="h-10 w-10 text-rose-400" />
      )}
      <h1 className="font-display mt-3 text-xl font-bold">
        {status === "loading"
          ? "Verifying Email…"
          : status === "ok"
            ? "Email Verified!"
            : "Verification Failed"}
      </h1>
      <p className="mt-2 text-sm text-[var(--text-muted)]">{message}</p>
      <Link
        href="/account"
        className="mt-6 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950"
      >
        Go to Account
      </Link>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div className="py-20 text-center text-sm">Loading…</div>}>
      <VerifyInner />
    </Suspense>
  );
}
