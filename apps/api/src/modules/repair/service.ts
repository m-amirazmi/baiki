import { and, asc, count, desc, eq, ilike, inArray, or, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db, type DbTx } from "@baiki/db";
import {
  brands,
  customers,
  outlets,
  repairAttachments,
  repairIssueCategories,
  repairIssues,
  repairStatusLogs,
  repairTicketIssues,
  repairTickets,
  shopSettings,
  users,
} from "@baiki/db/schema";
import {
  generateRepairToken,
  normalizeMyPhone,
  OPEN_REPAIR_STATUSES,
  TRACKING_TOKEN_CONFLICT,
  type CounterTechnicianDto,
  type CreateRepairInput,
  type CustomerLookupResult,
  type RepairDetail,
  type RepairListQuery,
  type RepairsPage,
} from "@baiki/shared";
import { isUniqueViolation } from "../../lib/db-errors";
import { HttpError } from "../../lib/errors";
import { monthPrefix, nextSequenceNumber } from "../../lib/sequence";
import { escapeLike } from "../inventory/search";
import { customerStats, knownDevicesFor, purchaseRowsFor, ticketRowsFor, ticketSummariesFor } from "./customer-lookup";
import { toDetail, toListItem } from "./mapper";
import { loadParts } from "./parts";
import { assertReworkEligible, repairWarrantyDays } from "./rework";

export interface RepairActor {
  staffId: string;
  role: string;
  outletId: string;
}

/** `R-YYMM-` prefix (UTC). */
export const ticketPrefix = (now: Date = new Date()): string => monthPrefix("R", now);

const nextTicketNumber = (tx: DbTx): Promise<string> =>
  nextSequenceNumber(tx, repairTickets.ticketNumber, repairTickets, ticketPrefix());

const EMPTY_LOOKUP: Omit<CustomerLookupResult, "customer"> = {
  devices: [],
  openTickets: [],
  history: [],
  stats: { visits: 0, totalSpentSen: 0 },
};

/** Everything the counter shows for a phone number, across all outlets. Never money per ticket or cost prices. */
export async function lookupCustomer(phone: string, now: Date = new Date()): Promise<CustomerLookupResult> {
  const [c] = await db.select().from(customers).where(eq(customers.phone, phone)).limit(1);
  if (!c) return { customer: null, ...EMPTY_LOOKUP };
  const [tickets, purchases, stats, warrantyDays] = await Promise.all([
    ticketRowsFor(c.id),
    purchaseRowsFor(c.id),
    customerStats(c.id),
    repairWarrantyDays(),
  ]);
  return {
    customer: { id: c.id, name: c.name, phone: c.phone, email: c.email, notes: c.notes },
    devices: knownDevicesFor(tickets, purchases, warrantyDays, now),
    ...ticketSummariesFor(tickets),
    stats,
  };
}

const reworkSource = alias(repairTickets, "rework_source");
const reworkRef = { id: reworkSource.id, ticketNumber: reworkSource.ticketNumber };

/** Ticket, customer, outlet name and the rework source (if any), ready for the mappers. */
const ticketRows = () =>
  db
    .select({ t: repairTickets, c: customers, outletName: outlets.name, reworkOf: reworkRef })
    .from(repairTickets)
    .innerJoin(customers, eq(customers.id, repairTickets.customerId))
    .innerJoin(outlets, eq(outlets.id, repairTickets.outletId))
    .leftJoin(reworkSource, eq(reworkSource.id, repairTickets.reworkOfTicketId));

export async function getRepairDetail(id: string, actor: RepairActor): Promise<RepairDetail> {
  const [row] = await ticketRows().where(eq(repairTickets.id, id)).limit(1);
  // Out-of-scope tickets are reported as missing to avoid leaking existence.
  if (!row || (actor.role !== "OWNER" && row.t.outletId !== actor.outletId)) {
    throw new HttpError(404, "REPAIR_NOT_FOUND", "Repair ticket not found");
  }
  const { items, attachments, logs, urls, issues } = await loadParts(id);
  return toDetail(row.t, row.c, row.outletName, row.reworkOf, items, attachments, logs, urls, issues);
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

async function assertAssignableTech(tx: DbTx, techId: string, outletId: string): Promise<void> {
  const [tech] = await tx
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.id, techId), eq(users.outletId, outletId), eq(users.status, "ACTIVE"), eq(users.role, "TECHNICIAN")))
    .limit(1);
  if (!tech) throw new HttpError(400, "INVALID_TECHNICIAN", "Technician must be an active technician of this outlet");
}

export async function listOutletTechnicians(outletId: string): Promise<CounterTechnicianDto[]> {
  return db
    .select({ id: users.id, name: users.name, role: users.role, phone: users.phone })
    .from(users)
    .where(and(eq(users.outletId, outletId), eq(users.status, "ACTIVE"), eq(users.role, "TECHNICIAN")))
    .orderBy(users.name);
}

/**
 * Freezes the picked predefined issues onto the ticket. Each must apply to the device's category (via its brand).
 * Inactive issues are accepted so an intake queued offline before a deactivation still syncs.
 */
