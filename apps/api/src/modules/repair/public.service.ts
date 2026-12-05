import { eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@baiki/db";
import { outlets, repairTickets, shopSettings } from "@baiki/db/schema";
import type { PublicRepair } from "@baiki/shared";
import { HttpError } from "../../lib/errors";
import { loadParts } from "./parts";
import { toPublic } from "./public-mapper";

const reworkSource = alias(repairTickets, "rework_source");

export async function getPublicRepair(trackingToken: string): Promise<PublicRepair> {
  const [row] = await db
    .select({
      t: repairTickets,
      outletName: outlets.name,
      outletPhone: outlets.phone,
      reworkOfTicketNumber: reworkSource.ticketNumber,
    })
    .from(repairTickets)
    .innerJoin(outlets, eq(outlets.id, repairTickets.outletId))
    .leftJoin(reworkSource, eq(reworkSource.id, repairTickets.reworkOfTicketId))
    .where(eq(repairTickets.trackingToken, trackingToken))
    .limit(1);
  if (!row) throw new HttpError(404, "REPAIR_NOT_FOUND", "Repair ticket not found");
  const [shop] = await db
    .select({ shopName: shopSettings.shopName, phone: shopSettings.phone, email: shopSettings.email })
    .from(shopSettings)
    .limit(1);
  const parts = await loadParts(row.t.id);
  return toPublic({ ...row, shop: shop ?? null, ...parts });
}
