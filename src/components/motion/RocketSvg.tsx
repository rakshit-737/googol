"use client";

import React, { useId } from "react";
import { motion } from "framer-motion";

interface RocketSvgProps {
  accentColor?: string;
  flameColor?: string;
  size?: number;
  thrust?: number; // 0 = idle, 1 = max burn
  stageDetached?: boolean;
  machActive?: boolean;
  cracked?: boolean;
  className?: string;
}

/**
 * Multi-stage vector Googol Rocket with detachable side boosters, animated
 * plasma plume, Mach vapor cone, and ProbeAvatar-matched cockpit accent.
 */
export function RocketSvg({
  accentColor = "#38bdf8",
  flameColor = "#f59e0b",
  size = 96,
  thrust = 0,
  stageDetached = false,
  machActive = false,
  cracked = false,
  className = "",
}: RocketSvgProps) {
  const uid = useId().replace(/:/g, "");
  const hullId = `gg-hull-${uid}`;
  const noseId = `gg-nose-${uid}`;
  const flameId = `gg-flame-${uid}`;
  const flameScale = thrust > 0 ? 0.45 + thrust * 0.95 : 0;

  return (
    <svg
      width={size}
      height={Math.round(size * 1.45)}
      viewBox="0 0 120 174"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id={hullId} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#cbd5e1" />
          <stop offset="45%" stopColor="#f8fafc" />
          <stop offset="100%" stopColor="#64748b" />
        </linearGradient>
        <linearGradient id={noseId} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={flameColor} />
          <stop offset="65%" stopColor="#fef08a" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
        <linearGradient id={flameId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fef9c3" />
          <stop offset="35%" stopColor={flameColor} />
          <stop offset="100%" stopColor="rgba(244,63,94,0)" />
        </linearGradient>
      </defs>

      {/* Mach vapor shock cone */}
      {machActive && (
        <motion.path
          initial={{ opacity: 0, scale: 0.7 }}
          animate={{ opacity: [0.85, 0.55, 0.2], scale: [0.85, 1.28, 1.55] }}
          transition={{ duration: 0.65, ease: "easeOut" }}
          d="M12 68 Q60 12 108 68 Q60 54 12 68 Z"
          fill="rgba(224,242,254,0.45)"
          stroke="#e0f2fe"
          strokeWidth="2"
        />
      )}

      {/* Left Side Booster (detaches and tumbles outward on Nebula/Googol!) */}
      <motion.g
        initial={false}
        animate={
          stageDetached
            ? { x: -46, y: 42, rotate: -38, opacity: 0 }
            : { x: 0, y: 0, rotate: 0, opacity: 1 }
        }
        transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
        style={{ transformOrigin: "30px 104px" }}
      >
        <path d="M22 88 L30 74 L38 88 V124 H22 Z" fill="#94a3b8" stroke="#0f172a" strokeWidth="2.5" />
        <path d="M12 124 L22 108 V126 H12 Z" fill={accentColor} stroke="#0f172a" strokeWidth="2" />
        {thrust > 0.2 && !stageDetached && (
          <path
            d={`M25 124 Q30 ${124 + 28 * flameScale} 35 124 Z`}
            fill={`url(#${flameId})`}
            className="rocket-flame"
          />
        )}
      </motion.g>

      {/* Right Side Booster */}
      <motion.g
        initial={false}
        animate={
          stageDetached
            ? { x: 46, y: 42, rotate: 38, opacity: 0 }
            : { x: 0, y: 0, rotate: 0, opacity: 1 }
        }
        transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
        style={{ transformOrigin: "90px 104px" }}
      >
        <path d="M82 88 L90 74 L98 88 V124 H82 Z" fill="#94a3b8" stroke="#0f172a" strokeWidth="2.5" />
        <path d="M108 124 L98 108 V126 H108 Z" fill={accentColor} stroke="#0f172a" strokeWidth="2" />
        {thrust > 0.2 && !stageDetached && (
          <path
            d={`M85 124 Q90 ${124 + 28 * flameScale} 95 124 Z`}
            fill={`url(#${flameId})`}
            className="rocket-flame"
          />
        )}
      </motion.g>

      {/* Core Plasma Exhaust Flame */}
      {thrust > 0 && (
        <g>
          <path
            d={`M43 122 Q60 ${122 + 52 * flameScale} 77 122 Z`}
            fill={`url(#${flameId})`}
            className="rocket-flame"
          />
          <path
            d={`M50 122 Q60 ${122 + 30 * flameScale} 70 122 Z`}
            fill="#fffbeb"
            className="rocket-flame"
          />
        </g>
      )}

      {/* Main Engine Nozzle */}
      <path d="M46 112 H74 L78 124 H42 Z" fill="#334155" stroke="#0f172a" strokeWidth="2.5" />

      {/* Main Fuselage */}
      <path
        d="M38 56 C38 30 50 12 60 6 C70 12 82 30 82 56 V112 H38 Z"
        fill={`url(#${hullId})`}
        stroke={cracked ? "#f43f5e" : "#0f172a"}
        strokeWidth="3"
      />

      {/* Nosecone Paint */}
      <path
        d="M44 38 C49 20 55 10 60 6 C65 10 71 20 76 38 Z"
        fill={`url(#${noseId})`}
        stroke="#0f172a"
        strokeWidth="2.2"
      />

      {/* Hull Band */}
      <rect x="38" y="88" width="44" height="10" fill={accentColor} opacity="0.9" />
      <rect x="38" y="88" width="44" height="10" stroke="#0f172a" strokeWidth="2" />

      {/* Cockpit Porthole */}
      <circle cx="60" cy="60" r="13" fill="#0f172a" stroke="#cbd5e1" strokeWidth="3" />
      <circle cx="60" cy="60" r="9.5" fill={accentColor} opacity="0.88" />
      <path d="M55 56 A6 6 0 0 1 63 54" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" opacity="0.85" />

      {/* Crack bolts when hit by Decoy / Collision */}
      {cracked && (
        <path
          d="M52 44 L58 54 L53 60 L64 74"
          stroke="#f43f5e"
          strokeWidth="3"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}
