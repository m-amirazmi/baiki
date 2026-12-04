import { and, asc, eq, ilike, or, type SQL } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import { db } from "@baiki/db";
import { accounts, outlets, users } from "@baiki/db/schema";
import type { CreateStaffInput, StaffDto, StaffListQuery } from "@baiki/shared";
import { isUniqueViolation } from "../../lib/db-errors";
import { HttpError } from "../../lib/errors";
import { hashPin } from "../../lib/pin";
import type { AdminActor } from "../auth/admin-actor";
import { credentialJoin, floorEmail, staffColumns, toStaffDto } from "./mapper";
import { assertPinAvailable, lockStaffPins } from "./pin-policy";
import { assertCanCreate, resolveListOutlet } from "./permissions";

export function logStaffAction(action: string, actor: AdminActor, targetId: string): void {
  console.log(JSON.stringify({ action, actorId: actor.userId, actorOutletId: actor.outletId, targetId }));
}

export async function assertOutletActive(outletId: string): Promise<void> {
  const [outlet] = await db
    .select({ isActive: outlets.isActive })
    .from(outlets)
    .where(eq(outlets.id, outletId))
    .limit(1);
  if (!outlet?.isActive) throw new HttpError(404, "OUTLET_NOT_FOUND", "Outlet not found");
}

export async function getStaffById(id: string): Promise<StaffDto | null> {
  const [row] = await db
    .select(staffColumns)
    .from(users)
    .leftJoin(accounts, credentialJoin)
    .where(eq(users.id, id))
    .limit(1);
  return row ? toStaffDto(row) : null;
}

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

export async function listStaff(actor: AdminActor, query: StaffListQuery): Promise<StaffDto[]> {
  const outletId = resolveListOutlet(actor, query.outletId);
  const conditions: (SQL | undefined)[] = [
    outletId === undefined ? undefined : eq(users.outletId, outletId),
    query.role === undefined ? undefined : eq(users.role, query.role),
    query.status === undefined ? undefined : eq(users.status, query.status),
  ];
  if (query.search) {
    const pattern = `%${escapeLike(query.search)}%`;
    conditions.push(or(ilike(users.name, pattern), ilike(users.email, pattern), ilike(users.phone, pattern)));
  }
  const rows = await db
    .select(staffColumns)
    .from(users)
    .leftJoin(accounts, credentialJoin)
    .where(and(...conditions))
    .orderBy(asc(users.role), asc(users.name), asc(users.id));
  return rows.map(toStaffDto);
}

export async function createStaff(actor: AdminActor, input: CreateStaffInput): Promise<StaffDto> {
  assertCanCreate(actor, input);
  if (input.outletId !== null) await assertOutletActive(input.outletId);

  // Argon2 work happens before the transaction so the advisory lock is held briefly.
  const pinHash = await hashPin(input.pin);
  const passwordHash = input.password === undefined ? null : await hashPassword(input.password);
  const id = Bun.randomUUIDv7();

  try {
    await db.transaction(async (tx) => {
      await lockStaffPins(tx);
      await assertPinAvailable(tx, {
        pin: input.pin,
        role: input.role,
        outletId: input.outletId,
        excludeUserId: null,
        actorId: actor.userId,
      });
      await tx.insert(users).values({
        id,
        name: input.name,
        email: input.email ?? floorEmail(id),
        emailVerified: input.email !== undefined,
        role: input.role,
        outletId: input.outletId,
        phone: input.phone ?? null,
        status: "ACTIVE",
        pinHash,
      });
      if (passwordHash !== null) {
        await tx.insert(accounts).values({
          id: Bun.randomUUIDv7(),
          accountId: id,
          providerId: "credential",
          userId: id,
          password: passwordHash,
        });
      }
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw new HttpError(409, "EMAIL_TAKEN", "Email is already in use");
    throw err;
  }
  logStaffAction("staff.create", actor, id);
  const created = await getStaffById(id);
  if (!created) throw new Error("Created staff member not found");
  return created;
}
