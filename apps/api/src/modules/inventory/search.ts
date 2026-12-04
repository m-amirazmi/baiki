import { ilike, or, type SQL } from "drizzle-orm";
import { catalogItems } from "@baiki/db/schema";

export const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

/** Case-insensitive substring match on name, SKU or barcode (LIKE wildcards escaped). */
export function searchCondition(search: string): SQL {
  const pat = `%${escapeLike(search)}%`;
  const cond = or(ilike(catalogItems.name, pat), ilike(catalogItems.sku, pat), ilike(catalogItems.barcode, pat));
  if (!cond) throw new Error("search condition unexpectedly empty");
  return cond;
}
