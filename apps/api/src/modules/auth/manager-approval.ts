import { eq } from "drizzle-orm";
import { db } from "@baiki/db";
import { users } from "@baiki/db/schema";
import type { ManagerApproval } from "@baiki/shared";
import { verifyManagerPin } from "../../middleware/manager-pin";

/** Checks a manager/owner PIN for the terminal outlet (shared rate-limit key) and names the approver. */
export async function approveWithManagerPin(outletId: string, pin: string): Promise<ManagerApproval> {
  const { managerId, role } = await verifyManagerPin(outletId, pin);
  const [row] = await db.select({ name: users.name }).from(users).where(eq(users.id, managerId)).limit(1);
  return { approverId: managerId, approverName: row?.name ?? "", role };
}
