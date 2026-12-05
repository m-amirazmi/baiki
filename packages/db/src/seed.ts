import { and, eq, isNull } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import type { TaxonomyScope, UserRole } from "@baiki/shared";
import { closeDb, db } from "./index";
import {
  accounts,
  brands,
  catalogItems,
  categories,
  categoryScopes,
  models,
  outlets,
  outletStock,
  repairIssueCategories,
  repairIssues,
  serializedUnits,
  shopSettings,
  stockMovements,
  users,
} from "./schema";
import { OUTLET_SEEDS, SHOP_SETTINGS_SEED } from "./seed-data";

/** Demo seed: sample staff with known PINs and sample stock. Never for production (see seed-production.ts). */
if (process.env.NODE_ENV === "production") {
  console.error("Refusing to run the demo seed with NODE_ENV=production. Use `bun run db:seed:prod` (src/seed-production.ts).");
  process.exit(1);
}

interface UserSeed {
  name: string;
  email: string;
  role: UserRole;
  outletCode: string | null;
  phone: string | null;
  pin: string;
  password: string | null;
}

const USER_SEEDS: UserSeed[] = [
  { name: "AfixGadget Owner", email: "owner@afixgadget.my", role: "OWNER", outletCode: null, phone: null, pin: "1111", password: "Owner1234!" },
  { name: "KT Manager", email: "manager.kt@afixgadget.my", role: "OUTLET_MANAGER", outletCode: "KT-HQ", phone: null, pin: "2222", password: "Manager1234!" },
  { name: "KT Frontdesk", email: "frontdesk.kt@afixgadget.my", role: "FRONTDESK", outletCode: "KT-HQ", phone: null, pin: "3333", password: null },
  { name: "KT Technician", email: "tech.kt@afixgadget.my", role: "TECHNICIAN", outletCode: "KT-HQ", phone: "60123456789", pin: "4444", password: null },
];

interface TaxonomySeed {
  name: string;
  slug: string;
  scopes: readonly TaxonomyScope[];
  sortOrder: number;
  brands: { name: string; sortOrder: number; models: string[] }[];
}

const PHONES_TABLETS = ["smartphones", "tablets"];
const ALL_REPAIR = ["smartphones", "tablets", "laptops", "smartwatches"];

/** Starter repair issues and the categories each applies to (no screen replacement for watches). */
const REPAIR_ISSUE_SEEDS: { slug: string; name: string; categories: string[] }[] = [
  { slug: "screen-crack", name: "Screen crack", categories: [...PHONES_TABLETS, "laptops"] },
  { slug: "battery", name: "Battery replacement", categories: ALL_REPAIR },
  { slug: "charging-port", name: "Charging port", categories: PHONES_TABLETS },
  { slug: "water-damage", name: "Water damage", categories: ALL_REPAIR },
  { slug: "camera", name: "Camera", categories: PHONES_TABLETS },
  { slug: "speaker-mic", name: "Speaker or microphone", categories: [...PHONES_TABLETS, "laptops"] },
  { slug: "back-glass", name: "Back glass", categories: ["smartphones"] },
  { slug: "keyboard-trackpad", name: "Keyboard or trackpad", categories: ["laptops"] },
  { slug: "software", name: "Software or data", categories: ALL_REPAIR },
  { slug: "strap-buttons", name: "Strap or buttons", categories: ["smartwatches"] },
];

