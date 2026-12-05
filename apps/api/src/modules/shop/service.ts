import { asc, eq } from "drizzle-orm";
import { db } from "@baiki/db";
import { outlets, shopSettings } from "@baiki/db/schema";
import type { CreateOutletInput, OutletDto, ShopSettings, UpdateOutletInput, UpdateShopSettingsInput } from "@baiki/shared";
import { isUniqueViolation } from "../../lib/db-errors";
import { HttpError } from "../../lib/errors";

type OutletRow = typeof outlets.$inferSelect;
type ShopRow = typeof shopSettings.$inferSelect;

export function toOutletDto(row: OutletRow): OutletDto {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    address: row.address,
    phone: row.phone,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toShopSettingsDto(row: ShopRow): ShopSettings {
  return {
    id: row.id,
    shopName: row.shopName,
    ssmNumber: row.ssmNumber,
    phone: row.phone,
    email: row.email,
    receiptHeader: row.receiptHeader,
    receiptFooter: row.receiptFooter,
    tncContent: row.tncContent,
    currency: row.currency,
    repairWarrantyDays: row.repairWarrantyDays,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listActiveOutlets(): Promise<OutletDto[]> {
  const rows = await db.select().from(outlets).where(eq(outlets.isActive, true)).orderBy(asc(outlets.createdAt));
  return rows.map(toOutletDto);
}

/** Admin view: includes inactive outlets. */
export async function listAllOutlets(): Promise<OutletDto[]> {
  const rows = await db.select().from(outlets).orderBy(asc(outlets.createdAt));
  return rows.map(toOutletDto);
}

export async function createOutlet(input: CreateOutletInput): Promise<OutletDto> {
  try {
    const [row] = await db
      .insert(outlets)
      .values({ code: input.code, name: input.name, address: input.address ?? null, phone: input.phone ?? null })
      .returning();
    if (!row) throw new HttpError(400, "OUTLET_CREATE_FAILED", "Could not create outlet");
    return toOutletDto(row);
  } catch (e) {
    if (isUniqueViolation(e)) throw new HttpError(409, "OUTLET_CODE_TAKEN", "Outlet code already exists");
    throw e;
  }
}

export async function updateOutlet(id: string, input: UpdateOutletInput): Promise<OutletDto> {
  const patch: Partial<typeof outlets.$inferInsert> = {};
  if (input.code !== undefined) patch.code = input.code;
  if (input.name !== undefined) patch.name = input.name;
  if (input.address !== undefined) patch.address = input.address;
  if (input.phone !== undefined) patch.phone = input.phone;
  if (input.isActive !== undefined) patch.isActive = input.isActive;
  try {
    if (Object.keys(patch).length === 0) {
      const [existing] = await db.select().from(outlets).where(eq(outlets.id, id)).limit(1);
      if (!existing) throw new HttpError(404, "OUTLET_NOT_FOUND", "Outlet not found");
      return toOutletDto(existing);
    }
    const [row] = await db.update(outlets).set(patch).where(eq(outlets.id, id)).returning();
    if (!row) throw new HttpError(404, "OUTLET_NOT_FOUND", "Outlet not found");
    return toOutletDto(row);
  } catch (e) {
    if (isUniqueViolation(e)) throw new HttpError(409, "OUTLET_CODE_TAKEN", "Outlet code already exists");
    throw e;
  }
}

export async function getShopSettings(): Promise<ShopSettings> {
  const [row] = await db.select().from(shopSettings).limit(1);
  if (!row) throw new HttpError(404, "SHOP_SETTINGS_MISSING", "Shop settings not initialised");
  return toShopSettingsDto(row);
}

export async function updateShopSettings(input: UpdateShopSettingsInput): Promise<ShopSettings> {
  const [current] = await db.select({ id: shopSettings.id }).from(shopSettings).limit(1);
  if (!current) throw new HttpError(404, "SHOP_SETTINGS_MISSING", "Shop settings not initialised");
  const patch: Partial<typeof shopSettings.$inferInsert> = {};
  if (input.shopName !== undefined) patch.shopName = input.shopName;
  if (input.ssmNumber !== undefined) patch.ssmNumber = input.ssmNumber;
  if (input.phone !== undefined) patch.phone = input.phone;
  if (input.email !== undefined) patch.email = input.email;
  if (input.receiptHeader !== undefined) patch.receiptHeader = input.receiptHeader;
  if (input.receiptFooter !== undefined) patch.receiptFooter = input.receiptFooter;
  if (input.tncContent !== undefined) patch.tncContent = input.tncContent;
  if (input.repairWarrantyDays !== undefined) patch.repairWarrantyDays = input.repairWarrantyDays;
  const [row] = await db
    .update(shopSettings)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(shopSettings.id, current.id))
    .returning();
  if (!row) throw new HttpError(404, "SHOP_SETTINGS_MISSING", "Shop settings not initialised");
  return toShopSettingsDto(row);
}
