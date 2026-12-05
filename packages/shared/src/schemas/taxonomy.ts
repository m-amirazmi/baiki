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
export const categoryTreeSchema = z.object({
  id: uuidSchema,
  name: z.string(),
  slug: z.string(),
  imageKey: z.string().nullable(),
  sortOrder: z.number().int(),
  scopes: z.array(taxonomyScopeSchema),
  isActive: z.boolean().optional(),
  brands: z.array(brandNodeSchema),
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
