"use client";

import React, { useId } from "react";

/**
 * Distinctive orbital-horizon brand emblem for GOOGOL (10^100).
 * Replaces generic icon glyphs with a precision celestial mark.
 */
export function GoogolMark({
  size = 32,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const ringId = `gm-ring-${uid}`;
  const coreId = `gm-core-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id={ringId} x1="4" y1="28" x2="36" y2="12" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="52%" stopColor="#f5b731" />
          <stop offset="100%" stopColor="#fde68a" />
        </linearGradient>
        <radialGradient id={coreId} cx="50%" cy="45%" r="55%">
          <stop offset="0%" stopColor="#fef3c7" />
          <stop offset="45%" stopColor="#f5b731" />
          <stop offset="100%" stopColor="#92400e" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Outer astrolabe hair-ring */}
      <circle
        cx="20"
        cy="20"
        r="17"
        stroke="currentColor"
        strokeOpacity="0.22"
        strokeWidth="1"
        strokeDasharray="2 3"
      />

      {/* Tilted accretion horizon ring (back arc) */}
      <ellipse
        cx="20"
        cy="20"
        rx="16.5"
        ry="5.2"
        transform="rotate(-24 20 20)"
        stroke={`url(#${ringId})`}
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeOpacity="0.92"
      />

      {/* Radiant horizon core */}
      <circle cx="20" cy="20" r="8.5" fill={`url(#${coreId})`} opacity="0.55" />

      {/* Singularity aperture */}
      <circle
        cx="20"
        cy="20"
        r="5.6"
        fill="#03050c"
        stroke="#fde68a"
        strokeWidth="1.4"
      />

      {/* Discovery beacon node */}
      <circle cx="34.2" cy="13.6" r="2.1" fill="#fde68a" />
      <circle cx="6.8" cy="25.9" r="1.4" fill="#38bdf8" />
    </svg>
  );
}
