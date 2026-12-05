import { and, asc, count, desc, eq, exists, gte, ilike, lt, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@baiki/db";
import {
  customers,
  outlets,
  repairTickets,
  saleItems,
  sales,
  serializedUnits,
  shopSettings,
  users,
} from "@baiki/db/schema";
import { normalizeMyPhone, type SaleDetail, type SaleLine, type SalesListQuery, type SalesPage } from "@baiki/shared";
import { HttpError } from "../../lib/errors";
import { escapeLike } from "../inventory/search";
import { toDetail, toListItem, toShop, type CustomerRef } from "./mapper";

export interface SalesActor {
  staffId: string;
  role: string;
  outletId: string;
}

const notFound = () => new HttpError(404, "SALE_NOT_FOUND", "Sale not found");
/** Out-of-scope sales are reported as missing to avoid leaking existence. */
export const inScope = (actor: SalesActor, saleOutletId: string) =>
  actor.role === "OWNER" || saleOutletId === actor.outletId;

const toCustomer = (c: { id: string | null; name: string | null; phone: string | null }): CustomerRef | null =>
  c.id && c.name !== null && c.phone !== null ? { id: c.id, name: c.name, phone: c.phone } : null;

function searchCondition(search: string): SQL {
  const pat = `%${escapeLike(search)}%`;
  const ticketHit = exists(
    db
      .select({ x: sql`1` })
      .from(saleItems)
      .innerJoin(repairTickets, eq(repairTickets.id, saleItems.repairTicketId))
      .where(and(eq(saleItems.saleId, sales.id), ilike(repairTickets.ticketNumber, pat))),
  );
  const unitHit = exists(
    db
      .select({ x: sql`1` })
      .from(saleItems)
      .innerJoin(serializedUnits, eq(serializedUnits.id, saleItems.serializedUnitId))
      .where(and(eq(saleItems.saleId, sales.id), ilike(serializedUnits.imeiOrSerial, pat))),
  );
  const conds: (SQL | undefined)[] = [
    ilike(sales.receiptNumber, pat),
    ilike(customers.name, pat),
    ilike(customers.phone, pat),
    ticketHit,
    unitHit,
  ];
  const digits = search.replace(/\D/g, "");
  if (digits.length >= 3) conds.push(ilike(customers.phone, `%${normalizeMyPhone(digits)}%`));
  const cond = or(...conds);
  if (!cond) throw new Error("search condition unexpectedly empty");
  return cond;
}

export async function listSales(actor: SalesActor, q: SalesListQuery): Promise<SalesPage> {
  if (actor.role !== "OWNER" && q.outletId && q.outletId !== actor.outletId) {
    throw new HttpError(403, "OUTLET_FORBIDDEN", "Outlet is outside your scope");
  }
  const outletId = actor.role === "OWNER" ? q.outletId : actor.outletId;
  const conds: (SQL | undefined)[] = [];
  if (outletId) conds.push(eq(sales.outletId, outletId));
  if (q.status) conds.push(eq(sales.status, q.status));
  if (q.from) conds.push(gte(sales.createdAt, new Date(q.from)));
  if (q.to) conds.push(lt(sales.createdAt, new Date(q.to)));
  if (q.search) conds.push(searchCondition(q.search));
  const where = and(...conds);
  const [totalRow] = await db
    .select({ n: count() })
    .from(sales)
    .leftJoin(customers, eq(customers.id, sales.customerId))
    .where(where);
  const lineCount = sql<number>`(select count(*)::int from ${saleItems} where ${saleItems.saleId} = ${sales.id})`;
  const rows = await db
    .select({ s: sales, o: outlets, c: customers, cashier: users.name, lineCount })
    .from(sales)
    .innerJoin(outlets, eq(outlets.id, sales.outletId))
    .innerJoin(users, eq(users.id, sales.cashierId))
    .leftJoin(customers, eq(customers.id, sales.customerId))
    .where(where)
    .orderBy(desc(sales.createdAt), desc(sales.id))
    .limit(q.pageSize)
    .offset((q.page - 1) * q.pageSize);
  return {
    items: rows.map((r) => toListItem(r.s, r.o, toCustomer({ id: r.c?.id ?? null, name: r.c?.name ?? null, phone: r.c?.phone ?? null }), r.cashier, r.lineCount)),
    page: q.page,
    pageSize: q.pageSize,
    total: totalRow?.n ?? 0,
  };
}

async function loadLines(saleId: string): Promise<SaleLine[]> {
  return db
    .select({
      id: saleItems.id,
      lineType: saleItems.lineType,
      itemId: saleItems.itemId,
      repairTicketId: saleItems.repairTicketId,
      ticketNumber: repairTickets.ticketNumber,
      serializedUnitId: saleItems.serializedUnitId,
      imeiOrSerial: serializedUnits.imeiOrSerial,
      description: saleItems.description,
      quantity: saleItems.quantity,
      unitPriceSen: saleItems.unitPriceSen,
      lineTotalSen: saleItems.lineTotalSen,
    })
    .from(saleItems)
    .leftJoin(repairTickets, eq(repairTickets.id, saleItems.repairTicketId))
    .leftJoin(serializedUnits, eq(serializedUnits.id, saleItems.serializedUnitId))
    .where(eq(saleItems.saleId, saleId))
    .orderBy(asc(saleItems.id));
}

/** Detail without scope checks; callers must already have authorised access to the sale. */
export async function loadSaleDetail(id: string): Promise<SaleDetail> {
  const discountApprover = alias(users, "discount_approver");
  const voidApprover = alias(users, "void_approver");
  const [row] = await db
    .select({
      s: sales,
      o: outlets,
      c: customers,
      cashier: users.name,
      dName: discountApprover.name,
      vName: voidApprover.name,
    })
    .from(sales)
    .innerJoin(outlets, eq(outlets.id, sales.outletId))
    .innerJoin(users, eq(users.id, sales.cashierId))
    .leftJoin(customers, eq(customers.id, sales.customerId))
    .leftJoin(discountApprover, eq(discountApprover.id, sales.discountApprovedById))
    .leftJoin(voidApprover, eq(voidApprover.id, sales.voidApprovedById))
    .where(eq(sales.id, id))
    .limit(1);
  if (!row) throw notFound();
  const [lines, [shop]] = await Promise.all([loadLines(id), db.select().from(shopSettings).limit(1)]);
  return toDetail(row.s, {
    outlet: row.o,
    customer: toCustomer({ id: row.c?.id ?? null, name: row.c?.name ?? null, phone: row.c?.phone ?? null }),
    cashierName: row.cashier,
    discountApproverName: row.dName,
    voidApproverName: row.vName,
    lines,
    shop: toShop(shop),
  });
}

export async function getSaleDetail(id: string, actor: SalesActor): Promise<SaleDetail> {
  const [head] = await db.select({ outletId: sales.outletId }).from(sales).where(eq(sales.id, id)).limit(1);
  if (!head || !inScope(actor, head.outletId)) throw notFound();
  return loadSaleDetail(id);
}
