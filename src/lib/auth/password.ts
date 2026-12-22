import crypto from "node:crypto";

/**
 * Zero-native-addon password hashing using Node.js built-in crypto.scrypt
 * (OWASP recommended, runs cleanly on Vercel serverless without C++ prebuilds).
 */
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LEN = 64;

const COMMON_PASSWORDS = new Set([
  "1234567890",
  "password123",
  "password12",
  "qwerty1234",
  "qwertyuiop",
  "letmein123",
  "welcome123",
  "admin12345",
  "iloveyou12",
  "abc1234567",
  "1111111111",
  "0000000000",
]);

function scryptAsync(
  password: string,
  salt: string,
  n: number,
  r: number,
  p: number,
  keylen: number,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(
      password,
      salt,
      keylen,
      { N: n, r, p, maxmem: 64 * 1024 * 1024 },
      (err, derived) => {
        if (err) reject(err);
        else resolve(derived);
      },
    );
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString("base64url");
  const key = await scryptAsync(password, salt, SCRYPT_N, SCRYPT_R, SCRYPT_P, KEY_LEN);
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt}$${key.toString("base64url")}`;
}

export async function verifyPassword(
  password: string,
  storedHash: string,
): Promise<boolean> {
  try {
    const parts = storedHash.split("$");
    if (parts.length !== 6 || parts[0] !== "scrypt") return false;
    const n = Number(parts[1]);
    const r = Number(parts[2]);
    const p = Number(parts[3]);
    const salt = parts[4];
    const expectedB64 = parts[5];
    if (!n || !r || !p || !salt || !expectedB64) return false;

    const derived = await scryptAsync(password, salt, n, r, p, KEY_LEN);
    const expected = Buffer.from(expectedB64, "base64url");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export interface PasswordStrength {
  valid: boolean;
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  error?: string;
}

export function evaluatePasswordStrength(password: string): PasswordStrength {
  if (password.length < 10) {
    return {
      valid: false,
      score: 0,
      label: "Too short",
      error: "Password must be at least 10 characters.",
    };
  }
  if (password.length > 128) {
    return {
      valid: false,
      score: 0,
      label: "Too long",
      error: "Password must be under 128 characters.",
    };
  }
  const lowered = password.toLowerCase();
  if (COMMON_PASSWORDS.has(lowered)) {
    return {
      valid: false,
      score: 1,
      label: "Common",
      error: "That password is too common — try a short passphrase.",
    };
  }

  let score = 1;
  if (password.length >= 12) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password) || /[^a-zA-Z0-9]/.test(password)) score += 1;
  const clamped = Math.min(4, score) as 0 | 1 | 2 | 3 | 4;
  const labels = ["Weak", "Fair", "Good", "Strong", "Cosmic"];
  return {
    valid: true,
    score: clamped,
    label: labels[clamped],
  };
}
