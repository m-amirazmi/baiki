import { z } from "zod/v4";
import { TAXONOMY_SCOPES } from "../enums";
import { nullableTrimmed, uuidSchema } from "./common";

export const taxonomyScopeSchema = z.enum(TAXONOMY_SCOPES);
export const taxonomyScopeQuerySchema = z.object({ scope: taxonomyScopeSchema });

const sortOrder = z.number().int().min(0);

export const createCategorySchema = z.object({
  name: z.string().trim().min(1),
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  imageKey: nullableTrimmed.optional(),
  sortOrder: sortOrder.optional(),
  isActive: z.boolean().optional(),
  scopes: z.array(taxonomyScopeSchema).min(1),
});
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export const updateCategorySchema = createCategorySchema.partial();
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;

export const createBrandSchema = z.object({
  categoryId: uuidSchema,
  name: z.string().trim().min(1),
  logoKey: nullableTrimmed.optional(),
  sortOrder: sortOrder.optional(),
  isActive: z.boolean().optional(),
});
export type CreateBrandInput = z.infer<typeof createBrandSchema>;
export const updateBrandSchema = createBrandSchema.partial();
export type UpdateBrandInput = z.infer<typeof updateBrandSchema>;

export const createModelSchema = z.object({
  brandId: uuidSchema,
  name: z.string().trim().min(1),
  imageKey: nullableTrimmed.optional(),
  sortOrder: sortOrder.optional(),
  isActive: z.boolean().optional(),
});
export type CreateModelInput = z.infer<typeof createModelSchema>;
export const updateModelSchema = createModelSchema.partial();
export type UpdateModelInput = z.infer<typeof updateModelSchema>;

export const modelNodeSchema = z.object({
  id: uuidSchema,
  name: z.string(),
  imageKey: z.string().nullable(),
  sortOrder: z.number().int(),
  isActive: z.boolean().optional(),
});
export const brandNodeSchema = z.object({
  id: uuidSchema,
  name: z.string(),
  logoKey: z.string().nullable(),
  sortOrder: z.number().int(),
  /** Present on the admin tree, which includes inactive entries. */
  isActive: z.boolean().optional(),
  models: z.array(modelNodeSchema),
});
/** Stable key for a predefined repair issue, e.g. `screen-crack`. */
export const REPAIR_ISSUE_SLUG_REGEX = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** A predefined repair issue as nested under a category in the tree. */
export const issueNodeSchema = z.object({
  id: uuidSchema,
  slug: z.string(),
  name: z.string(),
  sortOrder: z.number().int(),
  /** Present on the admin tree, which includes inactive entries. */
  isActive: z.boolean().optional(),
});
export type IssueNode = z.infer<typeof issueNodeSchema>;

export const categoryTreeSchema = z.object({
  id: uuidSchema,
  name: z.string(),
  slug: z.string(),
  imageKey: z.string().nullable(),
  sortOrder: z.number().int(),
  scopes: z.array(taxonomyScopeSchema),
  isActive: z.boolean().optional(),
  brands: z.array(brandNodeSchema),
  /** Repair issues that apply to this category. Defaults to [] so trees cached before issues existed still parse. */
  issues: z.array(issueNodeSchema).default([]),
});
export type CategoryTree = z.infer<typeof categoryTreeSchema>;

export const scopeParamsSchema = z.object({ id: uuidSchema, scope: taxonomyScopeSchema });

export const brandSchema = z.object({
  id: uuidSchema,
  categoryId: uuidSchema,
  name: z.string(),
  logoKey: z.string().nullable(),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
});
export type BrandDto = z.infer<typeof brandSchema>;

export const modelSchema = z.object({
  id: uuidSchema,
  brandId: uuidSchema,
  name: z.string(),
  imageKey: z.string().nullable(),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
});
export type ModelDto = z.infer<typeof modelSchema>;

export const repairIssueSchema = z.object({
  id: uuidSchema,
  slug: z.string(),
  name: z.string(),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
  categoryIds: z.array(uuidSchema),
});
export type RepairIssueDto = z.infer<typeof repairIssueSchema>;

const issueFields = {
  slug: z.string().trim().min(1).max(64).regex(REPAIR_ISSUE_SLUG_REGEX, "Use lowercase letters, numbers and dashes"),
  name: z.string().trim().min(1).max(80),
  sortOrder,
  isActive: z.boolean(),
  categoryIds: z.array(uuidSchema).max(50),
};
export const createRepairIssueSchema = z.object({
  ...issueFields,
  sortOrder: sortOrder.optional(),
  isActive: z.boolean().optional(),
  categoryIds: issueFields.categoryIds.default([]),
});
export type CreateRepairIssueInput = z.infer<typeof createRepairIssueSchema>;
/** Omitted fields (including `categoryIds`) are left untouched; `categoryIds` replaces the links when sent. */
export const updateRepairIssueSchema = z.object(issueFields).partial();
export type UpdateRepairIssueInput = z.infer<typeof updateRepairIssueSchema>;

const statsEntry = { total: z.number().int(), fixed: z.number().int() };
/** Repair counts for the counter's own outlet, keyed by category / brand / model id. */
export const repairStatsSchema = z.object({
  categories: z.record(z.string(), z.object({ ...statsEntry, topModelName: z.string().nullable() })),
  brands: z.record(z.string(), z.object({ ...statsEntry, topModelName: z.string().nullable() })),
  models: z.record(z.string(), z.object({ ...statsEntry, topIssueName: z.string().nullable() })),
});
export type RepairStats = z.infer<typeof repairStatsSchema>;
