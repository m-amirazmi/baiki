/** Maximum amount (in sen) that fits a PostgreSQL `integer` column. */
export const SEN_MAX = 2_147_483_647;

export interface FormatSenOptions {
  symbol?: boolean;
}

/** Formats integer sen as MYR, e.g. 15000 -> "RM 150.00". Integer math only. */
export function formatSen(sen: number, options: FormatSenOptions = {}): string {
  if (!Number.isSafeInteger(sen)) {
    throw new RangeError(`formatSen expects a safe integer sen value, got ${sen}`);
  }
  const negative = sen < 0;
  const abs = Math.abs(sen);
  const ringgit = Math.trunc(abs / 100).toString();
  const cents = (abs % 100).toString().padStart(2, "0");
  const grouped = ringgit.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const body = `${grouped}.${cents}`;
  const sign = negative ? "-" : "";
  return options.symbol === false ? `${sign}${body}` : `${sign}RM ${body}`;
}

/** Parses "RM 1,234.56" / "150.5" into integer sen. Throws RangeError on invalid input. */
export function parseSen(input: string): number {
  const cleaned = input.trim().replace(/^(-?)\s*RM\s*/i, "$1").replace(/[\s,]/g, "");
  if (!/^-?\d+(\.\d{1,2})?$/.test(cleaned)) {
    throw new RangeError(`Invalid MYR amount: "${input}"`);
  }
  const negative = cleaned.startsWith("-");
  const unsigned = negative ? cleaned.slice(1) : cleaned;
  const [whole = "0", fraction = ""] = unsigned.split(".");
  const sen = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(sen) || sen > SEN_MAX) {
    throw new RangeError(`Amount exceeds maximum of ${SEN_MAX} sen: "${input}"`);
  }
  return negative ? -sen : sen;
}
