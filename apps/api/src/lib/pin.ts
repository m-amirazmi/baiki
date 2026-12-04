export const PIN_REGEX = /^\d{4}$/;

export function isValidPinFormat(pin: string): boolean {
  return PIN_REGEX.test(pin);
}

export async function hashPin(pin: string): Promise<string> {
  if (!isValidPinFormat(pin)) {
    throw new Error("PIN must be exactly 4 numeric digits.");
  }
  return Bun.password.hash(pin, { algorithm: "argon2id" });
}

// Precomputed hash so a missing pinHash costs the same as a real verify (timing equalisation).
const DUMMY_HASH = Bun.password.hashSync("0000", { algorithm: "argon2id" });

export async function verifyPin(pin: string, hash: string | null | undefined): Promise<boolean> {
  if (!hash) {
    await Bun.password.verify("0000", DUMMY_HASH).catch(() => false);
    return false;
  }
  if (!isValidPinFormat(pin)) return false;
  try {
    return await Bun.password.verify(pin, hash);
  } catch {
    return false;
  }
}
