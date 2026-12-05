import { afterAll, describe, expect, test } from "bun:test";
import { eq, inArray, like } from "drizzle-orm";
import { db } from "@baiki/db";
import { catalogItems, outletStock, stockMovements } from "@baiki/db/schema";
import { outletIdByCode } from "../test/helpers";
import { parseCsv } from "./csv";
import { mapHeaders, parseItemType, parseMoney, parseQuantity, toDeepskyRow } from "./deepsky-columns";
import { importDeepsky } from "./deepsky-import";

describe("parseCsv", () => {
  test("handles BOM, CRLF, quotes, embedded commas/newlines and blank lines", () => {
    const text = '﻿a,b,c\r\n1,"x, ""y""",3\r\n\r\n"multi\nline",,\r\n';
    expect(parseCsv(text)).toEqual([
      ["a", "b", "c"],
      ["1", 'x, "y"', "3"],
      ["multi\nline", "", ""],
    ]);
  });
  test("last row without trailing newline; unterminated quote throws", () => {
    expect(parseCsv("a,b\n1,2")).toEqual([["a", "b"], ["1", "2"]]);
    expect(() => parseCsv('a\n"oops')).toThrow();
  });
});

describe("money, quantity, type parsing", () => {
  test("RM strings to integer sen", () => {
    expect(parseMoney("RM 1,234.50", null)).toBe(123450);
    expect(parseMoney("12.5", null)).toBe(1250);
    expect(parseMoney("0.07", null)).toBe(7);
    expect(parseMoney("", null)).toBeNull();
    expect(() => parseMoney("abc", null)).toThrow();
    expect(() => parseMoney("1.234", null)).toThrow();
    expect(() => parseMoney("-5", null)).toThrow();
  });
  test("quantity and type", () => {
    expect(parseQuantity("1,000")).toBe(1000);
    expect(parseQuantity("3.0")).toBe(3);
    expect(parseQuantity(" ")).toBeNull();
    expect(() => parseQuantity("-1")).toThrow();
    expect(() => parseQuantity("2.5")).toThrow();
    expect(parseItemType("Spare Part")).toBe("PART");
    expect(parseItemType("SERVICE")).toBe("SERVICE");
    expect(parseItemType("")).toBe("RETAIL");
    expect(() => parseItemType("weird")).toThrow();
  });
});

describe("header mapping", () => {
  test("case-insensitive aliases", () => {
    const map = mapHeaders(["Item Code", "BARCODE", "Product Name", "Selling Price", "Qty"]);
    expect(map).toEqual({ sku: 0, barcode: 1, name: 2, price: 3, quantity: 4 });
  });
  test("requires name and an identifier", () => {
    expect(() => mapHeaders(["sku", "qty"])).toThrow();
    expect(() => mapHeaders(["name", "qty"])).toThrow();
  });
  test("row falls back to barcode as sku", () => {
    const map = mapHeaders(["barcode", "name"]);
    expect(toDeepskyRow(["123", "Thing"], map, 2).sku).toBe("123");
    expect(() => toDeepskyRow(["", "Thing"], map, 3)).toThrow();
  });
});

const PREFIX = `TEST-DSK-${Date.now()}-`;
afterAll(async () => {
  const ids = (await db.select({ id: catalogItems.id }).from(catalogItems).where(like(catalogItems.sku, `${PREFIX}%`))).map(
    (r) => r.id,
  );
  if (ids.length === 0) return;
  await db.delete(stockMovements).where(inArray(stockMovements.itemId, ids));
  await db.delete(outletStock).where(inArray(outletStock.itemId, ids));
  await db.delete(catalogItems).where(inArray(catalogItems.id, ids));
});

const csv = (qtyA: number) =>
  [
    "SKU,Barcode,Name,Cost Price,Selling Price,Qty,Type",
    `${PREFIX}A,${PREFIX}BC,"Widget, large",RM 1.50,"RM 1,200.00",${qtyA},Retail`,
    `${PREFIX}SVC,,Labour,0,80,,Service`,
    `${PREFIX}BAD,,Bad,x,1,1,Retail`,
    `${PREFIX}A,,Dup,1,1,1,Retail`,
  ].join("\r\n");

describe("importDeepsky", () => {
  test("creates, is idempotent, then applies stock delta; dry run writes nothing", async () => {
    const hq = await outletIdByCode("KT-HQ");
    const dgn = await outletIdByCode("DGN");
    const qty = async (outletId: string) => {
      const [item] = await db.select().from(catalogItems).where(eq(catalogItems.sku, `${PREFIX}A`));
      if (!item) return null;
      const rows = await db.select().from(outletStock).where(eq(outletStock.itemId, item.id));
      return { item, rows, q: rows.find((r) => r.outletId === outletId)?.quantity };
    };

    const dry = await importDeepsky({ csv: csv(5), outletCode: "KT-HQ", dryRun: true });
    expect(dry.created).toBe(2);
    expect(await qty(hq)).toBeNull();

    const first = await importDeepsky({ csv: csv(5), outletCode: "KT-HQ", dryRun: false });
    expect(first).toMatchObject({ created: 2, updated: 0, unchanged: 0, stockMovements: 1 });
    expect(first.skipped.map((k) => k.reason)).toEqual([expect.stringContaining("Invalid MYR"), "duplicate SKU in file"]);
    const a = await qty(hq);
    expect(a?.item.sellingPriceSen).toBe(120000);
    expect(a?.item.costPriceSen).toBe(150);
    expect(a?.q).toBe(5);
    expect((await qty(dgn))?.q).toBe(0);
    expect(a?.rows.length).toBeGreaterThanOrEqual(4);

    const second = await importDeepsky({ csv: csv(5), outletCode: "KT-HQ", dryRun: false });
    expect(second).toMatchObject({ created: 0, updated: 0, unchanged: 2, stockMovements: 0 });

    const third = await importDeepsky({ csv: csv(2), outletCode: "KT-HQ", dryRun: false });
    expect(third.stockMovements).toBe(1);
    expect((await qty(hq))?.q).toBe(2);
    const moves = await db.select().from(stockMovements).where(eq(stockMovements.itemId, a!.item.id));
    expect(moves.map((m) => [m.movementType, m.quantityDelta, m.reason]).sort()).toEqual([
      ["ADJUSTMENT", -3, "Deepsky import"],
      ["STOCK_IN", 5, "Deepsky import"],
    ]);
  });

  test("unknown outlet rejects", async () => {
    await expect(importDeepsky({ csv: csv(1), outletCode: "NOPE", dryRun: true })).rejects.toThrow("not found");
  });
});
