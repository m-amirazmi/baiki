import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import type { InventoryItemDto, RepairDetail } from "@baiki/shared";
import { cleanupStockTestData, createTestItem, stockQty } from "../inventory/stock-test-utils";
import { cleanup as cleanupStaff, type Jar, json, outletIdByCode } from "../../test/helpers";
import {
  adminStockIn,
  cleanupRepairs,
  counterCall,
  counterJar,
  makeTicket,
  managerJar,
  RUN,
  ticketMovements,
} from "./repair-test-utils";

let front: Jar;
let tech: Jar;
let kmmTerminal: Jar;
let hq: string;
let part: InventoryItemDto;
const errCode = async (res: Response) => (await json<{ error: { code: string } }>(res)).error.code;

beforeAll(async () => {
  front = await counterJar("3333");
  tech = await counterJar("4444");
  hq = await outletIdByCode("KT-HQ");
  const admin = await managerJar();
  part = await createTestItem(admin, { itemType: "PART" });
  await adminStockIn(admin, hq, part.id, 10);
});
afterAll(async () => {
  await cleanupRepairs();
  await cleanupStockTestData();
  await cleanupStaff();
});

describe("counter workbench mirror", () => {
  test("FRONTDESK changes status and adds/removes items with the same stock math", async () => {
    const t = await makeTicket(front);
    const before = await stockQty(hq, part.id);
    const st = await counterCall(front, "PATCH", `/repairs/${t.id}/status`, { status: "DIAGNOSING" });
    expect(st.status).toBe(200);
    const add = await counterCall(front, "POST", `/repairs/${t.id}/items`, { itemId: part.id, quantity: 2 });
    expect(add.status).toBe(201);
    const d = await json<RepairDetail>(add);
    expect(d.finalTotalSen).toBe(2000);
    expect(await stockQty(hq, part.id)).toBe(before - 2);
    const del = await counterCall(front, "DELETE", `/repairs/${t.id}/items/${d.items[0]?.id}`);
    expect(del.status).toBe(200);
    expect((await json<RepairDetail>(del)).finalTotalSen).toBe(0);
    expect(await stockQty(hq, part.id)).toBe(before);
    expect((await ticketMovements(t.id)).map((m) => m.quantityDelta).sort()).toEqual([-2, 2]);
  });

  test("TECHNICIAN cannot cancel at the counter; FRONTDESK needs a note, then ticket is closed", async () => {
    const t = await makeTicket(front);
    const path = `/repairs/${t.id}/status`;
    expect((await counterCall(tech, "PATCH", path, { status: "CANCELLED", note: "x" })).status).toBe(403);
    const noNote = await counterCall(front, "PATCH", path, { status: "CANCELLED" });
    expect(noNote.status).toBe(400);
    expect(await errCode(noNote)).toBe("NOTE_REQUIRED");
    expect((await counterCall(front, "PATCH", path, { status: "CANCELLED", note: "Customer left" })).status).toBe(200);
    const add = await counterCall(front, "POST", `/repairs/${t.id}/items`, { itemId: part.id, quantity: 1 });
    expect(add.status).toBe(409);
    expect(await errCode(add)).toBe("TICKET_CLOSED");
  });

  test("another outlet's ticket is 404; INTAKE attachments allowed and carry urls", async () => {
    kmmTerminal = await counterJar("1111", "KMM"); // owner PIN on a KMM terminal
    const kmmTicket = await makeTicket(kmmTerminal);
    const res = await counterCall(front, "PATCH", `/repairs/${kmmTicket.id}/status`, { diagnosticNotes: "x" });
    expect(res.status).toBe(404);
    const t = await makeTicket(front);
    const key = `repairs/${RUN}-counter.png`;
    const att = await counterCall(front, "POST", `/repairs/${t.id}/attachments`, { stage: "INTAKE", objectKey: key });
    expect(att.status).toBe(201);
    const d = await json<RepairDetail>(await counterCall(front, "GET", `/repairs/${t.id}`));
    expect(d.attachments[0]?.url).toContain(key);
    expect(d.attachments[0]?.url).toContain("X-Amz-Signature");
  });
});
