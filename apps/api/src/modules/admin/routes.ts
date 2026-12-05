import { Elysia } from "elysia";
import { adminMeSchema, apiErrorSchema, type AdminMeDto } from "@baiki/shared";
import { eq } from "drizzle-orm";
import { db } from "@baiki/db";
import { outlets, users } from "@baiki/db/schema";
import { HttpError } from "../../lib/errors";
import { guards } from "../../middleware/guards";
import type { AdminActor } from "../auth/admin-actor";

const err = apiErrorSchema;

async function getAdminProfile(actor: AdminActor): Promise<AdminMeDto> {
  const [row] = await db
    .select({ id: users.id, name: users.name, email: users.email })
    .from(users)
    .where(eq(users.id, actor.userId))
    .limit(1);
  if (!row) throw new HttpError(403, "FORBIDDEN", "Access denied");
  const [outlet] = actor.outletId
    ? await db
        .select({ id: outlets.id, code: outlets.code, name: outlets.name })
        .from(outlets)
        .where(eq(outlets.id, actor.outletId))
        .limit(1)
    : [];
  return { ...row, role: actor.role, outletId: actor.outletId, outlet: outlet ?? null };
}

/** Backoffice identity for the signed-in Better Auth session (OWNER or OUTLET_MANAGER). */
export const adminRoutes = new Elysia({ prefix: "/admin", name: "admin-routes" }).use(guards).get(
  "/me",
  async ({ actor }) => getAdminProfile(actor),
  {
    adminAuth: true,
    response: { 200: adminMeSchema, 401: err, 403: err },
    detail: { tags: ["Admin"], summary: "Signed-in backoffice user and outlet scope" },
  },
);
