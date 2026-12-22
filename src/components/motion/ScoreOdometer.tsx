"use client";

import React, { useEffect, useRef } from "react";
import { animate } from "framer-motion";

/**
 * Zero-re-render numeric odometer: writes animated values directly to the DOM
 * span instead of triggering React state updates on every animation frame.
 */
export function ScoreOdometer({
  value,
  prefix = "",
  suffix = "",
  duration = 0.6,
  className = "",
}: {
  value: number;
  prefix?: string;
  suffix?: string;
  duration?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const currentRef = useRef(value);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || duration <= 0) {
      currentRef.current = value;
      el.textContent = `${prefix}${Math.round(value).toLocaleString()}${suffix}`;
      return;
    }

    const controls = animate(currentRef.current, value, {
      duration,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => {
        currentRef.current = latest;
        if (ref.current) {
          ref.current.textContent = `${prefix}${Math.round(latest).toLocaleString()}${suffix}`;
        }
      },
    });
    return () => controls.stop();
  }, [value, prefix, suffix, duration]);

  return (
    <span ref={ref} className={`font-mono-num ${className}`}>
      {prefix}
      {Math.round(value).toLocaleString()}
      {suffix}
    </span>
  );
}
