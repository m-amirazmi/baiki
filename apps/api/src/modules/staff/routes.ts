import { Elysia } from "elysia";
import { z } from "zod/v4";
import {
  apiErrorSchema,
  createStaffSchema,
  idParamsSchema,
  okSchema,
  setStaffPinSchema,
  staffListQuerySchema,
  staffSchema,
  updateStaffSchema,
} from "@baiki/shared";
import { adminOrigins } from "../../lib/env";
import { assertOrigin } from "../../lib/request";
import { getAdminActor } from "../auth/admin-actor";
import { createStaff, listStaff } from "./service";
import { setStaffPin, updateStaff } from "./update-service";

const tags = ["Staff"];
const err = apiErrorSchema;

export const staffRoutes = new Elysia({ prefix: "/staff", name: "staff-routes" })
  .onBeforeHandle(({ request }) => assertOrigin(request, adminOrigins))
  .resolve(async ({ request }) => ({ actor: await getAdminActor(request.headers) }))
  .get("/", async ({ actor, query, status }) => status(200, await listStaff(actor, query)), {
    query: staffListQuerySchema,
    response: { 200: z.array(staffSchema), 400: err, 401: err, 403: err },
    detail: { tags, summary: "List staff" },
  })
  .post("/", async ({ actor, body, status }) => status(201, await createStaff(actor, body)), {
    body: createStaffSchema,
    response: { 201: staffSchema, 400: err, 401: err, 403: err, 404: err, 409: err, 429: err },
    detail: { tags, summary: "Create staff" },
  })
  .patch(
    "/:id",
    async ({ actor, params, body, status }) =>
      status(200, await updateStaff(actor, params.id, body)),
    {
      params: idParamsSchema,
      body: updateStaffSchema,
      response: { 200: staffSchema, 400: err, 401: err, 403: err, 404: err, 409: err },
      detail: { tags, summary: "Update staff" },
    },
  )
  .patch(
    "/:id/pin",
    async ({ actor, params, body, status }) =>
      status(200, await setStaffPin(actor, params.id, body.pin)),
    {
      params: idParamsSchema,
      body: setStaffPinSchema,
      response: { 200: okSchema, 400: err, 401: err, 403: err, 404: err, 409: err, 429: err },
      detail: { tags, summary: "Set a staff member's 4-digit PIN" },
    },
  );
