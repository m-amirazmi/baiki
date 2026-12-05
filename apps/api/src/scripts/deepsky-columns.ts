import { parseSen, type ItemType } from "@baiki/shared";

/** Logical columns the importer understands, with case-insensitive header aliases. */
export const COLUMN_ALIASES = {
  sku: ["sku", "code", "item code", "product code", "item no", "item_code", "kod"],
  barcode: ["barcode", "bar code", "ean", "upc", "barcode no"],
  name: ["name", "item name", "product name", "product", "description", "item", "nama"],
  category: ["category", "category name", "group", "kategori"],
  cost: ["cost", "cost price", "cost_price", "purchase price", "buy price", "harga kos"],
  price: ["price", "selling price", "sell price", "retail price", "unit price", "sale price", "harga jual"],
  quantity: ["quantity", "qty", "stock", "on hand", "stock qty", "balance", "baki"],
  type: ["type", "item type", "product type", "jenis"],
} as const;

export type LogicalColumn = keyof typeof COLUMN_ALIASES;
export type ColumnMap = Partial<Record<LogicalColumn, number>>;

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

/** Maps header names to column indexes. Throws when no usable identifier or name column exists. */
export function mapHeaders(header: string[]): ColumnMap {
  const map: ColumnMap = {};
  const normalised = header.map(norm);
  for (const key of Object.keys(COLUMN_ALIASES) as LogicalColumn[]) {
    const idx = normalised.findIndex((h) => (COLUMN_ALIASES[key] as readonly string[]).includes(h));
    if (idx >= 0) map[key] = idx;
  }
  if (map.name === undefined) throw new Error("CSV needs a name column (name / item name / product name)");
  if (map.sku === undefined && map.barcode === undefined) {
    throw new Error("CSV needs a sku/code column or a barcode column");
  }
  return map;
}

/** RM text -> integer sen. Blank returns `blank`. Rejects negatives and >2 decimals. */
export function parseMoney(raw: string, blank: number | null): number | null {
  if (raw.trim() === "") return blank;
  const sen = parseSen(raw);
  if (sen < 0) throw new RangeError(`Negative amount: "${raw}"`);
  return sen;
}

export function parseQuantity(raw: string): number | null {
  const t = raw.trim().replace(/,/g, "");
  if (t === "") return null;
  if (!/^\d+(\.0+)?$/.test(t)) throw new RangeError(`Invalid quantity: "${raw}"`);
  const n = Number(t.split(".")[0]);
  if (!Number.isSafeInteger(n) || n > 1_000_000) throw new RangeError(`Quantity out of range: "${raw}"`);
  return n;
}

export function parseItemType(raw: string): ItemType {
  const t = norm(raw);
  if (t === "") return "RETAIL";
  if (/^(service|services|labou?r|servis)$/.test(t)) return "SERVICE";
  if (/^(part|parts|spare|spare part|spare parts|sparepart)$/.test(t)) return "PART";
  if (/^(retail|product|goods|item|accessory|accessories|phone)$/.test(t)) return "RETAIL";
  throw new RangeError(`Unknown item type: "${raw}"`);
}

export interface DeepskyRow {
  line: number;
  sku: string;
  barcode: string | null;
  name: string;
  category: string | null;
  costPriceSen: number | null;
  sellingPriceSen: number | null;
  quantity: number | null;
  itemType: ItemType;
}

/** Converts one raw CSV record into a validated row. Throws Error with a human-readable reason. */
export function toDeepskyRow(cells: string[], map: ColumnMap, line: number): DeepskyRow {
  const get = (k: LogicalColumn) => (map[k] === undefined ? "" : (cells[map[k]] ?? "").trim());
  const name = get("name");
  if (name === "") throw new Error("missing name");
  const barcode = get("barcode") || null;
  const sku = get("sku") || barcode;
  if (!sku) throw new Error("missing sku and barcode");
  return {
    line,
    sku,
    barcode,
    name,
    category: get("category") || null,
    costPriceSen: parseMoney(get("cost"), null),
    sellingPriceSen: parseMoney(get("price"), null),
    quantity: parseQuantity(get("quantity")),
    itemType: parseItemType(get("type")),
  };
}
