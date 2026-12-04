import { and, asc, count, desc, eq, ilike, like, or, sql, type SQL } from "drizzle-orm";
import { db, type DbTx } from "@baiki/db";
import {
  customers,
  outlets,
  repairAttachments,
  repairStatusLogs,
  repairTicketItems,
  repairTickets,
  shopSettings,
} from "@baiki/db/schema";
import {
  normalizeMyPhone,
  type CreateRepairInput,
  type CustomerDto,
  type RepairDetail,
  type RepairListQuery,
  type RepairsPage,
} from "@baiki/shared";
import { isUniqueViolation } from "../../lib/db-errors";
import { HttpError } from "../../lib/errors";
import { escapeLike } from "../inventory/search";
import { toDetail, toListItem } from "./mapper";

export interface RepairActor {
  staffId: string;
  role: string;
  outletId: string;
}

const randomToken = () => Buffer.from(crypto.getRandomValues(new Uint8Array(24))).toString("base64url");

/** `R-YYMM-` prefix (UTC). */
export function ticketPrefix(now: Date = new Date()): string {
  const yy = String(now.getUTCFullYear() % 100).padStart(2, "0");
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `R-${yy}${mm}-`;
}

async function nextTicketNumber(tx: DbTx): Promise<string> {
  const prefix = ticketPrefix();
  // Serialise number allocation per month; released on commit.
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${prefix}))`);
  const [row] = await tx
    .select({ max: sql<string | null>`max(${repairTickets.ticketNumber})` })
    .from(repairTickets)
    .where(like(repairTickets.ticketNumber, `${prefix}%`));
  const last = row?.max ? Number.parseInt(row.max.slice(prefix.length), 10) : 0;
  return `${prefix}${String(last + 1).padStart(4, "0")}`;
}

export async function lookupCustomer(phone: string): Promise<CustomerDto | null> {
  const [c] = await db.select().from(customers).where(eq(customers.phone, phone)).limit(1);
  if (!c) return null;
  return { id: c.id, name: c.name, phone: c.phone, email: c.email, notes: c.notes };
}

export async function getRepairDetail(id: string, actor: RepairActor): Promise<RepairDetail> {
  const [row] = await db
    .select({ t: repairTickets, c: customers, outletName: outlets.name })
    .from(repairTickets)
    .innerJoin(customers, eq(customers.id, repairTickets.customerId))
    .innerJoin(outlets, eq(outlets.id, repairTickets.outletId))
    .where(eq(repairTickets.id, id))
    .limit(1);
  // Out-of-scope tickets are reported as missing to avoid leaking existence.
  if (!row || (actor.role !== "OWNER" && row.t.outletId !== actor.outletId)) {
    throw new HttpError(404, "REPAIR_NOT_FOUND", "Repair ticket not found");
  }
  const [items, attachments, logs] = await Promise.all([
    db.select().from(repairTicketItems).where(eq(repairTicketItems.ticketId, id)).orderBy(asc(repairTicketItems.createdAt)),
    db.select().from(repairAttachments).where(eq(repairAttachments.ticketId, id)).orderBy(asc(repairAttachments.createdAt)),
    db.select().from(repairStatusLogs).where(eq(repairStatusLogs.ticketId, id)).orderBy(asc(repairStatusLogs.createdAt), asc(repairStatusLogs.id)),
  ]);
  return toDetail(row.t, row.c, row.outletName, items, attachments, logs);
}

export interface CreateResult {
  repair: RepairDetail;
  created: boolean;
}

async function findByMutationId(clientMutationId: string, actor: RepairActor): Promise<RepairDetail | null> {
  const [existing] = await db
    .select({ id: repairTickets.id, outletId: repairTickets.outletId })
    .from(repairTickets)
    .where(eq(repairTickets.clientMutationId, clientMutationId))
    .limit(1);
  if (!existing) return null;
  if (existing.outletId !== actor.outletId) {
    throw new HttpError(409, "CLIENT_MUTATION_CONFLICT", "clientMutationId already used for another outlet");
  }
  return getRepairDetail(existing.id, actor);
}

async function insertRepair(tx: DbTx, actor: RepairActor, input: CreateRepairInput): Promise<string> {
  const [settings] = await tx.select({ tnc: shopSettings.tncContent }).from(shopSettings).limit(1);
  const [customer] = await tx
    .insert(customers)
    .values({ name: input.customer.name, phone: normalizeMyPhone(input.customer.phone) })
    .onConflictDoUpdate({ target: customers.phone, set: { name: input.customer.name } })
    .returning({ id: customers.id });
  if (!customer) throw new Error("customer upsert returned no row");
  const [ticket] = await tx
    .insert(repairTickets)
    .values({
      ticketNumber: await nextTicketNumber(tx),
      clientMutationId: input.clientMutationId ?? null,
      outletId: actor.outletId,
      customerId: customer.id,
      brandId: input.brandId ?? null,
      modelId: input.modelId ?? null,
      deviceLabel: input.deviceLabel,
      imeiOrSerial: input.imeiOrSerial ?? null,
      passcode: input.passcode ?? null,
      reportedIssue: input.reportedIssue,
      estimatedCostSen: input.estimatedCostSen,
      depositPaidSen: input.depositPaidSen,
      trackingToken: randomToken(),
      techToken: randomToken(),
      intakeById: actor.staffId,
      customerSignature: input.customerSignature,
      signedAt: new Date(input.signedAt),
      tncSnapshot: settings?.tnc ?? "",
    })
    .returning({ id: repairTickets.id });
  if (!ticket) throw new Error("repair insert returned no row");
  await tx.insert(repairStatusLogs).values({
    ticketId: ticket.id,
    fromStatus: null,
    toStatus: "INTAKE",
    note: "Intake",
    changedById: actor.staffId,
  });
  const keys = input.intakePhotoKeys ?? [];
  if (keys.length > 0) {
    await tx
      .insert(repairAttachments)
      .values(keys.map((objectKey) => ({ ticketId: ticket.id, stage: "INTAKE" as const, objectKey, uploadedById: actor.staffId })));
  }
  return ticket.id;
}

export async function createRepair(actor: RepairActor, input: CreateRepairInput): Promise<CreateResult> {
  if (input.clientMutationId) {
    const prior = await findByMutationId(input.clientMutationId, actor);
    if (prior) return { repair: prior, created: false };
  }
  try {
    const id = await db.transaction((tx) => insertRepair(tx, actor, input));
    return { repair: await getRepairDetail(id, actor), created: true };
  } catch (err) {
    // Concurrent replay of the same clientMutationId lost the race on the unique index.
    if (input.clientMutationId && isUniqueViolation(err, "repair_tickets_client_mutation_id_unique")) {
      const prior = await findByMutationId(input.clientMutationId, actor);
      if (prior) return { repair: prior, created: false };
    }
    throw err;
  }
}

function searchCondition(search: string): SQL {
  const pat = `%${escapeLike(search)}%`;
  const conds: (SQL | undefined)[] = [
    ilike(repairTickets.ticketNumber, pat),
    ilike(customers.name, pat),
    ilike(customers.phone, pat),
    ilike(repairTickets.deviceLabel, pat),
    ilike(repairTickets.imeiOrSerial, pat),
  ];
  const digits = search.replace(/\D/g, "");
  if (digits.length >= 3) conds.push(ilike(customers.phone, `%${normalizeMyPhone(digits)}%`));
  const cond = or(...conds);
  if (!cond) throw new Error("search condition unexpectedly empty");
  return cond;
}

export async function listRepairs(actor: RepairActor, q: RepairListQuery): Promise<RepairsPage> {
  if (actor.role !== "OWNER" && q.outletId && q.outletId !== actor.outletId) {
    throw new HttpError(403, "OUTLET_FORBIDDEN", "Outlet is outside your scope");
  }
  const outletId = actor.role === "OWNER" ? q.outletId : actor.outletId;
  const conds: (SQL | undefined)[] = [];
  if (outletId) conds.push(eq(repairTickets.outletId, outletId));
  if (q.status) conds.push(eq(repairTickets.status, q.status));
  if (q.search) conds.push(searchCondition(q.search));
  const where = and(...conds);
  const base = db
    .select({ n: count() })
    .from(repairTickets)
    .innerJoin(customers, eq(customers.id, repairTickets.customerId));
  const [totalRow] = await base.where(where);
  const rows = await db
    .select({ t: repairTickets, c: customers, outletName: outlets.name })
    .from(repairTickets)
    .innerJoin(customers, eq(customers.id, repairTickets.customerId))
    .innerJoin(outlets, eq(outlets.id, repairTickets.outletId))
    .where(where)
    .orderBy(desc(repairTickets.createdAt), desc(repairTickets.id))
    .limit(q.pageSize)
    .offset((q.page - 1) * q.pageSize);
  return {
    items: rows.map((r) => toListItem(r.t, r.c, r.outletName)),
    page: q.page,
    pageSize: q.pageSize,
    total: totalRow?.n ?? 0,
  };
}
