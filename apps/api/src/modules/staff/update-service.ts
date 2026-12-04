import { and, eq, ne, sql } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import { db, type DbTx } from "@baiki/db";
import { accounts, sessions, users } from "@baiki/db/schema";
import { FLOOR_EMAIL_DOMAIN, type StaffDto, type UpdateStaffInput, type UserRole } from "@baiki/shared";
import { isUniqueViolation } from "../../lib/db-errors";
import { HttpError } from "../../lib/errors";
import { hashPin } from "../../lib/pin";
import type { AdminActor } from "../auth/admin-actor";
import { assertPinAvailable, lockStaffPins } from "./pin-policy";
import { assertCanEdit, assertCanSetPin, type StaffTarget } from "./permissions";
import { assertOutletActive, getStaffById, logStaffAction } from "./service";

interface Target extends StaffTarget {
  email: string;
  status: "ACTIVE" | "INACTIVE";
  hasCredential: boolean;
}

async function loadTarget(ex: DbTx | typeof db, id: string): Promise<Target> {
  const [row] = await ex
    .select({
      id: users.id,
      role: users.role,
      outletId: users.outletId,
      email: users.email,
      status: users.status,
      credentialId: accounts.id,
    })
    .from(users)
    .leftJoin(accounts, and(eq(accounts.userId, users.id), eq(accounts.providerId, "credential")))
    .where(eq(users.id, id))
    .limit(1);
  if (!row) throw new HttpError(404, "STAFF_NOT_FOUND", "Staff member not found");
  return { ...row, hasCredential: row.credentialId !== null };
}

const isPrivileged = (r: UserRole) => r === "owner" || r === "outlet_manager";
const bad = (code: string, message: string) => new HttpError(400, code, message);

/** Validates the resulting state of the target; pure apart from throwing. */
function plan(actor: AdminActor, target: Target, patch: UpdateStaffInput) {
  assertCanEdit(actor, target, patch);
  const role = patch.role ?? target.role;
  const outletId = patch.outletId === undefined ? target.outletId : patch.outletId;
  const status = patch.status ?? target.status;
  if ((role === "owner") !== (outletId === null)) {
    throw bad("INVALID_ROLE_OUTLET", "Owners have no outlet; all other roles require one");
  }
  if (patch.password !== undefined && !isPrivileged(role)) throw bad("INVALID_PASSWORD", "Floor staff cannot have a password");
  if (isPrivileged(role)) {
    const email = patch.email ?? target.email;
    if (email.endsWith(`@${FLOOR_EMAIL_DOMAIN}`)) throw bad("EMAIL_REQUIRED", "A real email is required for this role");
    if (!target.hasCredential && patch.password === undefined) throw bad("PASSWORD_REQUIRED", "A password is required for this role");
  }
  const resetPin = outletId !== target.outletId || (role === "owner" && target.role !== "owner");
  const revokeSessions = status === "INACTIVE" || role !== target.role || patch.password !== undefined;
  const losesOwner = target.role === "owner" && target.status === "ACTIVE" && !(role === "owner" && status === "ACTIVE");
  return { role, outletId, status, resetPin, revokeSessions, losesOwner };
}

export async function updateStaff(actor: AdminActor, id: string, patch: UpdateStaffInput): Promise<StaffDto> {
  plan(actor, await loadTarget(db, id), patch);
  if (patch.outletId !== undefined && patch.outletId !== null) await assertOutletActive(patch.outletId);
  const passwordHash = patch.password === undefined ? null : await hashPassword(patch.password);

  try {
    await db.transaction(async (tx) => {
      await lockStaffPins(tx);
      const target = await loadTarget(tx, id);
      const p = plan(actor, target, patch);
      if (p.losesOwner) {
        const [others] = await tx
          .select({ n: sql<number>`count(*)::int` })
          .from(users)
          .where(and(eq(users.role, "owner"), eq(users.status, "ACTIVE"), ne(users.id, id)));
        if (!others || others.n === 0) throw new HttpError(409, "LAST_OWNER", "At least one active owner is required");
      }
      await tx
        .update(users)
        .set({
          ...(patch.name === undefined ? {} : { name: patch.name }),
          ...(patch.email === undefined ? {} : { email: patch.email }),
          ...(patch.phone === undefined ? {} : { phone: patch.phone }),
          role: p.role,
          outletId: p.outletId,
          status: p.status,
          ...(p.resetPin ? { pinHash: null } : {}),
          updatedAt: new Date(),
        })
        .where(eq(users.id, id));
      if (passwordHash !== null) {
        if (target.hasCredential) {
          await tx
            .update(accounts)
            .set({ password: passwordHash, updatedAt: new Date() })
            .where(and(eq(accounts.userId, id), eq(accounts.providerId, "credential")));
        } else {
          await tx.insert(accounts).values({
            id: Bun.randomUUIDv7(),
            accountId: id,
            providerId: "credential",
            userId: id,
            password: passwordHash,
          });
        }
      }
      if (p.revokeSessions) await tx.delete(sessions).where(eq(sessions.userId, id));
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw new HttpError(409, "EMAIL_TAKEN", "Email is already in use");
    throw err;
  }
  logStaffAction("staff.update", actor, id);
  const updated = await getStaffById(id);
  if (!updated) throw new HttpError(404, "STAFF_NOT_FOUND", "Staff member not found");
  return updated;
}

export async function setStaffPin(actor: AdminActor, id: string, pin: string): Promise<{ ok: true }> {
  assertCanSetPin(actor, await loadTarget(db, id));
  const pinHash = await hashPin(pin);
  await db.transaction(async (tx) => {
    await lockStaffPins(tx);
    const target = await loadTarget(tx, id);
    assertCanSetPin(actor, target);
    await assertPinAvailable(tx, {
      pin,
      role: target.role,
      outletId: target.outletId,
      excludeUserId: id,
      actorId: actor.userId,
    });
    await tx.update(users).set({ pinHash, updatedAt: new Date() }).where(eq(users.id, id));
  });
  logStaffAction("staff.set-pin", actor, id);
  return { ok: true };
}
