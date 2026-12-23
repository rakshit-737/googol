"use client";

import React, { useEffect, useRef, useState } from "react";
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
  Sun,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import { GoogolMark } from "@/components/motion/GoogolMark";
import { soundEngine } from "@/lib/audio";
import {
  getFxSettings,
  subscribeFxSettings,
  updateFxSettings,
  type FxSettings,
  type LaunchSpeed,
} from "@/lib/fx-settings";
import { useWarp } from "@/components/motion/CosmicCanvas";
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
  const { triggerWarp, triggerSonicBoom, triggerConfetti, triggerShake, boostFlight } = useWarp();
  const [sfxOn, setSfxOn] = useState(false);
  const [musicOn, setMusicOn] = useState(false);
  const [fx, setFx] = useState<FxSettings>({
    launchSpeed: "cinematic",
    keyClicks: true,
    masterVolume: 0.9,
    sfxVolume: 0.8,
    musicVolume: 0.65,
  });
  const [audioMenuOpen, setAudioMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const [user, setUser] = useState<{
    displayName: string;
    avatarProbeId: string;
  } | null>(null);

  useEffect(() => {
    const st = soundEngine.getState();
    setSfxOn(st.sfxEnabled);
    setMusicOn(st.musicEnabled);
    setFx(getFxSettings());
    const unsub = subscribeFxSettings(setFx);

    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setUser(d.user ?? null))
      .catch(() => {});
    return unsub;
  }, [pathname]);

  useEffect(() => {
    if (!audioMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setAudioMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAudioMenuOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [audioMenuOpen]);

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
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-1.5 px-3 sm:gap-2 sm:px-6">
        <Link
          href="/"
          onClick={() => soundEngine.playClick()}
          className="group flex shrink-0 items-center gap-2 text-[var(--text)]"
        >
          <GoogolMark
            size={30}
            className="transition-transform duration-300 group-hover:rotate-12 group-hover:scale-105"
          />
          <div className="leading-none">
            <span className="font-display text-base font-bold tracking-tight sm:text-lg">
              GOOGOL
            </span>
            <span className="ml-1.5 hidden rounded-md border border-[var(--border)] bg-[var(--accent-cyan-soft)] px-1.5 py-0.5 font-mono-num text-[10px] font-semibold text-[var(--accent-cyan)] sm:inline">
              10¹⁰⁰
            </span>
          </div>
        </Link>

        <nav className="flex items-center gap-0.5 sm:gap-1">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active =
              pathname === href ||
              (href === "/multiplayer" && pathname.startsWith("/rooms/"));
            const hideOnTiny = href === "/disputes" || href === "/how-it-works";
            return (
              <Link
                key={href}
                href={href}
                aria-label={label}
                onClick={() => soundEngine.playClick()}
                className={`relative items-center gap-1.5 rounded-lg px-1.5 py-1.5 text-xs font-medium transition sm:px-2.5 sm:text-sm ${
                  hideOnTiny ? "hidden sm:flex" : "flex"
                } ${
                  active
                    ? "text-[var(--accent-gold)]"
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

          {/* Flight Audio & FX Control Deck */}
          <div ref={menuRef} className="relative ml-1">
            <button
              type="button"
              onClick={() => setAudioMenuOpen((o) => !o)}
              aria-label="Audio & music settings"
              aria-expanded={audioMenuOpen}
              className={`flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                sfxOn || musicOn
                  ? "border-cyan-400/50 bg-cyan-500/15 text-cyan-300"
                  : "border-[var(--border)] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text)]"
              }`}
            >
              {musicOn ? (
                <span className="flex h-3.5 items-end gap-[2px]" aria-hidden="true">
                  <span className="eq-bar w-[2px] h-full rounded bg-cyan-300" style={{ "--eq-dur": "0.5s", "--eq-delay": "0s" } as React.CSSProperties} />
                  <span className="eq-bar w-[2px] h-full rounded bg-amber-300" style={{ "--eq-dur": "0.38s", "--eq-delay": "0.12s" } as React.CSSProperties} />
                  <span className="eq-bar w-[2px] h-full rounded bg-cyan-300" style={{ "--eq-dur": "0.62s", "--eq-delay": "0.2s" } as React.CSSProperties} />
                </span>
              ) : sfxOn ? (
                <Volume2 className="h-4 w-4" />
              ) : (
                <VolumeX className="h-4 w-4" />
              )}
            </button>

            {audioMenuOpen && (
              <div
                style={{ backgroundColor: "var(--bg-elevated)" }}
                className="absolute right-0 top-10 z-50 flex w-64 max-w-[calc(100vw-1rem)] flex-col gap-2.5 rounded-2xl border border-[var(--border-strong)] p-3.5 text-xs shadow-2xl"
              >
                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[var(--text-soft)]">
                  <span>Flight Audio &amp; FX</span>
                  {musicOn && <span className="text-cyan-300">LIVE</span>}
                </div>

                <div className="flex flex-col gap-1 border-b border-[var(--hairline)] pb-2">
                  <div className="flex items-center justify-between text-[11px] font-medium text-[var(--text-muted)]">
                    <span>Master Output</span>
                    <span className="font-mono-num text-[var(--text)]">
                      {Math.round(fx.masterVolume * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(fx.masterVolume * 100)}
                    aria-label="Master volume"
                    onChange={(e) => {
                      const v = Number(e.target.value) / 100;
                      updateFxSettings({ masterVolume: v });
                      soundEngine.setMasterVolume(v);
                    }}
                    className="h-1.5 w-full accent-amber-400"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <button
                    type="button"
                    onClick={toggleSfx}
                    className={`flex items-center justify-between rounded-xl border px-3 py-1.5 font-medium transition ${
                      sfxOn
                        ? "border-amber-400/50 bg-amber-500/15 text-amber-300"
                        : "border-[var(--border)] text-[var(--text-muted)]"
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Volume2 className="h-3.5 w-3.5" />
                      Sound FX
                    </span>
                    <span className="font-mono-num font-bold">{sfxOn ? "ON" : "OFF"}</span>
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(fx.sfxVolume * 100)}
                    aria-label="SFX volume"
                    onChange={(e) => {
                      const v = Number(e.target.value) / 100;
                      updateFxSettings({ sfxVolume: v });
                      soundEngine.setSfxVolume(v);
                    }}
                    className="h-1.5 w-full accent-amber-400"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <button
                    type="button"
                    onClick={toggleMusic}
                    className={`flex items-center justify-between rounded-xl border px-3 py-1.5 font-medium transition ${
                      musicOn
                        ? "border-cyan-400/50 bg-cyan-500/15 text-cyan-300"
                        : "border-[var(--border)] text-[var(--text-muted)]"
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Music className="h-3.5 w-3.5" />
                      Space Music
                    </span>
                    <span className="font-mono-num font-bold">{musicOn ? "ON" : "OFF"}</span>
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(fx.musicVolume * 100)}
                    aria-label="Music volume"
                    onChange={(e) => {
                      const v = Number(e.target.value) / 100;
                      updateFxSettings({ musicVolume: v });
                      soundEngine.setMusicVolume(v);
                    }}
                    className="h-1.5 w-full accent-cyan-400"
                  />
                </div>

                <div className="border-t border-[var(--border)] pt-2">
                  <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-soft)]">
                    Launch FX Speed
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(["cinematic", "turbo", "minimal"] as LaunchSpeed[]).map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => updateFxSettings({ launchSpeed: spd })}
                        className={`rounded-lg border px-1.5 py-1 text-[10px] font-semibold capitalize transition ${
                          fx.launchSpeed === spd
                            ? "border-amber-400/60 bg-amber-500/20 text-amber-300"
                            : "border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]"
                        }`}
                      >
                        {spd}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex cursor-pointer items-center justify-between text-[11px] text-[var(--text-muted)]">
                  <span>Cockpit key-clicks</span>
                  <input
                    type="checkbox"
                    checked={fx.keyClicks}
                    onChange={(e) => updateFxSettings({ keyClicks: e.target.checked })}
                    className="h-3.5 w-3.5 accent-amber-400"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => {
                    if (!sfxOn) {
                      setSfxOn(true);
                      soundEngine.setSfxEnabled(true);
                    }
                    soundEngine.playRocketLaunch("googol");
                    soundEngine.playTierReveal("googol");
                    boostFlight(34, "#f5b731", "googol");
                    triggerWarp(10, "#f5b731");
                    triggerSonicBoom("#f5b731");
                    triggerConfetti(54);
                    triggerShake(6);
                  }}
                  className="gold-btn rounded-xl px-3 py-1.5 text-[11px] font-bold"
                >
                  Test Launch (Googol)
                </button>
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
              aria-label="Sign In"
              className="ml-0.5 inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/10 px-2 text-xs font-semibold text-[var(--accent-gold)] transition hover:bg-amber-500/20 sm:ml-1 sm:px-2.5"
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
