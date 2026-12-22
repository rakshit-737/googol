"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import {
  BookOpen,
  Compass,
  Flag,
  LogIn,
  Moon,
  Music,
  Sparkles,
  Sun,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import { soundEngine } from "@/lib/audio";
import { ProbeAvatar } from "@/components/ProbeAvatar";
import { useTheme } from "./ThemeProvider";

const NAV_ITEMS = [
  { href: "/multiplayer", label: "Rooms", icon: Users },
  { href: "/leaderboard", label: "Ranks", icon: Trophy },
  { href: "/packs", label: "Packs", icon: Compass },
  { href: "/disputes", label: "Disputes", icon: Flag },
  { href: "/how-it-works", label: "Math", icon: BookOpen },
];

export function TopNav() {
  const pathname = usePathname();
  const { theme, toggle } = useTheme();
  const [sfxOn, setSfxOn] = useState(false);
  const [musicOn, setMusicOn] = useState(false);
  const [audioMenuOpen, setAudioMenuOpen] = useState(false);
  const [user, setUser] = useState<{
    displayName: string;
    avatarProbeId: string;
  } | null>(null);

  useEffect(() => {
    const st = soundEngine.getState();
    setSfxOn(st.sfxEnabled);
    setMusicOn(st.musicEnabled);

    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setUser(d.user ?? null))
      .catch(() => {});
  }, [pathname]);

  // Adapt ambient vs play music automatically by route
  useEffect(() => {
    if (pathname.startsWith("/play/") || pathname.startsWith("/rooms/")) {
      soundEngine.setMusicMode("play");
    } else {
      soundEngine.setMusicMode("ambient");
    }
  }, [pathname]);

  function toggleSfx() {
    const next = !sfxOn;
    setSfxOn(next);
    soundEngine.setSfxEnabled(next);
  }

  function toggleMusic() {
    const next = !musicOn;
    setMusicOn(next);
    soundEngine.setMusicEnabled(next);
  }

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg)]/80 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-2 px-4 sm:px-6">
        <Link
          href="/"
          onClick={() => soundEngine.playClick()}
          className="group flex items-center gap-2 text-[var(--text)]"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-400 transition group-hover:scale-105 group-hover:rotate-6">
            <Sparkles className="h-4 w-4" />
          </span>
          <div className="leading-none">
            <span className="font-display text-lg font-bold tracking-tight">
              GOOGOL
            </span>
            <span className="ml-1.5 hidden rounded bg-cyan-500/15 px-1.5 py-0.5 font-mono-num text-[10px] font-semibold text-cyan-400 sm:inline">
              10¹⁰⁰
            </span>
          </div>
        </Link>

        <nav className="flex items-center gap-0.5 sm:gap-1">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active =
              pathname === href ||
              (href === "/multiplayer" && pathname.startsWith("/rooms/"));
            return (
              <Link
                key={href}
                href={href}
                onClick={() => soundEngine.playClick()}
                className={`relative flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition sm:px-2.5 sm:text-sm ${
                  active
                    ? "text-amber-300"
                    : "text-[var(--text-muted)] hover:text-[var(--text)]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="nav-active-pill"
                    className="absolute inset-0 rounded-lg bg-amber-500/15"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                  />
                )}
                <Icon className="relative z-10 h-3.5 w-3.5" />
                <span className="relative z-10 hidden md:inline">{label}</span>
              </Link>
            );
          })}

          {/* Audio / Music Popover */}
          <div className="relative ml-1">
            <button
              type="button"
              onClick={() => setAudioMenuOpen((o) => !o)}
              aria-label="Audio & music settings"
              className={`flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                sfxOn || musicOn
                  ? "border-cyan-400/50 bg-cyan-500/15 text-cyan-300"
                  : "border-[var(--border)] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text)]"
              }`}
            >
              {sfxOn || musicOn ? (
                <Volume2 className="h-4 w-4" />
              ) : (
                <VolumeX className="h-4 w-4" />
              )}
            </button>

            {audioMenuOpen && (
              <div className="glass-panel absolute right-0 top-10 z-50 flex w-52 flex-col gap-2 rounded-2xl p-3 text-xs">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-soft)]">
                  Cosmic Audio (Web Audio)
                </div>
                <button
                  type="button"
                  onClick={toggleSfx}
                  className={`flex items-center justify-between rounded-xl border px-3 py-2 font-medium transition ${
                    sfxOn
                      ? "border-amber-400/50 bg-amber-500/15 text-amber-300"
                      : "border-[var(--border)] text-[var(--text-muted)]"
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Volume2 className="h-3.5 w-3.5" />
                    Sound FX
                  </span>
                  <span className="font-mono-num font-bold">
                    {sfxOn ? "ON" : "OFF"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={toggleMusic}
                  className={`flex items-center justify-between rounded-xl border px-3 py-2 font-medium transition ${
                    musicOn
                      ? "border-cyan-400/50 bg-cyan-500/15 text-cyan-300"
                      : "border-[var(--border)] text-[var(--text-muted)]"
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Music className="h-3.5 w-3.5" />
                    Space Music
                  </span>
                  <span className="font-mono-num font-bold">
                    {musicOn ? "ON" : "OFF"}
                  </span>
                </button>
                <p className="text-[10px] text-[var(--text-soft)]">
                  Adaptive synth soundtrack shifts pace during countdowns.
                </p>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              toggle();
            }}
            aria-label="Toggle color theme"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-muted)] transition hover:border-[var(--border-strong)] hover:text-[var(--text)]"
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>

          {user ? (
            <Link
              href="/account"
              className="ml-1 inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] py-1 pl-1 pr-2.5 text-xs font-semibold text-[var(--text)] transition hover:border-amber-400/50"
            >
              <ProbeAvatar probeId={user.avatarProbeId} size="xs" />
              <span className="hidden max-w-[90px] truncate sm:inline">
                {user.displayName}
              </span>
            </Link>
          ) : (
            <Link
              href="/auth"
              className="ml-1 inline-flex h-8 items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/10 px-2.5 text-xs font-semibold text-amber-300 transition hover:bg-amber-500/20"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign In</span>
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
