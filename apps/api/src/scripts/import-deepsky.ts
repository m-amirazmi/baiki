/**
 * Deepsky POS CSV importer (idempotent).
 *
 *   bun run import:deepsky -- --file ./export.csv --outlet KT-HQ [--dry-run]
 *
 * Expected columns (header row, case-insensitive; aliases in deepsky-columns.ts). No official
 * Deepsky export sample was available, so the mapping is tolerant:
 *   sku       sku | code | item code | product code      (falls back to barcode)
 *   barcode   barcode | bar code | ean | upc             (optional)
 *   name      name | item name | product name | description   (required)
 *   category  category | group                           (matched to existing categories by name)
 *   cost      cost | cost price | purchase price         (RM text, e.g. "RM 1,234.50")
 *   price     price | selling price | retail price       (RM text)
 *   quantity  qty | quantity | stock | on hand           (stock at --outlet; blank = leave unchanged)
 *   type      type | item type                           (RETAIL | PART | SERVICE; default RETAIL)
 * Items are upserted by SKU (then barcode). Stock at the target outlet is set to the CSV quantity
 * via applyStockMovement (STOCK_IN from zero, else ADJUSTMENT), performed by the OWNER.
 * Re-running the same file yields zero changes. Invalid rows are skipped and reported.
 */
import { parseArgs } from "node:util";
import { closeDb } from "@baiki/db";
import { importDeepsky } from "./deepsky-import";

async function main(): Promise<number> {
  const { values } = parseArgs({
    options: {
      file: { type: "string" },
      outlet: { type: "string" },
      "dry-run": { type: "boolean", default: false },
    },
  });
  if (!values.file || !values.outlet) {
    console.error("Usage: import-deepsky --file <path> --outlet <code> [--dry-run]");
    return 2;
  }
  const file = Bun.file(values.file);
  if (!(await file.exists())) {
    console.error(`File not found: ${values.file}`);
    return 2;
  }
  const dryRun = values["dry-run"] === true;
  const s = await importDeepsky({ csv: await file.text(), outletCode: values.outlet, dryRun });
  console.log(`Deepsky import ${dryRun ? "(DRY RUN, nothing written) " : ""}into ${values.outlet}`);
  console.log(`  created: ${s.created}`);
  console.log(`  updated: ${s.updated}`);
  console.log(`  unchanged: ${s.unchanged}`);
  console.log(`  stock movements: ${s.stockMovements}`);
  console.log(`  skipped rows: ${s.skipped.length}`);
  for (const k of s.skipped) console.log(`    line ${k.line}${k.sku ? ` [${k.sku}]` : ""}: ${k.reason}`);
  for (const n of s.notes) console.log(`  note line ${n.line} [${n.sku}]: ${n.note}`);
  return 0;
}

try {
  process.exitCode = await main();
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await closeDb();
}
