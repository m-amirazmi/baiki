import { and, eq, inArray } from "drizzle-orm";
import { db } from "@baiki/db";
import { brands, categories, categoryScopes, models, repairIssueCategories, repairIssues } from "@baiki/db/schema";
import type {
  CategoryTree,
  CreateBrandInput,
  CreateCategoryInput,
  CreateModelInput,
  TaxonomyScope,
  UpdateBrandInput,
  UpdateCategoryInput,
  UpdateModelInput,
} from "@baiki/shared";
import { isUniqueViolation } from "../../lib/db-errors";
import { HttpError } from "../../lib/errors";
import { buildTree } from "./tree";

const notFound = (what: string) => new HttpError(404, `${what}_NOT_FOUND`, `${what.toLowerCase()} not found`);

async function guardUnique<T>(fn: () => Promise<T>, code: string, message: string): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (isUniqueViolation(e)) throw new HttpError(409, code, message);
    throw e;
  }
}

/** Defined-only subset, so omitted fields are left untouched. */
function defined<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}

async function loadTree(opts: { scope?: TaxonomyScope; activeOnly: boolean }): Promise<CategoryTree[]> {
  let cats = await db
    .select()
    .from(categories)
    .where(opts.activeOnly ? eq(categories.isActive, true) : undefined);
  const scopeRows = await db.select().from(categoryScopes);
  if (opts.scope) {
    const allowed = new Set(scopeRows.filter((s) => s.scope === opts.scope).map((s) => s.categoryId));
    cats = cats.filter((c) => allowed.has(c.id));
  }
  const ids = cats.map((c) => c.id);
  if (ids.length === 0) return [];
  const brandRows = await db
    .select()
    .from(brands)
    .where(opts.activeOnly ? and(inArray(brands.categoryId, ids), eq(brands.isActive, true)) : inArray(brands.categoryId, ids));
  const brandIds = brandRows.map((b) => b.id);
  const modelRows =
    brandIds.length === 0
      ? []
      : await db
          .select()
          .from(models)
          .where(opts.activeOnly ? and(inArray(models.brandId, brandIds), eq(models.isActive, true)) : inArray(models.brandId, brandIds));
  const issueRows = await db
    .select()
    .from(repairIssues)
    .where(opts.activeOnly ? eq(repairIssues.isActive, true) : undefined);
  const issueLinks = await db.select().from(repairIssueCategories).where(inArray(repairIssueCategories.categoryId, ids));
  return buildTree(cats, scopeRows, brandRows, modelRows, issueRows, issueLinks);
}

export const listCategoryTree = (scope: TaxonomyScope) => loadTree({ scope, activeOnly: true });
export const listAdminCategoryTree = () => loadTree({ activeOnly: false });

async function treeNode(id: string): Promise<CategoryTree> {
  const node = (await loadTree({ activeOnly: false })).find((c) => c.id === id);
  if (!node) throw notFound("CATEGORY");
  return node;
}

export async function createCategory(input: CreateCategoryInput): Promise<CategoryTree> {
  const id = await guardUnique(
    () =>
      db.transaction(async (tx) => {
        const [row] = await tx
          .insert(categories)
          .values({
            name: input.name,
            slug: input.slug,
            imageKey: input.imageKey ?? null,
            sortOrder: input.sortOrder ?? 0,
            isActive: input.isActive ?? true,
          })
          .returning({ id: categories.id });
        if (!row) throw new HttpError(400, "CATEGORY_CREATE_FAILED", "Could not create category");
        await tx
          .insert(categoryScopes)
          .values([...new Set(input.scopes)].map((scope) => ({ categoryId: row.id, scope })));
        return row.id;
      }),
    "CATEGORY_SLUG_TAKEN",
    "Category slug already exists",
  );
  return treeNode(id);
}

