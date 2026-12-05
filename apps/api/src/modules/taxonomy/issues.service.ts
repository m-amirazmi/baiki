import { asc, eq, inArray } from "drizzle-orm";
import { db, type DbTx } from "@baiki/db";
import { categories, repairIssueCategories, repairIssues } from "@baiki/db/schema";
import type { CreateRepairIssueInput, RepairIssueDto, UpdateRepairIssueInput } from "@baiki/shared";
import { isUniqueViolation } from "../../lib/db-errors";
import { HttpError } from "../../lib/errors";

const slugTaken = () => new HttpError(409, "ISSUE_SLUG_TAKEN", "Another repair issue already uses this slug");

/** All repair issues (active and inactive) with the categories each applies to. */
export async function listRepairIssues(): Promise<RepairIssueDto[]> {
  const rows = await db.select().from(repairIssues).orderBy(asc(repairIssues.sortOrder), asc(repairIssues.name));
  const links = await db.select().from(repairIssueCategories);
  return rows.map((r) => ({ ...r, categoryIds: links.filter((l) => l.issueId === r.id).map((l) => l.categoryId) }));
}

async function getIssue(id: string): Promise<RepairIssueDto> {
  const issue = (await listRepairIssues()).find((i) => i.id === id);
  if (!issue) throw new HttpError(404, "ISSUE_NOT_FOUND", "Repair issue not found");
  return issue;
}

async function replaceLinks(tx: DbTx, issueId: string, categoryIds: string[]): Promise<void> {
  const unique = [...new Set(categoryIds)];
  if (unique.length > 0) {
    const found = await tx.select({ id: categories.id }).from(categories).where(inArray(categories.id, unique));
    if (found.length !== unique.length) throw new HttpError(400, "UNKNOWN_CATEGORY", "One or more categories do not exist");
  }
  await tx.delete(repairIssueCategories).where(eq(repairIssueCategories.issueId, issueId));
  if (unique.length > 0) await tx.insert(repairIssueCategories).values(unique.map((categoryId) => ({ issueId, categoryId })));
}

async function guardSlug<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (isUniqueViolation(e, "repair_issues_slug_unique")) throw slugTaken();
    throw e;
  }
}

export async function createRepairIssue(input: CreateRepairIssueInput): Promise<RepairIssueDto> {
  const id = await guardSlug(() =>
    db.transaction(async (tx) => {
      const [row] = await tx
        .insert(repairIssues)
        .values({ slug: input.slug, name: input.name, sortOrder: input.sortOrder ?? 0, isActive: input.isActive ?? true })
        .returning({ id: repairIssues.id });
      if (!row) throw new Error("repair issue insert returned no row");
      await replaceLinks(tx, row.id, input.categoryIds);
      return row.id;
    }),
  );
  return getIssue(id);
}

export async function updateRepairIssue(id: string, input: UpdateRepairIssueInput): Promise<RepairIssueDto> {
  await getIssue(id);
  await guardSlug(() =>
    db.transaction(async (tx) => {
      const { categoryIds, ...fields } = input;
      const set = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined));
      if (Object.keys(set).length > 0) await tx.update(repairIssues).set(set).where(eq(repairIssues.id, id));
      if (categoryIds !== undefined) await replaceLinks(tx, id, categoryIds);
    }),
  );
  return getIssue(id);
}
