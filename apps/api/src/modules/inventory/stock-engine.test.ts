import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { sql } from "drizzle-orm";
import { db } from "@baiki/db";
import { HttpError } from "../../lib/errors";
import { MANAGER_EMAIL, MANAGER_PASSWORD, OWNER_EMAIL, outletIdByCode, signIn, userIdByEmail, type Jar } from "../../test/helpers";
import { applyStockMovement, ownerOverride, type ApplyStockMovementParams } from "./stock-engine";
import {
  cleanupStockTestData,
  createTestItem,
  expectHttp,
  liveUnitCount,
  stockQty,
} from "./stock-test-utils";

let manager: Jar;
let hq: string;
let dgn: string;
let ownerId: string;
let managerId: string;

beforeAll(async () => {
  manager = await signIn(MANAGER_EMAIL, MANAGER_PASSWORD);
  hq = await outletIdByCode("KT-HQ");
  dgn = await outletIdByCode("DGN");
  ownerId = await userIdByEmail(OWNER_EMAIL);
  managerId = await userIdByEmail(MANAGER_EMAIL);
});
afterAll(cleanupStockTestData);

type Overrides = Partial<ApplyStockMovementParams>;
const move = (itemId: string, o: Overrides) =>
  db.transaction((tx) =>
    applyStockMovement(tx, {
      outletId: hq,
      itemId,
      movementType: "STOCK_IN",
      quantityDelta: 1,
      performedById: ownerId,
      ...o,
    }),
  );

describe("applyStockMovement - plain stock", () => {
  test("STOCK_IN adds and records balances", async () => {
    const item = await createTestItem(manager);
    const r = await move(item.id, { quantityDelta: 5 });
    expect(r.balanceBefore).toBe(0);
    expect(r.balanceAfter).toBe(5);
    expect(r.movement.balanceAfter).toBe(5);
    expect(await stockQty(hq, item.id)).toBe(5);
  });

  test("SALE below zero is 409 INSUFFICIENT_STOCK with available, and rolls back", async () => {
    const item = await createTestItem(manager);
    await move(item.id, { quantityDelta: 5 });
    const e = await expectHttp(move(item.id, { movementType: "SALE", quantityDelta: -6 }), 409, "INSUFFICIENT_STOCK");
    expect(e.extra.available).toBe(5);
    expect(await stockQty(hq, item.id)).toBe(5);
  });

  test("owner override permits negative with approvedById; manager role cannot mint override", async () => {
    const item = await createTestItem(manager);
    await move(item.id, { quantityDelta: 1 });
    const r = await move(item.id, {
      movementType: "SALE",
      quantityDelta: -2,
      negativeOverride: ownerOverride({ managerId: ownerId, role: "OWNER" }),
    });
    expect(r.balanceAfter).toBe(-1);
    expect(r.movement.approvedById).toBe(ownerId);
    let thrown: unknown;
    try {
      ownerOverride({ managerId, role: "OUTLET_MANAGER" });
    } catch (e) {
      thrown = e;
    }
    expect(thrown).toBeInstanceOf(HttpError);
    expect((thrown as HttpError).status).toBe(403);
    expect((thrown as HttpError).code).toBe("NEGATIVE_OVERRIDE_REQUIRES_OWNER");
  });

  test("override minted for a non-owner id is rejected by the in-transaction owner re-check", async () => {
    const item = await createTestItem(manager);
    await expectHttp(
      move(item.id, {
        movementType: "SALE",
        quantityDelta: -1,
        negativeOverride: ownerOverride({ managerId, role: "OWNER" }),
      }),
      403,
      "NEGATIVE_OVERRIDE_REQUIRES_OWNER",
    );
  });

  test("invalid sign/type combinations and untracked items", async () => {
    const item = await createTestItem(manager);
    await expectHttp(move(item.id, { movementType: "STOCK_IN", quantityDelta: -1 }), 400, "INVALID_MOVEMENT");
    await expectHttp(move(item.id, { movementType: "SALE", quantityDelta: 1 }), 400, "INVALID_MOVEMENT");
    await expectHttp(move(item.id, { quantityDelta: 0 }), 400, "INVALID_MOVEMENT");
    await expectHttp(move(item.id, { quantityDelta: 1.5 }), 400, "INVALID_MOVEMENT");
    const svc = await createTestItem(manager, { itemType: "SERVICE" });
    await expectHttp(move(svc.id, { quantityDelta: 1 }), 400, "ITEM_NOT_STOCK_TRACKED");
  });

  test("unknown item and outlet are 404", async () => {
    const item = await createTestItem(manager);
    await expectHttp(move(crypto.randomUUID(), {}), 404, "ITEM_NOT_FOUND");
    await expectHttp(move(item.id, { outletId: crypto.randomUUID() }), 404, "OUTLET_NOT_FOUND");
  });

  test("stock_movements is append-only (trigger)", async () => {
    const item = await createTestItem(manager);
    const r = await move(item.id, { quantityDelta: 1 });
    const tamper = async () => {
      await db.execute(sql`UPDATE stock_movements SET reason = 'tamper' WHERE id = ${r.movement.id}`);
    };
    await expect(tamper()).rejects.toThrow();
  });
});

