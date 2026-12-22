import { describe, expect, it } from "vitest";
import {
  evaluatePasswordStrength,
  hashPassword,
  verifyPassword,
} from "@/lib/auth/password";
import {
  generateOpaqueToken,
  normalizeEmail,
  sha256,
} from "@/lib/auth/security";
import {
  applyCollisionRule,
  generateRoomCode,
} from "@/lib/multiplayer/engine";

describe("v2 password security & opaque tokens", () => {
  it("hashes passwords with unique random salts and verifies cleanly", async () => {
    const h1 = await hashPassword("SuperCosmicPassphrase!2026");
    const h2 = await hashPassword("SuperCosmicPassphrase!2026");
    expect(h1).not.toBe(h2);
    expect(h1.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("SuperCosmicPassphrase!2026", h1)).toBe(true);
    expect(await verifyPassword("WrongPassword!2026", h1)).toBe(false);
  });

  it("enforces password strength and rejects common passwords", () => {
    expect(evaluatePasswordStrength("short").valid).toBe(false);
    expect(evaluatePasswordStrength("password123").valid).toBe(false);
    expect(evaluatePasswordStrength("NebulaOrbit#42").valid).toBe(true);
    expect(evaluatePasswordStrength("NebulaOrbit#42").score).toBeGreaterThanOrEqual(3);
  });

  it("hashes opaque tokens deterministically and normalizes emails", () => {
    const tok = generateOpaqueToken();
    expect(tok.raw.length).toBeGreaterThanOrEqual(32);
    expect(tok.hash).toBe(sha256(tok.raw));
    expect(normalizeEmail("  Pilot@Example.COM ")).toBe("pilot@example.com");
  });
});

describe("v2 Supernova Room collision rules", () => {
  it("applies -50% collision penalty floored at 10 pts", () => {
    expect(applyCollisionRule(100, true, "penalty")).toEqual({
      finalPoints: 50,
      finalTier: "decoy",
    });
    expect(applyCollisionRule(10, true, "penalty")).toEqual({
      finalPoints: 10,
      finalTier: "decoy",
    });
  });

  it("zeros colliding scores in unique_only mode and preserves scores in classic mode", () => {
    expect(applyCollisionRule(85, true, "unique_only")).toEqual({
      finalPoints: 0,
      finalTier: "stall",
    });
    expect(applyCollisionRule(85, true, "classic")).toEqual({
      finalPoints: 85,
      finalTier: "nebula",
    });
  });

  it("generates safe 6-char uppercase room codes", () => {
    const codes = new Set(Array.from({ length: 20 }, () => generateRoomCode()));
    expect(codes.size).toBe(20);
    for (const c of codes) {
      expect(c).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    }
  });
});
