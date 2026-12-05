import type { CategoryTree, TaxonomyScope } from "@baiki/shared";

export interface CategoryRow {
  id: string;
  name: string;
  slug: string;
  imageKey: string | null;
  sortOrder: number;
  isActive?: boolean;
}
export interface BrandRow {
  id: string;
  categoryId: string;
  name: string;
  logoKey: string | null;
  sortOrder: number;
  isActive?: boolean;
}
export interface ModelRow {
  id: string;
  brandId: string;
  name: string;
  imageKey: string | null;
  sortOrder: number;
  isActive?: boolean;
}
export interface IssueRow {
  id: string;
  slug: string;
  name: string;
  sortOrder: number;
  isActive?: boolean;
}
export interface IssueLinkRow {
  issueId: string;
  categoryId: string;
}
export interface ScopeRow {
  categoryId: string;
  scope: TaxonomyScope;
}

const bySort = <T extends { sortOrder: number; name: string }>(a: T, b: T) =>
  a.sortOrder - b.sortOrder || a.name.localeCompare(b.name);

/** Pure nesting: categories -> brands -> models, each sorted by sortOrder then name. */
export function buildTree(
  cats: CategoryRow[],
  scopes: ScopeRow[],
  brandRows: BrandRow[],
  modelRows: ModelRow[],
  issueRows: IssueRow[] = [],
  issueLinks: IssueLinkRow[] = [],
): CategoryTree[] {
  return [...cats].sort(bySort).map((c) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    imageKey: c.imageKey,
    sortOrder: c.sortOrder,
    isActive: c.isActive,
    scopes: scopes.filter((s) => s.categoryId === c.id).map((s) => s.scope),
    brands: brandRows
      .filter((b) => b.categoryId === c.id)
      .sort(bySort)
      .map((b) => ({
        id: b.id,
        name: b.name,
        logoKey: b.logoKey,
        sortOrder: b.sortOrder,
        isActive: b.isActive,
        models: modelRows
          .filter((m) => m.brandId === b.id)
          .sort(bySort)
          .map((m) => ({ id: m.id, name: m.name, imageKey: m.imageKey, sortOrder: m.sortOrder, isActive: m.isActive })),
      })),
    issues: issueRows
      .filter((i) => issueLinks.some((l) => l.issueId === i.id && l.categoryId === c.id))
      .sort(bySort)
      .map((i) => ({ id: i.id, slug: i.slug, name: i.name, sortOrder: i.sortOrder, isActive: i.isActive })),
  }));
}