const TAXONOMY_SEEDS: TaxonomySeed[] = [
  {
    name: "Smartphones",
    slug: "smartphones",
    scopes: ["REPAIR", "POS"],
    sortOrder: 1,
    brands: [
      { name: "Apple", sortOrder: 1, models: ["iPhone 13", "iPhone 14", "iPhone 15 Pro", "iPhone 15 Pro Max"] },
      { name: "Samsung", sortOrder: 2, models: ["Galaxy S23 Ultra", "Galaxy S24 Ultra", "Galaxy A55 5G"] },
      { name: "Xiaomi", sortOrder: 3, models: ["Redmi Note 13 Pro", "Xiaomi 14"] },
    ],
  },
  {
    name: "Tablets",
    slug: "tablets",
    scopes: ["REPAIR"],
    sortOrder: 2,
    brands: [{ name: "Apple", sortOrder: 1, models: ["iPad Air 5", "iPad Pro 11", "iPad 10th Gen"] }],
  },
  {
    name: "Laptops",
    slug: "laptops",
    scopes: ["REPAIR"],
    sortOrder: 3,
    brands: [
      { name: "Apple", sortOrder: 1, models: ["MacBook Air M2", "MacBook Pro 14"] },
      { name: "Lenovo", sortOrder: 2, models: ["ThinkPad T14", "IdeaPad Slim 5"] },
    ],
  },
  {
    name: "Smartwatches",
    slug: "smartwatches",
    scopes: ["REPAIR"],
    sortOrder: 4,
    brands: [{ name: "Apple", sortOrder: 1, models: ["Apple Watch Series 9", "Apple Watch SE"] }],
  },
  {
    name: "Accessories & Protection",
    slug: "accessories-protection",
    scopes: ["POS"],
    sortOrder: 5,
    brands: [{ name: "AfixGadget House Brand", sortOrder: 1, models: ["Universal"] }],
  },
];

