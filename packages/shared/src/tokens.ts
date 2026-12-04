import { z } from "zod/v4";

/** 32 URL-safe chars (24 random bytes, base64url without padding). */
export const REPAIR_TOKEN_REGEX = /^[A-Za-z0-9_-]{32}$/;

export const TRACKING_TOKEN_CONFLICT = "TRACKING_TOKEN_CONFLICT" as const;

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/** 24 random bytes (192 bits) encoded as 32 base64url chars. Works in browsers and Bun. */
export function generateRepairToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i]! << 16) | (bytes[i + 1]! << 8) | bytes[i + 2]!;
    out +=
      ALPHABET[(n >> 18) & 63]! + ALPHABET[(n >> 12) & 63]! + ALPHABET[(n >> 6) & 63]! + ALPHABET[n & 63]!;
  }
  return out;
}

/** Client-generated tracking token: right shape and not a trivially guessable value. */
export const clientTrackingTokenSchema = z
  .string()
  .regex(REPAIR_TOKEN_REGEX)
  .refine((s) => new Set(s).size >= 12, "Tracking token is too weak");