async function insertTicketIssues(tx: DbTx, ticketId: string, brandId: string | null, issueIds: string[]): Promise<void> {
  const ids = [...new Set(issueIds)];
  if (ids.length === 0) return;
  const mismatch = () => new HttpError(400, "ISSUE_CATEGORY_MISMATCH", "Repair issues must belong to the device category");
  if (!brandId) throw mismatch();
  const [brand] = await tx.select({ categoryId: brands.categoryId }).from(brands).where(eq(brands.id, brandId)).limit(1);
  if (!brand) throw mismatch();
  const rows = await tx
    .select({ id: repairIssues.id, slug: repairIssues.slug, name: repairIssues.name })
    .from(repairIssues)
    .innerJoin(repairIssueCategories, eq(repairIssueCategories.issueId, repairIssues.id))
    .where(and(inArray(repairIssues.id, ids), eq(repairIssueCategories.categoryId, brand.categoryId)))
    .orderBy(asc(repairIssues.sortOrder), asc(repairIssues.name));
  if (rows.length !== ids.length) throw mismatch();
  await tx.insert(repairTicketIssues).values(rows.map((r) => ({ ticketId, issueId: r.id, slug: r.slug, name: r.name })));
}

async function insertRepair(tx: DbTx, actor: RepairActor, input: CreateRepairInput): Promise<string> {
  if (input.assignedTechId) await assertAssignableTech(tx, input.assignedTechId, actor.outletId);
  const [settings] = await tx.select({ tnc: shopSettings.tncContent }).from(shopSettings).limit(1);
  const [customer] = await tx
    .insert(customers)
    .values({ name: input.customer.name, phone: normalizeMyPhone(input.customer.phone) })
    .onConflictDoUpdate({ target: customers.phone, set: { name: input.customer.name } })
    .returning({ id: customers.id });
  if (!customer) throw new Error("customer upsert returned no row");
  const signedAt = new Date(input.signedAt);
  if (input.reworkOfTicketId) await assertReworkEligible(tx, input.reworkOfTicketId, customer.id, signedAt);
  const [ticket] = await tx
    .insert(repairTickets)
    .values({
      ticketNumber: await nextTicketNumber(tx),
      clientMutationId: input.clientMutationId ?? null,
      outletId: actor.outletId,
      customerId: customer.id,
      brandId: input.brandId ?? null,
      modelId: input.modelId ?? null,
      assignedTechId: input.assignedTechId ?? null,
      reworkOfTicketId: input.reworkOfTicketId ?? null,
      deviceLabel: input.deviceLabel,
      imeiOrSerial: input.imeiOrSerial ?? null,
      passcode: input.passcode ?? null,
      reportedIssue: input.reportedIssue,
      estimatedCostSen: input.estimatedCostSen,
      depositPaidSen: input.depositPaidSen,
      trackingToken: input.trackingToken ?? generateRepairToken(),
      techToken: generateRepairToken(),
      intakeById: actor.staffId,
      customerSignature: input.customerSignature,
      signedAt,
      tncSnapshot: settings?.tnc ?? "",
    })
    .returning({ id: repairTickets.id });
  if (!ticket) throw new Error("repair insert returned no row");
  await insertTicketIssues(tx, ticket.id, input.brandId ?? null, input.issueIds);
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

/** Server-generated tracking tokens that race on the unique index are retried once with a fresh token. */
async function insertWithServerTokenRetry(actor: RepairActor, input: CreateRepairInput): Promise<string> {
  try {
    return await db.transaction((tx) => insertRepair(tx, actor, input));
  } catch (err) {
    if (input.trackingToken || !isUniqueViolation(err, "repair_tickets_tracking_token_unique")) throw err;
    return db.transaction((tx) => insertRepair(tx, actor, input));
  }
}

export async function createRepair(actor: RepairActor, input: CreateRepairInput): Promise<CreateResult> {
  if (input.clientMutationId) {
    const prior = await findByMutationId(input.clientMutationId, actor);
    if (prior) return { repair: prior, created: false };
  }
  try {
    const id = await insertWithServerTokenRetry(actor, input);
    return { repair: await getRepairDetail(id, actor), created: true };
  } catch (err) {
    const mutationRace = isUniqueViolation(err, "repair_tickets_client_mutation_id_unique");
    const tokenRace = isUniqueViolation(err, "repair_tickets_tracking_token_unique");
    if (mutationRace || tokenRace) {
      // A concurrent replay of the same clientMutationId won the race: return its ticket.
      if (input.clientMutationId) {
        const prior = await findByMutationId(input.clientMutationId, actor);
        if (prior) return { repair: prior, created: false };
      }
      if (tokenRace && input.trackingToken) {
        throw new HttpError(409, TRACKING_TOKEN_CONFLICT, "Tracking token already in use");
      }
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
  if (q.open) conds.push(inArray(repairTickets.status, OPEN_REPAIR_STATUSES));
  if (q.search) conds.push(searchCondition(q.search));
  const where = and(...conds);
  const base = db
    .select({ n: count() })
    .from(repairTickets)
    .innerJoin(customers, eq(customers.id, repairTickets.customerId));
  const [totalRow] = await base.where(where);
  const rows = await ticketRows()
    .where(where)
    .orderBy(desc(repairTickets.createdAt), desc(repairTickets.id))
    .limit(q.pageSize)
    .offset((q.page - 1) * q.pageSize);
  return {
    items: rows.map((r) => toListItem(r.t, r.c, r.outletName, r.reworkOf)),
    page: q.page,
    pageSize: q.pageSize,
    total: totalRow?.n ?? 0,
  };
}