async function seed() {
  console.log("Seeding AfixGadget database...");

  await db.transaction(async (tx) => {
    // 1. Singleton shop_settings
    const settingsPayload = SHOP_SETTINGS_SEED;
    const [existingSettings] = await tx.select({ id: shopSettings.id }).from(shopSettings).limit(1);
    if (existingSettings) {
      await tx.update(shopSettings).set(settingsPayload).where(eq(shopSettings.id, existingSettings.id));
    } else {
      await tx.insert(shopSettings).values(settingsPayload);
    }

    // 2. Outlets (upsert on code, ordered)
    const outletIdByCode = new Map<string, string>();
    for (const o of OUTLET_SEEDS) {
      const [row] = await tx
        .insert(outlets)
        .values({ ...o, isActive: true })
        .onConflictDoUpdate({
          target: outlets.code,
          set: { name: o.name, address: o.address, phone: o.phone, isActive: true },
        })
        .returning({ id: outlets.id });
      if (!row) throw new Error(`Failed to upsert outlet ${o.code}`);
      outletIdByCode.set(o.code, row.id);
    }

    // 3. Users + credential accounts
    const userIdByEmail = new Map<string, string>();
    for (const u of USER_SEEDS) {
      const outletId = u.outletCode ? (outletIdByCode.get(u.outletCode) ?? null) : null;
      const [existing] = await tx
        .select({ id: users.id, pinHash: users.pinHash })
        .from(users)
        .where(eq(users.email, u.email))
        .limit(1);

      let userId: string;
      if (existing) {
        userId = existing.id;
        await tx
          .update(users)
          .set({ name: u.name, role: u.role, outletId, phone: u.phone, status: "ACTIVE" })
          .where(eq(users.id, userId));
        if (existing.pinHash === null) {
          const pinHash = await Bun.password.hash(u.pin, { algorithm: "argon2id" });
          await tx.update(users).set({ pinHash }).where(and(eq(users.id, userId), isNull(users.pinHash)));
        }
      } else {
        const pinHash = await Bun.password.hash(u.pin, { algorithm: "argon2id" });
        const [row] = await tx
          .insert(users)
          .values({
            name: u.name,
            email: u.email,
            emailVerified: true,
            role: u.role,
            outletId,
            phone: u.phone,
            status: "ACTIVE",
            pinHash,
          })
          .returning({ id: users.id });
        if (!row) throw new Error(`Failed to insert user ${u.email}`);
        userId = row.id;
      }
      userIdByEmail.set(u.email, userId);

      if (u.password !== null) {
        const [acct] = await tx
          .select({ id: accounts.id })
          .from(accounts)
          .where(and(eq(accounts.providerId, "credential"), eq(accounts.accountId, userId)))
          .limit(1);
        if (!acct) {
          await tx.insert(accounts).values({
            providerId: "credential",
            accountId: userId,
            userId,
            password: await hashPassword(u.password),
          });
        }
      }
    }
    const ownerId = userIdByEmail.get("owner@afixgadget.my");
    if (!ownerId) throw new Error("Owner user missing");

    // 4. Taxonomy
    const modelIdByName = new Map<string, string>();
    const categoryIdBySlug = new Map<string, string>();
    const brandIdByKey = new Map<string, string>();
    for (const cat of TAXONOMY_SEEDS) {
      const [catRow] = await tx
        .insert(categories)
        .values({ name: cat.name, slug: cat.slug, sortOrder: cat.sortOrder, isActive: true })
        .onConflictDoUpdate({
          target: categories.slug,
          set: { name: cat.name, sortOrder: cat.sortOrder, isActive: true },
        })
        .returning({ id: categories.id });
      if (!catRow) throw new Error(`Failed to upsert category ${cat.slug}`);
      categoryIdBySlug.set(cat.slug, catRow.id);

      for (const scope of cat.scopes) {
        await tx.insert(categoryScopes).values({ categoryId: catRow.id, scope }).onConflictDoNothing();
      }

      for (const brand of cat.brands) {
        const [brandRow] = await tx
          .insert(brands)
          .values({ categoryId: catRow.id, name: brand.name, sortOrder: brand.sortOrder, isActive: true })
          .onConflictDoUpdate({
            target: [brands.categoryId, brands.name],
            set: { sortOrder: brand.sortOrder, isActive: true },
          })
          .returning({ id: brands.id });
        if (!brandRow) throw new Error(`Failed to upsert brand ${brand.name}`);
        brandIdByKey.set(`${cat.slug}/${brand.name}`, brandRow.id);

        for (const [idx, modelName] of brand.models.entries()) {
          const [modelRow] = await tx
            .insert(models)
            .values({ brandId: brandRow.id, name: modelName, sortOrder: idx + 1, isActive: true })
            .onConflictDoUpdate({
              target: [models.brandId, models.name],
              set: { sortOrder: idx + 1, isActive: true },
            })
            .returning({ id: models.id });
          if (!modelRow) throw new Error(`Failed to upsert model ${modelName}`);
          modelIdByName.set(`${cat.slug}/${brand.name}/${modelName}`, modelRow.id);
        }
      }
    }

    // 4b. Repair issues, linked to categories
    for (const [idx, issue] of REPAIR_ISSUE_SEEDS.entries()) {
      const [issueRow] = await tx
        .insert(repairIssues)
        .values({ slug: issue.slug, name: issue.name, sortOrder: idx + 1, isActive: true })
        .onConflictDoUpdate({ target: repairIssues.slug, set: { name: issue.name, sortOrder: idx + 1, isActive: true } })
        .returning({ id: repairIssues.id });
      if (!issueRow) throw new Error(`Failed to upsert repair issue ${issue.slug}`);
      for (const slug of issue.categories) {
        const categoryId = categoryIdBySlug.get(slug);
        if (!categoryId) throw new Error(`Unknown category ${slug} for issue ${issue.slug}`);
        await tx.insert(repairIssueCategories).values({ issueId: issueRow.id, categoryId }).onConflictDoNothing();
      }
    }

    const smartphonesId = categoryIdBySlug.get("smartphones") ?? null;
    const accessoriesId = categoryIdBySlug.get("accessories-protection") ?? null;
    const appleBrandId = brandIdByKey.get("smartphones/Apple") ?? null;
    const iphone14ModelId = modelIdByName.get("smartphones/Apple/iPhone 14") ?? null;
    const iphone13ModelId = modelIdByName.get("smartphones/Apple/iPhone 13") ?? null;

    // 5. Catalog items (integer sen)
    const itemSeeds = [
      {
        sku: "PART-IP14-OLED",
        barcode: "8800000000014",
        name: "iPhone 14 OLED Screen Assembly",
        itemType: "PART" as const,
        categoryId: smartphonesId,
        brandId: appleBrandId,
        modelId: iphone14ModelId,
        costPriceSen: 16500,
        sellingPriceSen: 32000,
        isSerialized: false,
        trackStock: true,
        initialQtyKtHq: 5,
      },
      {
        sku: "RET-TG-IP14",
        barcode: "8800000000021",
        name: "Tempered Glass - iPhone 14",
        itemType: "RETAIL" as const,
        categoryId: accessoriesId,
        brandId: null,
        modelId: null,
        costPriceSen: 450,
        sellingPriceSen: 2500,
        isSerialized: false,
        trackStock: true,
        initialQtyKtHq: 20,
      },
      {
        sku: "SRV-DIAG-STD",
        barcode: null,
        name: "Standard Diagnostic Service",
        itemType: "SERVICE" as const,
        categoryId: null,
        brandId: null,
        modelId: null,
        costPriceSen: 0,
        sellingPriceSen: 3000,
        isSerialized: false,
        trackStock: false,
        initialQtyKtHq: 0,
      },
      {
        sku: "RET-USED-IP13",
        barcode: null,
        name: "Used iPhone 13 128GB",
        itemType: "RETAIL" as const,
        categoryId: smartphonesId,
        brandId: appleBrandId,
        modelId: iphone13ModelId,
        costPriceSen: 180000,
        sellingPriceSen: 220000,
        isSerialized: true,
        trackStock: true,
        initialQtyKtHq: 0,
      },
    ];

    const itemIdBySku = new Map<string, string>();
    const trackedItems: { id: string; sku: string; isSerialized: boolean; initialQtyKtHq: number }[] = [];
    for (const { initialQtyKtHq, ...item } of itemSeeds) {
      const [row] = await tx
        .insert(catalogItems)
        .values(item)
        .onConflictDoUpdate({
          target: catalogItems.sku,
          set: {
            barcode: item.barcode,
            name: item.name,
            itemType: item.itemType,
            categoryId: item.categoryId,
            brandId: item.brandId,
            modelId: item.modelId,
            costPriceSen: item.costPriceSen,
            sellingPriceSen: item.sellingPriceSen,
            isSerialized: item.isSerialized,
            trackStock: item.trackStock,
          },
        })
        .returning({ id: catalogItems.id });
      if (!row) throw new Error(`Failed to upsert catalog item ${item.sku}`);
      itemIdBySku.set(item.sku, row.id);
      if (item.trackStock) {
        trackedItems.push({ id: row.id, sku: item.sku, isSerialized: item.isSerialized, initialQtyKtHq });
      }
    }

    // 6. Serialized units at KT-HQ
    const ktHqId = outletIdByCode.get("KT-HQ");
    const usedIphoneId = itemIdBySku.get("RET-USED-IP13");
    if (!ktHqId || !usedIphoneId) throw new Error("KT-HQ outlet or serialized item missing");
    for (const imei of ["356938035643809", "356938035643817"]) {
      await tx
        .insert(serializedUnits)
        .values({ itemId: usedIphoneId, outletId: ktHqId, imeiOrSerial: imei, status: "IN_STOCK" })
        .onConflictDoNothing({ target: serializedUnits.imeiOrSerial });
    }

    // 7. outlet_stock rows + opening STOCK_IN ledger entries (only for newly created rows)
    for (const outlet of OUTLET_SEEDS) {
      const outletId = outletIdByCode.get(outlet.code);
      if (!outletId) throw new Error(`Outlet ${outlet.code} missing`);
      for (const item of trackedItems) {
        let qty = 0;
        if (item.isSerialized) {
          const units = await tx
            .select({ id: serializedUnits.id })
            .from(serializedUnits)
            .where(
              and(
                eq(serializedUnits.itemId, item.id),
                eq(serializedUnits.outletId, outletId),
                eq(serializedUnits.status, "IN_STOCK"),
              ),
            );
          qty = units.length;
        } else if (outlet.code === "KT-HQ") {
          qty = item.initialQtyKtHq;
        }

        const [created] = await tx
          .insert(outletStock)
          .values({ outletId, itemId: item.id, quantity: qty })
          .onConflictDoNothing({ target: [outletStock.outletId, outletStock.itemId] })
          .returning({ id: outletStock.id });

        if (created && qty > 0) {
          await tx.insert(stockMovements).values({
            outletId,
            itemId: item.id,
            movementType: "STOCK_IN",
            quantityDelta: qty,
            balanceAfter: qty,
            referenceType: "SEED",
            reason: "Opening stock (seed)",
            performedById: ownerId,
          });
        }
      }
    }
  });

  console.log("Seed complete.");
}

try {
  await seed();
} catch (error) {
  console.error("Seed failed:", error);
  process.exitCode = 1;
} finally {
  await closeDb();
}
