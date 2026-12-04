import { expect } from "bun:test";
import { eq, inArray } from "drizzle-orm";
import { db } from "@baiki/db";
import {
  customers,
  repairAttachments,
  repairStatusLogs,
  repairTicketItems,
  repairTickets,
  stockMovements,
} from "@baiki/db/schema";
import type { RepairDetail, TechTicket } from "@baiki/shared";
import {
  ADMIN_ORIGIN,
  bindTerminal,
  COUNTER_ORIGIN,
  Jar,
  json,
  MANAGER_EMAIL,
  MANAGER_PASSWORD,
  req,
  signIn,
  techReq,
  unlock,
} from "../../test/helpers";

export const SIG = "data:image/png;base64,iVBORw0KGgo=";
export const RUN = Date.now().toString().slice(-7);
const created: string[] = [];
let seq = 0;

export async function counterJar(pin = "3333", outlet = "KT-HQ"): Promise<Jar> {
  const jar = await bindTerminal(outlet);
  expect((await unlock(jar, pin)).status).toBe(200);
  return jar;
}

export const managerJar = () => signIn(MANAGER_EMAIL, MANAGER_PASSWORD);

export const counterCall = (jar: Jar, method: string, path: string, body?: unknown) =>
  req(method, `/api${path}`, { jar, body, origin: COUNTER_ORIGIN });

/** Creates a ticket through the counter intake route (cleaned up by `cleanupRepairs`). */
export async function makeTicket(counter: Jar, over: Record<string, unknown> = {}): Promise<RepairDetail> {
  const res = await counterCall(counter, "POST", "/repairs", {
    customer: { name: "Test Cust", phone: `0196${RUN}` },
    deviceLabel: `TESTDEV-${RUN}-${++seq}`,
    reportedIssue: "Dead screen",
    customerSignature: SIG,
    signedAt: new Date().toISOString(),
    estimatedCostSen: 15000,
    ...over,
  });
  expect(res.status).toBe(201);
  const r = await json<RepairDetail>(res);
  created.push(r.id);
  return r;
}

export async function adminStockIn(admin: Jar, outletId: string, itemId: string, quantity: number) {
  const res = await req("POST", "/api/inventory/stock-in", {
    jar: admin,
    origin: ADMIN_ORIGIN,
    body: { outletId, itemId, quantity },
  });
  expect(res.status).toBe(201);
}

export const techPath = (token: string, rest = "") => `/api/public/tech-tickets/${token}${rest}`;

export async function techUnlock(token: string, pin = "4444"): Promise<{ jar: Jar; ticket: TechTicket }> {
  const jar = new Jar();
  const res = await techReq(jar, "POST", techPath(token, "/unlock"), { pin });
  expect(res.status).toBe(200);
  return { jar, ticket: (await json<{ ticket: TechTicket }>(res)).ticket };
}

export const ticketMovements = (ticketId: string) =>
  db.select().from(stockMovements).where(eq(stockMovements.referenceId, ticketId));

export async function cleanupRepairs(): Promise<void> {
  if (created.length > 0) {
    await db.delete(stockMovements).where(inArray(stockMovements.referenceId, created));
    await db.delete(repairTicketItems).where(inArray(repairTicketItems.ticketId, created));
    await db.delete(repairAttachments).where(inArray(repairAttachments.ticketId, created));
    await db.delete(repairStatusLogs).where(inArray(repairStatusLogs.ticketId, created));
    await db.delete(repairTickets).where(inArray(repairTickets.id, created));
  }
  await db.delete(customers).where(eq(customers.phone, `60196${RUN}`));
}

export const forceStatus = (id: string, status: "CANCELLED" | "COMPLETED" | "READY") =>
  db.update(repairTickets).set({ status }).where(eq(repairTickets.id, id));
