import { describe, expect, it } from "vitest";
import {
  DEFAULT_FX_SETTINGS,
  clampUnit,
  getDurationMultiplier,
  interpolateSkyStop,
  normalizeFxSettings,
  rgbCss,
} from "../../src/lib/fx-settings";

describe("fx-settings & altitude sky interpolation", () => {
  it("normalizes invalid values safely back to defaults and clamps volumes", () => {
    expect(clampUnit(-0.5)).toBe(0);
    expect(clampUnit(1.9)).toBe(1);
    expect(clampUnit(Number.NaN)).toBe(0);

    const out = normalizeFxSettings({
      launchSpeed: "bogus" as never,
      sfxVolume: 4.2,
      musicVolume: -1,
    });
    expect(out.launchSpeed).toBe(DEFAULT_FX_SETTINGS.launchSpeed);
    expect(out.sfxVolume).toBe(1);
    expect(out.musicVolume).toBe(0);
    expect(out.keyClicks).toBe(true);
  });

  it("computes duration multipliers respecting turbo, minimal, and reduced motion", () => {
    expect(getDurationMultiplier("cinematic", false)).toBe(1);
    expect(getDurationMultiplier("turbo", false)).toBe(0.35);
    expect(getDurationMultiplier("minimal", false)).toBe(0);
    expect(getDurationMultiplier("cinematic", true)).toBe(0);
    expect(getDurationMultiplier("turbo", true)).toBe(0);
  });

  it("interpolates dark and light altitude sky stops smoothly from Launch Pad to Horizon", () => {
    const padDark = interpolateSkyStop(0, false);
    const orbitDark = interpolateSkyStop(55, false);
    const horizonDark = interpolateSkyStop(100, false);
    expect(padDark.cloudAlpha).toBeGreaterThan(0.4);
    expect(orbitDark.earthAlpha).toBeGreaterThan(0.3);
    expect(orbitDark.cloudAlpha).toBe(0);
    expect(horizonDark.starAlpha).toBe(1);
    expect(horizonDark.horizonGlow).toBeGreaterThan(0.5);

    const padLight = interpolateSkyStop(0, true);
    const spaceLight = interpolateSkyStop(100, true);
    expect(padLight.top[2]).toBeGreaterThan(padLight.top[0]); // bright blue sky
    expect(spaceLight.starAlpha).toBeGreaterThan(0.5);
    expect(rgbCss(padDark.top)).toMatch(/^rgb\(\d+, \d+, \d+\)$/);
    expect(rgbCss(padDark.top, 0.5)).toMatch(/^rgba\(\d+, \d+, \d+, 0\.500\)$/);
  });
});
