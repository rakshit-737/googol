"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  LogOut,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { ProbeAvatar } from "@/components/ProbeAvatar";
import { PROBES } from "@/lib/engine/constants";

interface MeResponse {
  user: {
    id: string;
    email: string;
    displayName: string;
    avatarProbeId: string;
    countryCode: string | null;
    emailVerified: boolean;
  } | null;
  sessions?: Array<{
    id: string;
    userAgent: string | null;
    lastSeenAt: number;
    isCurrent: boolean;
  }>;
  unlockedProbes?: string[];
}

export default function AccountPage() {
  const router = useRouter();
  const [data, setData] = useState<MeResponse | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [avatarProbeId, setAvatarProbeId] = useState("sputnik-seed");
  const [countryCode, setCountryCode] = useState("");
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [pwMsg, setPwMsg] = useState<string | null>(null);

  const [deletePassword, setDeletePassword] = useState("");
  const [delError, setDelError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: MeResponse) => {
        if (!d.user) {
          router.replace("/auth");
          return;
        }
        setData(d);
        setDisplayName(d.user.displayName);
        setAvatarProbeId(d.user.avatarProbeId);
        setCountryCode(d.user.countryCode || "");
      });
  }, [router]);

  if (!data?.user) {
    return (
      <div className="py-20 text-center text-sm text-[var(--text-muted)]">
        Loading account…
      </div>
    );
  }

  const unlockedSet = new Set(data.unlockedProbes ?? ["sputnik-seed"]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaveMsg(null);
    const res = await fetch("/api/auth/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        displayName,
        avatarProbeId,
        countryCode: countryCode.trim() ? countryCode.trim().toUpperCase() : null,
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setData((prev) => (prev ? { ...prev, user: json.user } : prev));
      setSaveMsg("Profile saved!");
      router.refresh();
    } else {
      setSaveMsg(json.error || "Failed to update.");
    }
  }

  async function changePw(e: React.FormEvent) {
    e.preventDefault();
    setPwMsg(null);
    const res = await fetch("/api/auth/change-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const json = await res.json();
    if (res.ok) {
      setPwMsg("Password updated & other devices signed out.");
      setCurrentPassword("");
      setNewPassword("");
    } else {
      setPwMsg(json.error || "Could not change password.");
    }
  }

  async function logout(all = false) {
    await fetch(all ? "/api/auth/logout-all" : "/api/auth/logout", {
      method: "POST",
    });
    router.push("/");
    router.refresh();
  }

  async function deleteAccount(e: React.FormEvent) {
    e.preventDefault();
    setDelError(null);
    const res = await fetch("/api/auth/account", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: deletePassword }),
    });
    const json = await res.json();
    if (res.ok) {
      router.push("/");
      router.refresh();
    } else {
      setDelError(json.error || "Could not delete account.");
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <ProbeAvatar probeId={data.user.avatarProbeId} size="lg" />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-2xl font-bold">
                {data.user.displayName}
              </h1>
              {data.user.emailVerified ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                  <ShieldCheck className="h-3 w-3" /> Verified
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-bold text-amber-300">
                  <ShieldAlert className="h-3 w-3" /> Unverified
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--text-muted)]">{data.user.email}</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Link
            href="/stats"
            className="rounded-xl border border-[var(--border-strong)] px-3.5 py-2 text-xs font-semibold hover:text-cyan-300"
          >
            View Stats &amp; Probes
          </Link>
          <button
            type="button"
            onClick={() => logout(false)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] px-3.5 py-2 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text)]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {/* Profile Editor */}
      <form onSubmit={saveProfile} className="glass-panel rounded-2xl p-6">
        <h2 className="font-display text-lg font-bold">Profile &amp; Probe Badge</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs font-medium">
            <span>Display Name</span>
            <input
              type="text"
              required
              minLength={2}
              maxLength={32}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-input)] px-3.5 py-2.5 text-sm outline-none focus:border-amber-400"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium">
            <span>Country Code (Optional, e.g. IN, JP, DE)</span>
            <input
              type="text"
              maxLength={2}
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value.toUpperCase())}
              placeholder="IN"
              className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-input)] px-3.5 py-2.5 text-sm uppercase outline-none focus:border-amber-400"
            />
          </label>
        </div>

        <div className="mt-4">
          <div className="mb-2 text-xs font-medium">Avatar Probe</div>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {PROBES.map((p) => {
              const unlocked = unlockedSet.has(p.id);
              const active = avatarProbeId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => setAvatarProbeId(p.id)}
                  className={`flex flex-col items-center gap-1 rounded-xl border p-2.5 text-[10px] font-semibold transition ${
                    active
                      ? "border-amber-400 bg-amber-500/15 text-amber-300"
                      : unlocked
                        ? "border-[var(--border)] hover:border-[var(--border-strong)]"
                        : "cursor-not-allowed border-[var(--border)] opacity-35"
                  }`}
                >
                  <ProbeAvatar probeId={p.id} size="sm" />
                  <span className="truncate">{p.name.split(" ")[0]}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between">
          <span className="text-xs text-emerald-300">
            {saveMsg && (
              <span className="inline-flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5" /> {saveMsg}
              </span>
            )}
          </span>
          <button
            type="submit"
            className="rounded-xl bg-amber-500 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
          >
            Save Profile
          </button>
        </div>
      </form>

      {/* Password & Active Sessions */}
      <div className="grid gap-4 md:grid-cols-2">
        <form onSubmit={changePw} className="glass-panel flex flex-col gap-3 rounded-2xl p-5">
          <h2 className="font-display text-base font-bold">Change Password</h2>
          <input
            type="password"
            required
            placeholder="Current password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 text-sm outline-none focus:border-cyan-400"
          />
          <input
            type="password"
            required
            minLength={10}
            placeholder="New password (min 10 chars)"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 text-sm outline-none focus:border-cyan-400"
          />
          {pwMsg && <p className="text-xs text-cyan-300">{pwMsg}</p>}
          <button
            type="submit"
            className="rounded-xl bg-cyan-500/20 px-4 py-2 text-xs font-bold text-cyan-300 hover:bg-cyan-500/30"
          >
            Update Password
          </button>
        </form>

        <div className="glass-panel flex flex-col justify-between gap-3 rounded-2xl p-5">
          <div>
            <h2 className="font-display text-base font-bold">Active Sessions</h2>
            <ul className="mt-2 space-y-1.5 text-xs text-[var(--text-muted)]">
              {(data.sessions ?? []).slice(0, 4).map((s) => (
                <li
                  key={s.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-input)] px-3 py-2"
                >
                  <span className="truncate">
                    {s.userAgent ? s.userAgent.slice(0, 38) : "Browser session"}
                  </span>
                  {s.isCurrent && (
                    <span className="shrink-0 text-[10px] font-bold text-emerald-400">
                      Current
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
          <button
            type="button"
            onClick={() => logout(true)}
            className="rounded-xl border border-[var(--border-strong)] px-4 py-2 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text)]"
          >
            Sign Out All Devices
          </button>
        </div>
      </div>

      {/* Danger Zone */}
      <form
        onSubmit={deleteAccount}
        className="glass-panel flex flex-col gap-3 rounded-2xl border-rose-500/30 p-5 sm:flex-row sm:items-center sm:justify-between"
      >
        <div>
          <h2 className="font-display text-sm font-bold text-rose-300">
            Delete Account
          </h2>
          <p className="text-xs text-[var(--text-soft)]">
            Permanently removes your login and active sessions.
          </p>
          {delError && <p className="mt-1 text-xs text-rose-300">{delError}</p>}
        </div>
        <div className="flex gap-2">
          <input
            type="password"
            required
            placeholder="Confirm password"
            value={deletePassword}
            onChange={(e) => setDeletePassword(e.target.value)}
            className="rounded-xl border border-rose-500/30 bg-[var(--bg-input)] px-3 py-2 text-xs outline-none"
          />
          <button
            type="submit"
            className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-rose-500/20 px-3.5 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/30"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </button>
        </div>
      </form>
    </div>
  );
}