export async function updateCategory(id: string, input: UpdateCategoryInput): Promise<CategoryTree> {
  await guardUnique(
    () =>
      db.transaction(async (tx) => {
        const { scopes, ...rest } = input;
        const patch = defined(rest);
        const [row] =
          Object.keys(patch).length > 0
            ? await tx.update(categories).set(patch).where(eq(categories.id, id)).returning({ id: categories.id })
            : await tx.select({ id: categories.id }).from(categories).where(eq(categories.id, id));
        if (!row) throw notFound("CATEGORY");
        if (scopes) {
          await tx.delete(categoryScopes).where(eq(categoryScopes.categoryId, id));
          await tx.insert(categoryScopes).values([...new Set(scopes)].map((scope) => ({ categoryId: id, scope })));
        }
      }),
    "CATEGORY_SLUG_TAKEN",
    "Category slug already exists",
  );
  return treeNode(id);
}

export async function addCategoryScope(id: string, scope: TaxonomyScope): Promise<CategoryTree> {
  const [cat] = await db.select({ id: categories.id }).from(categories).where(eq(categories.id, id));
  if (!cat) throw notFound("CATEGORY");
  await db.insert(categoryScopes).values({ categoryId: id, scope }).onConflictDoNothing();
  return treeNode(id);
}

export async function removeCategoryScope(id: string, scope: TaxonomyScope): Promise<CategoryTree> {
  const [cat] = await db.select({ id: categories.id }).from(categories).where(eq(categories.id, id));
  if (!cat) throw notFound("CATEGORY");
  await db.delete(categoryScopes).where(and(eq(categoryScopes.categoryId, id), eq(categoryScopes.scope, scope)));
  return treeNode(id);
}

export async function createBrand(input: CreateBrandInput) {
  const [cat] = await db.select({ id: categories.id }).from(categories).where(eq(categories.id, input.categoryId));
  if (!cat) throw notFound("CATEGORY");
  return guardUnique(
    async () => {
      const [row] = await db
        .insert(brands)
        .values({
          categoryId: input.categoryId,
          name: input.name,
          logoKey: input.logoKey ?? null,
          sortOrder: input.sortOrder ?? 0,
          isActive: input.isActive ?? true,
        })
        .returning();
      if (!row) throw new HttpError(400, "BRAND_CREATE_FAILED", "Could not create brand");
      return row;
    },
    "BRAND_NAME_TAKEN",
    "Brand already exists in this category",
  );
}

export async function updateBrand(id: string, input: UpdateBrandInput) {
  const patch = defined(input);
  if (patch.categoryId) {
    const [cat] = await db.select({ id: categories.id }).from(categories).where(eq(categories.id, patch.categoryId));
    if (!cat) throw notFound("CATEGORY");
  }
  return guardUnique(
    async () => {
      const [row] =
        Object.keys(patch).length > 0
          ? await db.update(brands).set(patch).where(eq(brands.id, id)).returning()
          : await db.select().from(brands).where(eq(brands.id, id));
      if (!row) throw notFound("BRAND");
      return row;
    },
    "BRAND_NAME_TAKEN",
    "Brand already exists in this category",
  );
}

export async function createModel(input: CreateModelInput) {
  const [brand] = await db.select({ id: brands.id }).from(brands).where(eq(brands.id, input.brandId));
  if (!brand) throw notFound("BRAND");
  return guardUnique(
    async () => {
      const [row] = await db
        .insert(models)
        .values({
          brandId: input.brandId,
          name: input.name,
          imageKey: input.imageKey ?? null,
          sortOrder: input.sortOrder ?? 0,
          isActive: input.isActive ?? true,
        })
        .returning();
      if (!row) throw new HttpError(400, "MODEL_CREATE_FAILED", "Could not create model");
      return row;
    },
    "MODEL_NAME_TAKEN",
    "Model already exists for this brand",
  );
}

export async function updateModel(id: string, input: UpdateModelInput) {
  const patch = defined(input);
  if (patch.brandId) {
    const [brand] = await db.select({ id: brands.id }).from(brands).where(eq(brands.id, patch.brandId));
    if (!brand) throw notFound("BRAND");
  }
  return guardUnique(
    async () => {
      const [row] =
        Object.keys(patch).length > 0
          ? await db.update(models).set(patch).where(eq(models.id, id)).returning()
          : await db.select().from(models).where(eq(models.id, id));
      if (!row) throw notFound("MODEL");
      return row;
    },
    "MODEL_NAME_TAKEN",
    "Model already exists for this brand",
  );
}
