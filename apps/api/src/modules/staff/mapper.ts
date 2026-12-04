import { and, eq, sql } from "drizzle-orm";
import { accounts, users } from "@baiki/db/schema";
import { FLOOR_EMAIL_DOMAIN, type StaffDto } from "@baiki/shared";

/** Explicit column list: the full users row (incl. pinHash) is never selected for DTOs. */
export const staffColumns = {
  id: users.id,
  name: users.name,
  email: users.email,
  role: users.role,
  outletId: users.outletId,
  phone: users.phone,
  status: users.status,
  hasPin: sql<boolean>`${users.pinHash} IS NOT NULL`,
  credentialId: accounts.id,
  createdAt: users.createdAt,
  updatedAt: users.updatedAt,
};

export const credentialJoin = and(eq(accounts.userId, users.id), eq(accounts.providerId, "credential"));

export interface StaffRow {
  id: string;
  name: string;
  email: string;
  role: StaffDto["role"];
  outletId: string | null;
  phone: string | null;
  status: StaffDto["status"];
  hasPin: boolean;
  credentialId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export const floorEmail = (userId: string) => `floor-${userId}@${FLOOR_EMAIL_DOMAIN}`;

export function toStaffDto(row: StaffRow): StaffDto {
  return {
    id: row.id,
    name: row.name,
    email: row.email.endsWith(`@${FLOOR_EMAIL_DOMAIN}`) ? null : row.email,
    role: row.role,
    outletId: row.outletId,
    phone: row.phone,
    status: row.status,
    hasPin: row.hasPin,
    hasPassword: row.credentialId !== null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
