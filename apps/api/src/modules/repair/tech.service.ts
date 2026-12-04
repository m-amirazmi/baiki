import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "@baiki/db";
import { catalogItems, outletStock, outlets, repairTickets } from "@baiki/db/schema";
import {
  CLOSED_STATUSES,
  TECH_ROLES,
  type CounterStaffDto,
  type TechCatalogQuery,
  type TechCatalogResult,
  type TechTicket,
  type UserRole,
} from "@baiki/shared";
import { readCookie, TECH_COOKIE, TECH_MAX_AGE, techCookiePath, techPayloadSchema, type TechPayload } from "../../lib/cookies";
import { HttpError } from "../../lib/errors";
import { verifyPin } from "../../lib/pin";
import { pinRateLimiter, techIpRateLimiter } from "../../lib/rate-limit";
import { searchCondition } from "../inventory/search";
import { loadParts } from "./parts";
import { toTechTicket } from "./tech-mapper";
import type { WorkbenchActor } from "./workbench.service";

type Ticket = typeof repairTickets.$inferSelect;

export interface TechSession {
  ticket: Ticket;
  staff: CounterStaffDto;
  actor: WorkbenchActor;
}

export async function findByTechToken(techToken: string): Promise<Ticket> {
  const [t] = await db.select().from(repairTickets).where(eq(repairTickets.techToken, techToken)).limit(1);
  if (!t) throw new HttpError(404, "TECH_TICKET_NOT_FOUND", "Ticket not found");
  return t;
}

const isClosed = (t: Ticket) => CLOSED_STATUSES.includes(t.status) || t.saleId !== null;

interface Candidate extends Record<string, unknown> {
  id: string;
  name: string;
  role: UserRole;
  outlet_id: string | null;
  pin_hash: string;
}

export async function unlockTech(
  techToken: string,
  pin: string,
  ip: string,
): Promise<{ ticket: Ticket; staff: CounterStaffDto; payload: TechPayload }> {
  const ticket = await findByTechToken(techToken);
  if (isClosed(ticket)) throw new HttpError(409, "TICKET_CLOSED", "Ticket is closed");
  const tokenKey = `pin:tech:${techToken}`;
  const ipKey = `pin:tech-ip:${ip}`;
  const byToken = pinRateLimiter.consume(tokenKey);
  if (!byToken.allowed) throw locked(byToken.retryAfterSeconds);
  const byIp = techIpRateLimiter.consume(ipKey);
  if (!byIp.allowed) throw locked(byIp.retryAfterSeconds);
  const candidates = await db.execute<Candidate>(sql`
    SELECT id, name, role, outlet_id, pin_hash FROM users
    WHERE status = 'ACTIVE' AND pin_hash IS NOT NULL
      AND (role = 'OWNER' OR (role IN ('OUTLET_MANAGER', 'TECHNICIAN') AND outlet_id = ${ticket.outletId}))
    ORDER BY (role = 'OWNER'), id
  `);
  let match: Candidate | null = null;
  for (const c of candidates) {
    if (await verifyPin(pin, c.pin_hash)) {
      match = c;
      break;
    }
  }
  if (candidates.length === 0) await verifyPin(pin, null);
  if (!match) {
    throw new HttpError(401, "INVALID_PIN", "Invalid PIN", { remainingAttempts: byToken.remainingAttempts });
  }
  pinRateLimiter.succeed(tokenKey, byToken.attemptId);
  techIpRateLimiter.succeed(ipKey, byIp.attemptId);
  return {
    ticket,
    staff: { id: match.id, name: match.name, role: match.role, outletId: match.outlet_id },
    payload: { v: 1, ticketId: ticket.id, staffId: match.id, issuedAt: new Date().toISOString() },
  };
}

const locked = (retryAfterSeconds: number) =>
  new HttpError(429, "PIN_LOCKED", "Too many wrong PINs. Try again later.", { retryAfterSeconds });

export const techExpiresAt = (issuedAt: string): string =>
  new Date(Date.parse(issuedAt) + TECH_MAX_AGE * 1000).toISOString();

export async function resolveTechSession(
  techToken: string,
  rawCookie: unknown,
  now: number = Date.now(),
): Promise<TechSession> {
  const ticket = await findByTechToken(techToken);
  const clear = rawCookie === undefined ? [] : [{ name: TECH_COOKIE, path: techCookiePath(techToken), sameSite: "Strict" as const }];
  const lockedErr = () => new HttpError(401, "TECH_LOCKED", "Workbench is locked", {}, clear);
  const payload = readCookie(techPayloadSchema, rawCookie);
  if (!payload || payload.ticketId !== ticket.id) throw lockedErr();
  const issued = Date.parse(payload.issuedAt);
  if (Number.isNaN(issued) || now - issued > TECH_MAX_AGE * 1000) throw lockedErr();
  const rows = await db.execute<{ id: string; name: string; role: UserRole; outlet_id: string | null; status: string }>(sql`
    SELECT id, name, role, outlet_id, status FROM users WHERE id = ${payload.staffId} LIMIT 1
  `);
  const u = rows[0];
  if (!u || u.status !== "ACTIVE" || !TECH_ROLES.includes(u.role)) throw lockedErr();
  if (u.role !== "OWNER" && u.outlet_id !== ticket.outletId) throw lockedErr();
  return {
    ticket,
    staff: { id: u.id, name: u.name, role: u.role, outletId: u.outlet_id },
    actor: { staffId: u.id, role: u.role, channel: "TECH", outletScope: ticket.outletId },
  };
}

export async function getTechTicket(ticketId: string, role: UserRole): Promise<TechTicket> {
  const [row] = await db
    .select({ t: repairTickets, outletName: outlets.name })
    .from(repairTickets)
    .innerJoin(outlets, eq(outlets.id, repairTickets.outletId))
    .where(eq(repairTickets.id, ticketId))
    .limit(1);
  if (!row) throw new HttpError(404, "TECH_TICKET_NOT_FOUND", "Ticket not found");
  return toTechTicket({ ...row, role, ...(await loadParts(ticketId)) });
}

export async function searchTechCatalog(outletId: string, q: TechCatalogQuery): Promise<TechCatalogResult> {
  const conds = [
    eq(catalogItems.isActive, true),
    eq(catalogItems.isSerialized, false),
    q.itemType ? eq(catalogItems.itemType, q.itemType) : sql`${catalogItems.itemType} IN ('PART', 'SERVICE')`,
    q.search ? searchCondition(q.search) : undefined,
  ];
  const rows = await db
    .select({
      id: catalogItems.id,
      sku: catalogItems.sku,
      name: catalogItems.name,
      itemType: catalogItems.itemType,
      sellingPriceSen: catalogItems.sellingPriceSen,
      trackStock: catalogItems.trackStock,
      qty: outletStock.quantity,
    })
    .from(catalogItems)
    .leftJoin(outletStock, and(eq(outletStock.itemId, catalogItems.id), eq(outletStock.outletId, outletId)))
    .where(and(...conds))
    .orderBy(asc(catalogItems.name))
    .limit(20);
  return {
    items: rows.map(({ qty, ...r }) => ({ ...r, quantityAtOutlet: r.trackStock ? (qty ?? 0) : null })),
  };
}
