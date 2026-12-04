import { eq } from "drizzle-orm";
import { db } from "@baiki/db";
import { users } from "@baiki/db/schema";
import { auth } from "../../lib/auth";
import { HttpError } from "../../lib/errors";

export interface AdminActor {
  userId: string;
  role: "owner" | "outlet_manager";
  outletId: string | null;
}

export async function getAdminActor(headers: Headers): Promise<AdminActor> {
  const session = await auth.api.getSession({ headers });
  if (!session) throw new HttpError(401, "UNAUTHENTICATED", "Sign in required");
  const [user] = await db
    .select({ id: users.id, role: users.role, status: users.status, outletId: users.outletId })
    .from(users)
    .where(eq(users.id, session.user.id))
    .limit(1);
  if (!user || user.status !== "ACTIVE") throw new HttpError(403, "FORBIDDEN", "Access denied");
  if (user.role === "owner") return { userId: user.id, role: "owner", outletId: null };
  if (user.role === "outlet_manager" && user.outletId !== null) {
    return { userId: user.id, role: "outlet_manager", outletId: user.outletId };
  }
  throw new HttpError(403, "FORBIDDEN", "Access denied");
}
