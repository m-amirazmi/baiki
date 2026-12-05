import { describe, expect, test } from "bun:test";
import { IDBKeyRange, indexedDB } from "fake-indexeddb";
import { Dexie } from "dexie";
import { REPAIR_TOKEN_REGEX } from "@baiki/shared";

// Dexie captures the IndexedDB API when it loads, so point it at the in-memory implementation explicitly.
Dexie.dependencies.indexedDB = indexedDB;
Dexie.dependencies.IDBKeyRange = IDBKeyRange;

const V1_STORES = {
  outlets: "id",
  taxonomy: "scope",
  shopSettings: "id",
  staff: "id, outletId",
  outbox: "clientMutationId, status, createdAt",
  kv: "key",
};

/** Rows as a v1/v2 counter wrote them: no `kind`, `staffId` or `errorCode`, and v1 rows have no tracking token. */
const legacyIntake = (id: string, status: string, trackingToken?: string) => ({
  clientMutationId: id,
  provisionalNumber: `LOCAL-R-${id}`,
  status,
  attempts: 0,
  error: null,
  createdAt: Date.now(),
  payload: { clientMutationId: id, deviceLabel: "iPhone 14", ...(trackingToken ? { trackingToken } : {}) },
  receipt: { outletName: "KT-HQ" },
  result: status === "SYNCED" ? { repairId: "r", ticketNumber: "R-2612-0001", trackingToken: "t", techToken: "x" } : null,
});

async function writeLegacy(version: 1 | 2, rows: object[]) {
  const legacy = new Dexie("baiki-counter");
  legacy.version(version).stores(V1_STORES);
  await legacy.open();
  await legacy.table("outbox").bulkAdd(rows);
  await legacy.table("kv").put({ key: "terminal-name", value: "FRONT-1" });
  legacy.close();
}

describe("counter Dexie upgrade", () => {
  test("v1 data with unsynced intakes upgrades to v3 without losing rows", async () => {
    await writeLegacy(1, [legacyIntake("a", "QUEUED"), legacyIntake("b", "FAILED"), legacyIntake("c", "SYNCED")]);

    const { counterDb } = await import("./db");
    await counterDb.open();
    expect(counterDb.verno).toBe(3);

    const rows = await counterDb.outbox.orderBy("clientMutationId").toArray();
    expect(rows.map((r) => r.clientMutationId)).toEqual(["a", "b", "c"]);
    for (const row of rows) {
      expect(row.kind).toBe("REPAIR_INTAKE");
      expect(row.staffId).toBeNull();
      expect(row.errorCode).toBeNull();
    }
    const [queued, failed, synced] = rows;
    // Unsynced v1 rows get a token and a reprint notice; the synced row keeps its server result untouched.
    for (const row of [queued, failed]) {
      expect(row?.kind === "REPAIR_INTAKE" && REPAIR_TOKEN_REGEX.test(row.payload.trackingToken)).toBe(true);
      expect(row?.kind === "REPAIR_INTAKE" && row.reprintRequired).toBe(true);
    }
    expect(synced?.kind === "REPAIR_INTAKE" && synced.result?.ticketNumber).toBe("R-2612-0001");
    expect(synced?.kind === "REPAIR_INTAKE" && synced.reprintRequired).toBe(false);

    // New v3 tables and indexes work on the upgraded database.
    expect(await counterDb.outbox.where("kind").equals("REPAIR_INTAKE").count()).toBe(3);
    expect(await counterDb.catalog.count()).toBe(0);
    expect(await counterDb.readyRepairs.count()).toBe(0);
    expect((await counterDb.kv.get("terminal-name"))?.value).toBe("FRONT-1");
    counterDb.close();
    await Dexie.delete("baiki-counter");
  });

  test("v2 data keeps its existing tracking token", async () => {
    const token = "Ab3dEf6hIj9kLm2nOp5qRs8tUv1wXy4z";
    await writeLegacy(2, [{ ...legacyIntake("d", "QUEUED", token), reprintRequired: false }]);
    const { counterDb } = await import("./db");
    await counterDb.open();
    const row = await counterDb.outbox.get("d");
    expect(row?.kind).toBe("REPAIR_INTAKE");
    expect(row?.kind === "REPAIR_INTAKE" && row.payload.trackingToken).toBe(token);
    expect(row?.kind === "REPAIR_INTAKE" && row.reprintRequired).toBe(false);
    counterDb.close();
    await Dexie.delete("baiki-counter");
  });
});
