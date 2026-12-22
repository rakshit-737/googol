"use client";

import React from "react";
import {
  Crown,
  Flame,
  Orbit,
  Satellite,
  Sparkles,
  Telescope,
} from "lucide-react";
import { PROBES } from "@/lib/engine/constants";

const ICONS = {
  satellite: Satellite,
  sparkles: Sparkles,
  orbit: Orbit,
  telescope: Telescope,
  flame: Flame,
  crown: Crown,
};

export function ProbeAvatar({
  probeId,
  size = "sm",
}: {
  probeId?: string | null;
  size?: "xs" | "sm" | "md" | "lg";
}) {
  const def = PROBES.find((p) => p.id === probeId) ?? PROBES[0];
  const Icon = ICONS[def.icon];
  const dims =
    size === "xs"
      ? "h-6 w-6 rounded-lg"
      : size === "md"
        ? "h-10 w-10 rounded-xl"
        : size === "lg"
          ? "h-12 w-12 rounded-2xl"
          : "h-8 w-8 rounded-xl";
  const iconSize =
    size === "xs"
      ? "h-3.5 w-3.5"
      : size === "md"
        ? "h-5 w-5"
        : size === "lg"
          ? "h-6 w-6"
          : "h-4 w-4";

  return (
    <span
      title={def.name}
      className={`inline-flex shrink-0 items-center justify-center border ${dims}`}
      style={{
        borderColor: `${def.accent}66`,
        backgroundColor: `${def.accent}22`,
        color: def.accent,
      }}
    >
      <Icon className={iconSize} />
    </span>
  );
}
