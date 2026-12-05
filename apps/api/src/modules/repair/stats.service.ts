import { and, count, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { db } from "@baiki/db";
import { brands, models, repairTicketIssues, repairTickets } from "@baiki/db/schema";
import type { RepairStats } from "@baiki/shared";

const FIXED = sql<number>`count(*) filter (where ${repairTickets.status} in ('READY', 'COMPLETED'))`.mapWith(Number);

interface Tally {
  total: number;
  fixed: number;
}
const add = (map: Map<string, Tally>, key: string, total: number, fixed: number) => {
  const prev = map.get(key) ?? { total: 0, fixed: 0 };
  map.set(key, { total: prev.total + total, fixed: prev.fixed + fixed });
};
/** Key of the largest count, ties broken by name so the result is stable. */
function top(counts: Map<string, number>, nameOf: (id: string) => string | undefined): string | null {
  let best: { id: string; n: number } | null = null;
  for (const [id, n] of counts) {
    if (!best || n > best.n || (n === best.n && (nameOf(id) ?? "") < (nameOf(best.id) ?? ""))) best = { id, n };
  }
  return best ? (nameOf(best.id) ?? null) : null;
}

/** Repair counts of one outlet per category, brand and model, with the most repaired model and most common issue. */
export async function repairStatsForOutlet(outletId: string): Promise<RepairStats> {
  const rows = await db
    .select({
      categoryId: brands.categoryId,
      brandId: brands.id,
      modelId: repairTickets.modelId,
      total: count(),
      fixed: FIXED,
    })
    .from(repairTickets)
    .innerJoin(brands, eq(brands.id, repairTickets.brandId))
    .where(eq(repairTickets.outletId, outletId))
    .groupBy(brands.categoryId, brands.id, repairTickets.modelId);

  const modelIds = [...new Set(rows.flatMap((r) => (r.modelId ? [r.modelId] : [])))];
  const modelNames = new Map(
    modelIds.length === 0
      ? []
      : (await db.select({ id: models.id, name: models.name }).from(models).where(inArray(models.id, modelIds))).map((m) => [m.id, m.name]),
  );

  const cats = new Map<string, Tally>();
  const brandTally = new Map<string, Tally>();
  const modelTally = new Map<string, Tally>();
  const modelsByCat = new Map<string, Map<string, number>>();
  const modelsByBrand = new Map<string, Map<string, number>>();
  for (const r of rows) {
    add(cats, r.categoryId, r.total, r.fixed);
    add(brandTally, r.brandId, r.total, r.fixed);
    if (!r.modelId) continue;
    add(modelTally, r.modelId, r.total, r.fixed);
    for (const [group, key] of [[modelsByCat, r.categoryId], [modelsByBrand, r.brandId]] as const) {
      const m = group.get(key) ?? new Map<string, number>();
      m.set(r.modelId, (m.get(r.modelId) ?? 0) + r.total);
      group.set(key, m);
    }
  }

  const issueRows = await db
    .select({ modelId: repairTickets.modelId, name: repairTicketIssues.name, n: count() })
    .from(repairTicketIssues)
    .innerJoin(repairTickets, eq(repairTickets.id, repairTicketIssues.ticketId))
    .where(and(eq(repairTickets.outletId, outletId), isNotNull(repairTickets.modelId)))
    .groupBy(repairTickets.modelId, repairTicketIssues.name);
  const issuesByModel = new Map<string, Map<string, number>>();
  for (const r of issueRows) {
    if (!r.modelId) continue;
    const m = issuesByModel.get(r.modelId) ?? new Map<string, number>();
    m.set(r.name, r.n);
    issuesByModel.set(r.modelId, m);
  }

  const modelName = (id: string) => modelNames.get(id);
  return {
    categories: Object.fromEntries(
      [...cats].map(([id, t]) => [id, { ...t, topModelName: top(modelsByCat.get(id) ?? new Map(), modelName) }]),
    ),
    brands: Object.fromEntries(
      [...brandTally].map(([id, t]) => [id, { ...t, topModelName: top(modelsByBrand.get(id) ?? new Map(), modelName) }]),
    ),
    models: Object.fromEntries(
      [...modelTally].map(([id, t]) => [id, { ...t, topIssueName: top(issuesByModel.get(id) ?? new Map(), (n) => n) }]),
    ),
  };
}
