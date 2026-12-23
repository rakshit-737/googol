"use client";

export type LaunchSpeed = "cinematic" | "turbo" | "minimal";

export interface FxSettings {
  launchSpeed: LaunchSpeed;
  keyClicks: boolean;
  masterVolume: number; // 0..1
  sfxVolume: number; // 0..1
  musicVolume: number; // 0..1
}

export const DEFAULT_FX_SETTINGS: FxSettings = {
  launchSpeed: "cinematic",
  keyClicks: true,
  masterVolume: 0.9,
  sfxVolume: 0.8,
  musicVolume: 0.65,
};

const STORAGE_KEY = "googol-fx-settings";
type Listener = (next: FxSettings) => void;
const listeners = new Set<Listener>();

let cached: FxSettings | null = null;

export function clampUnit(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

export function normalizeFxSettings(
  raw: Partial<FxSettings> | null | undefined,
): FxSettings {
  const speed = raw?.launchSpeed;
  return {
    launchSpeed:
      speed === "cinematic" || speed === "turbo" || speed === "minimal"
        ? speed
        : DEFAULT_FX_SETTINGS.launchSpeed,
    keyClicks:
      typeof raw?.keyClicks === "boolean"
        ? raw.keyClicks
        : DEFAULT_FX_SETTINGS.keyClicks,
    masterVolume:
      typeof raw?.masterVolume === "number"
        ? clampUnit(raw.masterVolume)
        : DEFAULT_FX_SETTINGS.masterVolume,
    sfxVolume:
      typeof raw?.sfxVolume === "number"
        ? clampUnit(raw.sfxVolume)
        : DEFAULT_FX_SETTINGS.sfxVolume,
    musicVolume:
      typeof raw?.musicVolume === "number"
        ? clampUnit(raw.musicVolume)
        : DEFAULT_FX_SETTINGS.musicVolume,
  };
}

export function getFxSettings(): FxSettings {
  if (cached) return cached;
  if (typeof window === "undefined") return DEFAULT_FX_SETTINGS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    cached = raw ? normalizeFxSettings(JSON.parse(raw)) : { ...DEFAULT_FX_SETTINGS };
  } catch {
    cached = { ...DEFAULT_FX_SETTINGS };
  }
  return cached;
}

export function updateFxSettings(patch: Partial<FxSettings>): FxSettings {
  const next = normalizeFxSettings({ ...getFxSettings(), ...patch });
  cached = next;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  listeners.forEach((fn) => fn(next));
  return next;
}

