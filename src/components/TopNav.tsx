"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  Compass,
  Flag,
  Moon,
  Sparkles,
  Sun,
  Trophy,
} from "lucide-react";
import { useTheme } from "./ThemeProvider";

const NAV_ITEMS = [
  { href: "/packs", label: "Packs", icon: Compass },
  { href: "/stats", label: "Stats", icon: Trophy },
  { href: "/disputes", label: "Disputes", icon: Flag },
  { href: "/how-it-works", label: "Math", icon: BookOpen },
];

export function TopNav() {
  const pathname = usePathname();
  const { theme, toggle } = useTheme();

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg)]/80 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
        <Link
          href="/"
          className="group flex items-center gap-2.5 text-[var(--text)]"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-400 transition group-hover:scale-105">
            <Sparkles className="h-4 w-4" />
          </span>
          <div className="leading-none">
            <span className="font-display text-lg font-bold tracking-tight">
              GOOGOL
            </span>
            <span className="ml-1.5 rounded bg-cyan-500/15 px-1.5 py-0.5 font-mono-num text-[10px] font-semibold text-cyan-400">
              10¹⁰⁰
            </span>
          </div>
        </Link>

        <nav className="flex items-center gap-1 sm:gap-2">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition sm:text-sm ${
                  active
                    ? "bg-amber-500/15 text-amber-400"
                    : "text-[var(--text-muted)] hover:bg-white/5 hover:text-[var(--text)]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{label}</span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={toggle}
            aria-label="Toggle color theme"
            className="ml-1 flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-muted)] transition hover:border-[var(--border-strong)] hover:text-[var(--text)]"
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>
        </nav>
      </div>
    </header>
  );
}
