/** Normalizes a Malaysian phone number to digits with a leading 60 (e.g. 0123456789 -> 60123456789). */
export function normalizeMyPhone(input: string): string {
  const digits = input.replace(/\D/g, "");
  if (digits.startsWith("0")) return `60${digits.slice(1)}`;
  return digits;
}