export function subscribeFxSettings(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/**
 * Duration scaling for rocket launch cinematics.
 * Returns 0 when reducedMotion is active or launchSpeed is "minimal".
 */
export function getDurationMultiplier(
  speed: LaunchSpeed,
  reducedMotion: boolean,
): number {
  if (reducedMotion || speed === "minimal") return 0;
  if (speed === "turbo") return 0.35;
  return 1;
}

/**
 * Smoothly maps 0..100 altitude exponent onto the 9 named flight layers
 * (mirrors COSMIC_ZONES milestones for canvas sky & audio brightness).
 */
export interface SkyStop {
  at: number; // 0..100
  top: [number, number, number];
  mid: [number, number, number];
  bot: [number, number, number];
  starAlpha: number;
  cloudAlpha: number;
  horizonGlow: number;
  nebulaAlpha: number;
  earthAlpha: number;
}

export const DARK_SKY_STOPS: SkyStop[] = [
  { at: 0,   top: [5, 10, 24],   mid: [12, 20, 42],  bot: [46, 31, 34],  starAlpha: 0.3,  cloudAlpha: 0.48, horizonGlow: 0.55, nebulaAlpha: 0.0,  earthAlpha: 0.0 },
  { at: 15,  top: [5, 11, 28],   mid: [14, 30, 68],  bot: [32, 62, 108], starAlpha: 0.45, cloudAlpha: 0.45, horizonGlow: 0.55, nebulaAlpha: 0.0,  earthAlpha: 0.0 },
  { at: 32,  top: [4, 7, 19],    mid: [10, 18, 46],  bot: [18, 56, 86],  starAlpha: 0.78, cloudAlpha: 0.12, horizonGlow: 0.32, nebulaAlpha: 0.05, earthAlpha: 0.35 },
  { at: 55,  top: [3, 5, 12],    mid: [8, 12, 28],   bot: [18, 22, 46],  starAlpha: 0.95, cloudAlpha: 0.0,  horizonGlow: 0.12, nebulaAlpha: 0.22, earthAlpha: 0.55 },
  { at: 78,  top: [4, 4, 13],    mid: [16, 12, 34],  bot: [26, 18, 42],  starAlpha: 1.0,  cloudAlpha: 0.0,  horizonGlow: 0.06, nebulaAlpha: 0.42, earthAlpha: 0.15 },
  { at: 100, top: [8, 6, 14],    mid: [24, 16, 18],  bot: [42, 26, 10],  starAlpha: 1.0,  cloudAlpha: 0.0,  horizonGlow: 0.65, nebulaAlpha: 0.55, earthAlpha: 0.0 },
];

export const LIGHT_SKY_STOPS: SkyStop[] = [
  { at: 0,   top: [148, 200, 245], mid: [198, 224, 248], bot: [252, 234, 210], starAlpha: 0.0,  cloudAlpha: 0.65, horizonGlow: 0.45, nebulaAlpha: 0.0,  earthAlpha: 0.0 },
  { at: 20,  top: [110, 168, 235], mid: [164, 206, 245], bot: [224, 238, 252], starAlpha: 0.04, cloudAlpha: 0.5,  horizonGlow: 0.35, nebulaAlpha: 0.0,  earthAlpha: 0.0 },
  { at: 45,  top: [62, 104, 182],  mid: [116, 152, 216], bot: [194, 212, 238], starAlpha: 0.2,  cloudAlpha: 0.15, horizonGlow: 0.25, nebulaAlpha: 0.04, earthAlpha: 0.25 },
  { at: 72,  top: [32, 46, 108],   mid: [64, 78, 146],   bot: [120, 128, 184], starAlpha: 0.5,  cloudAlpha: 0.0,  horizonGlow: 0.15, nebulaAlpha: 0.18, earthAlpha: 0.3 },
  { at: 100, top: [26, 22, 68],    mid: [58, 42, 92],    bot: [116, 76, 48],   starAlpha: 0.72, cloudAlpha: 0.0,  horizonGlow: 0.42, nebulaAlpha: 0.32, earthAlpha: 0.0 },
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
): [number, number, number] {
  return [
    Math.round(lerp(a[0], b[0], t)),
    Math.round(lerp(a[1], b[1], t)),
    Math.round(lerp(a[2], b[2], t)),
  ];
}

export function interpolateSkyStop(
  altitude0to100: number,
  isLight: boolean,
): SkyStop {
  const stops = isLight ? LIGHT_SKY_STOPS : DARK_SKY_STOPS;
  const alt = Math.max(0, Math.min(100, altitude0to100));
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (alt >= a.at && alt <= b.at) {
      const t = (alt - a.at) / Math.max(0.0001, b.at - a.at);
      return {
        at: alt,
        top: lerpRgb(a.top, b.top, t),
        mid: lerpRgb(a.mid, b.mid, t),
        bot: lerpRgb(a.bot, b.bot, t),
        starAlpha: lerp(a.starAlpha, b.starAlpha, t),
        cloudAlpha: lerp(a.cloudAlpha, b.cloudAlpha, t),
        horizonGlow: lerp(a.horizonGlow, b.horizonGlow, t),
        nebulaAlpha: lerp(a.nebulaAlpha, b.nebulaAlpha, t),
        earthAlpha: lerp(a.earthAlpha, b.earthAlpha, t),
      };
    }
  }
  return stops[stops.length - 1];
}

export function rgbCss(rgb: [number, number, number], alpha = 1): string {
  return alpha >= 1
    ? `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`
    : `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha.toFixed(3)})`;
}