describe("applyStockMovement - serialized", () => {
  const imei = (s: string) => `TSTK${Date.now()}${s}`.toUpperCase().slice(0, 30);

  test("REGISTER, CONSUME, double consume 409, invariant holds", async () => {
    const item = await createTestItem(manager, { isSerialized: true });
    const a = imei("A1");
    const b = imei("B1");
    const reg = await move(item.id, { quantityDelta: 2, serial: { kind: "REGISTER", imeis: [a, b] } });
    expect(reg.units.length).toBe(2);
    expect(await stockQty(hq, item.id)).toBe(await liveUnitCount(hq, item.id));
    const [u1] = reg.units;
    if (!u1) throw new Error("no unit");
    const sold = await move(item.id, {
      movementType: "SALE",
      quantityDelta: -1,
      serial: { kind: "CONSUME", unitIds: [u1.id], saleItemId: null },
    });
    expect(sold.units[0]?.status).toBe("SOLD");
    expect(await stockQty(hq, item.id)).toBe(1);
    expect(await liveUnitCount(hq, item.id)).toBe(1);
    const e = await expectHttp(
      move(item.id, { movementType: "SALE", quantityDelta: -1, serial: { kind: "CONSUME", unitIds: [u1.id], saleItemId: null } }),
      409,
      "UNIT_NOT_AVAILABLE",
    );
    expect(e.extra.conflicts).toEqual([u1.id]);
    expect(await stockQty(hq, item.id)).toBe(1);
  });

  test("duplicate IMEI is 409 IMEI_TAKEN", async () => {
    const item = await createTestItem(manager, { isSerialized: true });
    const a = imei("D1");
    await move(item.id, { serial: { kind: "REGISTER", imeis: [a] } });
    const e = await expectHttp(move(item.id, { serial: { kind: "REGISTER", imeis: [a] } }), 409, "IMEI_TAKEN");
    expect(e.extra.conflicts).toEqual([a]);
  });

  test("serial argument validation", async () => {
    const ser = await createTestItem(manager, { isSerialized: true });
    const plain = await createTestItem(manager);
    await expectHttp(move(ser.id, { quantityDelta: 1 }), 400, "SERIALS_REQUIRED");
    await expectHttp(move(plain.id, { serial: { kind: "REGISTER", imeis: [imei("P1")] } }), 400, "SERIALS_NOT_ALLOWED");
    await expectHttp(
      move(ser.id, { quantityDelta: 2, serial: { kind: "REGISTER", imeis: [imei("M1")] } }),
      400,
      "SERIAL_COUNT_MISMATCH",
    );
    await expectHttp(
      move(ser.id, { quantityDelta: 1, serial: { kind: "CONSUME", unitIds: [crypto.randomUUID()], saleItemId: null } }),
      400,
      "INVALID_MOVEMENT",
    );
    await expectHttp(
      move(ser.id, {
        movementType: "SALE",
        quantityDelta: -1,
        serial: { kind: "CONSUME", unitIds: [crypto.randomUUID()], saleItemId: null },
      }),
      409,
      "SERIALIZED_NEGATIVE_FORBIDDEN",
    );
  });

  test("unit at another outlet is unavailable; TRANSFER legs move the unit", async () => {
    const item = await createTestItem(manager, { isSerialized: true });
    const reg = await move(item.id, { serial: { kind: "REGISTER", imeis: [imei("T1")] } });
    const unit = reg.units[0];
    if (!unit) throw new Error("no unit");
    await expectHttp(
      move(item.id, {
        outletId: dgn,
        movementType: "SALE",
        quantityDelta: -1,
        serial: { kind: "CONSUME", unitIds: [unit.id], saleItemId: null },
      }),
      409,
      "SERIALIZED_NEGATIVE_FORBIDDEN",
    );
    await db.transaction(async (tx) => {
      await applyStockMovement(tx, {
        outletId: hq, itemId: item.id, movementType: "TRANSFER", quantityDelta: -1, performedById: ownerId,
        serial: { kind: "TRANSFER_OUT", unitIds: [unit.id] },
      });
      await applyStockMovement(tx, {
        outletId: dgn, itemId: item.id, movementType: "TRANSFER", quantityDelta: 1, performedById: ownerId,
        serial: { kind: "TRANSFER_IN", unitIds: [unit.id] },
      });
    });
    expect(await stockQty(hq, item.id)).toBe(0);
    expect(await stockQty(dgn, item.id)).toBe(1);
    expect(await liveUnitCount(dgn, item.id)).toBe(1);
  });
});
