import { asc, eq } from "drizzle-orm";
import { db } from "@baiki/db";
import { outlets } from "@baiki/db/schema";

export async function listActiveOutlets() {
  return db
    .select()
    .from(outlets)
    .where(eq(outlets.isActive, true))
    .orderBy(asc(outlets.createdAt));
}
