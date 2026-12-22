"use client";

import React, { useMemo } from "react";
import { useTheme } from "./ThemeProvider";

export function Starfield() {
  const { theme } = useTheme();

  const stars = useMemo(() => {
    // Deterministic star coordinates so SSR & hydration match identically
    const list: Array<{
      id: number;
      left: string;
      top: string;
      size: number;
      dur: string;
      delay: string;
    }> = [];
    let s = 4219;
    const rand = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 0xffffffff;
    };
    for (let i = 0; i < 42; i++) {
      list.push({
        id: i,
        left: `${(rand() * 100).toFixed(2)}%`,
        top: `${(rand() * 100).toFixed(2)}%`,
        size: rand() > 0.85 ? 2.5 : rand() > 0.5 ? 1.8 : 1.2,
        dur: `${(3.2 + rand() * 4.5).toFixed(2)}s`,
        delay: `${(rand() * 3.5).toFixed(2)}s`,
      });
    }
    return list;
  }, []);

  if (theme === "light") return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {stars.map((st) => (
        <span
          key={st.id}
          className="star-dot absolute rounded-full bg-indigo-100/70"
          style={
            {
              left: st.left,
              top: st.top,
              width: `${st.size}px`,
              height: `${st.size}px`,
              "--dur": st.dur,
              "--delay": st.delay,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
