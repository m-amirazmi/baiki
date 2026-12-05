import { imeiSchema } from "@baiki/shared";

export interface ParsedImeis {
  /** Valid, uppercased, de-duplicated serials in input order. */
  imeis: string[];
  invalid: string[];
  duplicates: string[];
}

/** One serial per line (commas, semicolons and spaces also separate). */
export function parseImeis(text: string): ParsedImeis {
  const seen = new Set<string>();
  const imeis: string[] = [];
  const invalid: string[] = [];
  const duplicates: string[] = [];
  for (const token of text.split(/[\s,;]+/)) {
    if (token === "") continue;
    const parsed = imeiSchema.safeParse(token);
    if (!parsed.success) {
      invalid.push(token);
    } else if (seen.has(parsed.data)) {
      duplicates.push(parsed.data);
    } else {
      seen.add(parsed.data);
      imeis.push(parsed.data);
    }
  }
  return { imeis, invalid, duplicates };
}
