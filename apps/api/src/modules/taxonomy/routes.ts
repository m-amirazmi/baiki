import { Elysia } from "elysia";
import { z } from "zod/v4";
import {
  apiErrorSchema,
  brandSchema,
  categoryTreeSchema,
  createBrandSchema,
  createCategorySchema,
  createModelSchema,
  createRepairIssueSchema,
  repairIssueSchema,
  updateRepairIssueSchema,
  idParamsSchema,
  modelSchema,
  scopeParamsSchema,
  taxonomyScopeQuerySchema,
  taxonomyScopeSchema,
  updateBrandSchema,
  updateCategorySchema,
  updateModelSchema,
} from "@baiki/shared";
import { counterCookieConfig } from "../../lib/cookies";
import { guards } from "../../middleware/guards";
import {
  addCategoryScope,
  createBrand,
  createCategory,
  createModel,
  listAdminCategoryTree,
  listCategoryTree,
  removeCategoryScope,
  updateBrand,
  updateCategory,
  updateModel,
} from "./service";
import { createRepairIssue, listRepairIssues, updateRepairIssue } from "./issues.service";

const tags = ["Taxonomy"];
const err = apiErrorSchema;
const adminAuth = ["OWNER", "OUTLET_MANAGER"] as const;
const ownerOnly = ["OWNER"] as const;
const writeErrors = { 400: err, 401: err, 403: err, 404: err, 409: err } as const;

export const taxonomyRoutes = new Elysia({ prefix: "/taxonomy", name: "taxonomy-routes", cookie: counterCookieConfig })
  .use(guards)
  .get("/categories", async ({ query }) => listCategoryTree(query.scope), {
    query: taxonomyScopeQuerySchema,
    response: { 200: z.array(categoryTreeSchema), 400: err },
    detail: { tags, summary: "Active categories with nested active brands and models for a scope" },
  })
  .get("/admin/categories", async () => listAdminCategoryTree(), {
    adminAuth,
    response: { 200: z.array(categoryTreeSchema), 401: err, 403: err },
    detail: { tags, summary: "All categories including inactive (admin)" },
  })
  .get("/admin/issues", async () => listRepairIssues(), {
    adminAuth,
    response: { 200: z.array(repairIssueSchema), 401: err, 403: err },
    detail: { tags, summary: "All predefined repair issues with their categories (admin)" },
  })
  .post("/issues", async ({ body, status }) => status(201, await createRepairIssue(body)), {
    adminAuth,
    body: createRepairIssueSchema,
    response: { 201: repairIssueSchema, ...writeErrors },
    detail: { tags, summary: "Create a predefined repair issue linked to categories" },
  })
  .patch("/issues/:id", async ({ params, body, status }) => status(200, await updateRepairIssue(params.id, body)), {
    adminAuth,
    params: idParamsSchema,
    body: updateRepairIssueSchema,
    response: { 200: repairIssueSchema, ...writeErrors },
    detail: { tags, summary: "Update a repair issue; categoryIds replaces its category links" },
  })
  .post("/categories", async ({ body, status }) => status(201, await createCategory(body)), {
    adminAuth,
    body: createCategorySchema,
    response: { 201: categoryTreeSchema, ...writeErrors },
    detail: { tags, summary: "Create category with scopes" },
  })
  .patch("/categories/:id", async ({ params, body, status }) => status(200, await updateCategory(params.id, body)), {
    adminAuth,
    params: idParamsSchema,
    body: updateCategorySchema,
    response: { 200: categoryTreeSchema, ...writeErrors },
    detail: { tags, summary: "Update category (scopes, when given, are replaced)" },
  })
  .post(
    "/categories/:id/scopes",
    async ({ params, body, status }) => status(200, await addCategoryScope(params.id, body.scope)),
    {
      adminAuth,
      params: idParamsSchema,
      body: z.object({ scope: taxonomyScopeSchema }),
      response: { 200: categoryTreeSchema, ...writeErrors },
      detail: { tags, summary: "Add a scope to a category" },
    },
  )
  .delete(
    "/categories/:id/scopes/:scope",
    async ({ params, status }) => status(200, await removeCategoryScope(params.id, params.scope)),
    {
      adminAuth,
      params: scopeParamsSchema,
      response: { 200: categoryTreeSchema, ...writeErrors },
      detail: { tags, summary: "Remove a scope from a category" },
    },
  )
  .post("/brands", async ({ body, status }) => status(201, await createBrand(body)), {
    adminAuth,
    body: createBrandSchema,
    response: { 201: brandSchema, ...writeErrors },
    detail: { tags, summary: "Create brand" },
  })
  .patch("/brands/:id", async ({ params, body, status }) => status(200, await updateBrand(params.id, body)), {
    adminAuth,
    params: idParamsSchema,
    body: updateBrandSchema,
    response: { 200: brandSchema, ...writeErrors },
    detail: { tags, summary: "Update brand" },
  })
  .post("/models", async ({ body, status }) => status(201, await createModel(body)), {
    adminAuth,
    body: createModelSchema,
    response: { 201: modelSchema, ...writeErrors },
    detail: { tags, summary: "Create model" },
  })
  .patch("/models/:id", async ({ params, body, status }) => status(200, await updateModel(params.id, body)), {
    adminAuth,
    params: idParamsSchema,
    body: updateModelSchema,
    response: { 200: modelSchema, ...writeErrors },
    detail: { tags, summary: "Update model" },
  })
  .post("/counter/brands", async ({ body, status }) => status(201, await createBrand(body)), {
    counterAuth: ownerOnly,
    body: createBrandSchema.pick({ categoryId: true, name: true, sortOrder: true }),
    response: { 201: brandSchema, ...writeErrors },
    detail: { tags, summary: "Counter (owner PIN): add a brand to a device category" },
  })
  .patch("/counter/brands/:id", async ({ params, body, status }) => status(200, await updateBrand(params.id, body)), {
    counterAuth: ownerOnly,
    params: idParamsSchema,
    body: updateBrandSchema.pick({ name: true }),
    response: { 200: brandSchema, ...writeErrors },
    detail: { tags, summary: "Counter (owner PIN): rename a brand" },
  })
  .delete(
    "/counter/brands/:id",
    async ({ params, status }) => status(200, await updateBrand(params.id, { isActive: false })),
    {
      counterAuth: ownerOnly,
      params: idParamsSchema,
      response: { 200: brandSchema, ...writeErrors },
      detail: { tags, summary: "Counter (owner PIN): remove a brand from pickers (soft: history keeps its link)" },
    },
  )
  .post("/counter/models", async ({ body, status }) => status(201, await createModel(body)), {
    counterAuth: ownerOnly,
    body: createModelSchema.pick({ brandId: true, name: true, sortOrder: true }),
    response: { 201: modelSchema, ...writeErrors },
    detail: { tags, summary: "Counter (owner PIN): add a model to a brand" },
  })
  .patch("/counter/models/:id", async ({ params, body, status }) => status(200, await updateModel(params.id, body)), {
    counterAuth: ownerOnly,
    params: idParamsSchema,
    body: updateModelSchema.pick({ name: true }),
    response: { 200: modelSchema, ...writeErrors },
    detail: { tags, summary: "Counter (owner PIN): rename a model" },
  })
  .delete(
    "/counter/models/:id",
    async ({ params, status }) => status(200, await updateModel(params.id, { isActive: false })),
    {
      counterAuth: ownerOnly,
      params: idParamsSchema,
      response: { 200: modelSchema, ...writeErrors },
      detail: { tags, summary: "Counter (owner PIN): remove a model from pickers (soft)" },
    },
  );
