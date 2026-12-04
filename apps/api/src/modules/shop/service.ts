import { asc, eq } from "drizzle-orm";
import { db } from "@baiki/db";
import { outlets } from "@baiki/db/schema";
import type { OutletDto } from "@baiki/shared";

export async function listActiveOutlets(): Promise<OutletDto[]> {
  const rows = await db
    .select()
    .from(outlets)
    .where(eq(outlets.isActive, true))
    .orderBy(asc(outlets.createdAt));

  return rows.map((row) => ({
    id: row.id,
    code: row.code,
    name: row.name,
    address: row.address,
    phone: row.phone,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
  }));
}
