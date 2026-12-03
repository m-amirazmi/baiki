import { randomBytes, scryptSync } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "./index";
import {
  accounts,
  brands,
  catalogItems,
  categories,
  categoryScopes,
  models,
  outlets,
  outletStock,
  repairIssues,
  shopSettings,
  stockMovements,
  users,
} from "./schema";

function hashScryptSecret(secret: string): string {
  const salt = randomBytes(16).toString("hex");
  const key = scryptSync(secret.normalize("NFKC"), salt, 64, {
    N: 16384,
    r: 16,
    p: 1,
    maxmem: 128 * 16384 * 16 * 2,
  }).toString("hex");
  return `${salt}:${key}`;
}

async function seed() {
  console.log("Seeding AfixGadget database...");

  // 1. Singleton shop_settings
  const settingsPayload = {
    shopName: "AfixGadget",
    registrationNo: "202403000000",
    phone: "60199000001",
    email: "admin@afixgadget.my",
    website: "https://afixgadget.merazmi.com",
    receiptHeader: "AFIXGADGET SMARTPHONE REPAIR & ACCESSORIES",
    receiptFooter:
      "Thank you for choosing AfixGadget!\nTrack your repair live via the QR code above.",
    tncContent: [
      "1. Devices left uncollected for more than 60 days after READY notification may be disposed of to recover storage and part costs.",
      "2. AfixGadget is not responsible for pre-existing data loss; customers are advised to back up data prior to repair.",
      "3. Liquid-damaged or dead-on-arrival devices carry diagnostic risk during board-level inspection.",
      "4. Warranty covers only the specific replaced component and excludes physical impact, cracks, or subsequent liquid exposure.",
    ].join("\n"),
    currency: "MYR" as const,
    taxRate: "0.00",
  };

  const existingSettings = await db.query.shopSettings.findFirst();
  if (existingSettings) {
    await db
      .update(shopSettings)
      .set(settingsPayload)
      .where(eq(shopSettings.id, existingSettings.id));
  } else {
    await db.insert(shopSettings).values(settingsPayload);
  }

  // 2. Outlets: AfixGadget HQ & Branch B
  const outletSeeds = [
    {
      code: "HQ",
      name: "AfixGadget HQ",
      type: "HQ" as const,
      address: "Lot 12, Jalan Sultan Ismail, 20200 Kuala Terengganu, Terengganu",
      phone: "60199000001",
    },
    {
      code: "BR-B",
      name: "AfixGadget Branch B",
      type: "OUTLET" as const,
      address: "No. 8, Jalan Besar, 23000 Dungun, Terengganu",
      phone: "60199000002",
    },
  ];

  const outletMap = new Map<string, string>();
  for (const item of outletSeeds) {
    const [row] = await db
      .insert(outlets)
      .values({
        code: item.code,
        name: item.name,
        type: item.type,
        address: item.address,
        phone: item.phone,
        status: "ACTIVE",
      })
      .onConflictDoUpdate({
        target: outlets.code,
        set: {
          name: item.name,
          type: item.type,
          address: item.address,
          phone: item.phone,
          status: "ACTIVE",
        },
      })
      .returning({ id: outlets.id, code: outlets.code });

    if (!row) {
      throw new Error(`Failed to upsert outlet: ${item.code}`);
    }

    outletMap.set(row.code, row.id);
  }

  const hqId = outletMap.get("HQ");
  const branchBId = outletMap.get("BR-B");
  if (!hqId || !branchBId) {
    throw new Error("Missing seeded HQ or Branch B outlet ID");
  }

  // 3. Owner + Floor Staff (idempotent via email)
  const staffSeeds = [
    {
      email: "owner@afixgadget.my",
      name: "Afix (Owner)",
      role: "OWNER" as const,
      outletId: hqId,
      phone: "60199000001",
      password: "Password123!",
      pin: "1111",
    },
    {
      email: "manager.hq@afixgadget.my",
      name: "Hafiz (HQ Manager)",
      role: "OUTLET_MANAGER" as const,
      outletId: hqId,
      phone: "60199000011",
      password: "Password123!",
      pin: "2222",
    },
    {
      email: "counter.hq@afixgadget.my",
      name: "Aina (HQ Counter)",
      role: "FRONTDESK" as const,
      outletId: hqId,
      phone: "60199000012",
      password: null,
      pin: "3333",
    },
    {
      email: "tech.hq@afixgadget.my",
      name: "Danial (HQ Tech)",
      role: "TECHNICIAN" as const,
      outletId: hqId,
      phone: "60199000013",
      password: null,
      pin: "4444",
    },
    {
      email: "counter.brb@afixgadget.my",
      name: "Nadia (Branch B Counter)",
      role: "FRONTDESK" as const,
      outletId: branchBId,
      phone: "60199000021",
      password: null,
      pin: "5555",
    },
    {
      email: "tech.brb@afixgadget.my",
      name: "Zul (Branch B Tech)",
      role: "TECHNICIAN" as const,
      outletId: branchBId,
      phone: "60199000022",
      password: null,
      pin: "6666",
    },
  ];

  let ownerUserId: string | undefined;

  for (const staff of staffSeeds) {
    const existing = await db.query.users.findFirst({
      where: eq(users.email, staff.email),
    });

    let userId: string;
    if (existing) {
      userId = existing.id;
      await db
        .update(users)
        .set({
          name: staff.name,
          role: staff.role,
          outletId: staff.outletId,
          phone: staff.phone,
          status: "ACTIVE",
        })
        .where(eq(users.id, userId));
    } else {
      const [inserted] = await db
        .insert(users)
        .values({
          name: staff.name,
          email: staff.email,
          emailVerified: true,
          role: staff.role,
          outletId: staff.outletId,
          phone: staff.phone,
          pinHash: hashScryptSecret(staff.pin),
          status: "ACTIVE",
        })
        .returning({ id: users.id });

      if (!inserted) {
        throw new Error(`Failed to insert staff user: ${staff.email}`);
      }

      userId = inserted.id;
    }

    if (staff.role === "OWNER") {
      ownerUserId = userId;
    }

    if (staff.password) {
      const existingAccount = await db.query.accounts.findFirst({
        where: and(eq(accounts.userId, userId), eq(accounts.providerId, "credential")),
      });

      if (!existingAccount) {
        await db.insert(accounts).values({
          accountId: userId,
          providerId: "credential",
          userId,
          password: hashScryptSecret(staff.password),
        });
      }
    }
  }

  if (!ownerUserId) {
    throw new Error("Missing seeded owner user ID");
  }

  // 4. Starter Visual Taxonomy (Categories, Scopes, Brands, Models)
  const taxonomySeeds = [
    {
      name: "Smartphones",
      slug: "smartphones",
      scopes: ["REPAIR", "POS"] as const,
      sortOrder: 1,
      brands: [
        {
          name: "Apple",
          sortOrder: 1,
          models: ["iPhone 13", "iPhone 14", "iPhone 15 Pro", "iPhone 15 Pro Max"],
        },
        {
          name: "Samsung",
          sortOrder: 2,
          models: ["Galaxy S23 Ultra", "Galaxy S24 Ultra", "Galaxy A55 5G"],
        },
        {
          name: "Xiaomi",
          sortOrder: 3,
          models: ["Redmi Note 13 Pro", "Xiaomi 14"],
        },
      ],
    },
    {
      name: "Tablets",
      slug: "tablets",
      scopes: ["REPAIR"] as const,
      sortOrder: 2,
      brands: [
        {
          name: "Apple",
          sortOrder: 1,
          models: ["iPad Air 5", "iPad Pro 11", "iPad 10th Gen"],
        },
      ],
    },
    {
      name: "Accessories & Protection",
      slug: "accessories-protection",
      scopes: ["POS"] as const,
      sortOrder: 3,
      brands: [
        {
          name: "AfixGadget House Brand",
          sortOrder: 1,
          models: ["Universal"],
        },
      ],
    },
  ];

  let iphone14ModelId: string | null = null;
  let smartphonesCatId: string | null = null;
  let accessoriesCatId: string | null = null;

  for (const cat of taxonomySeeds) {
    const [catRow] = await db
      .insert(categories)
      .values({
        name: cat.name,
        slug: cat.slug,
        sortOrder: cat.sortOrder,
        status: "ACTIVE",
      })
      .onConflictDoUpdate({
        target: categories.slug,
        set: { name: cat.name, sortOrder: cat.sortOrder, status: "ACTIVE" },
      })
      .returning({ id: categories.id });

    if (!catRow) {
      throw new Error(`Failed to upsert category: ${cat.slug}`);
    }

    if (cat.slug === "smartphones") smartphonesCatId = catRow.id;
    if (cat.slug === "accessories-protection") accessoriesCatId = catRow.id;

    for (const scope of cat.scopes) {
      await db
        .insert(categoryScopes)
        .values({ categoryId: catRow.id, scope })
        .onConflictDoNothing();
    }

    for (const brand of cat.brands) {
      const [brandRow] = await db
        .insert(brands)
        .values({
          categoryId: catRow.id,
          name: brand.name,
          sortOrder: brand.sortOrder,
          status: "ACTIVE",
        })
        .onConflictDoUpdate({
          target: [brands.categoryId, brands.name],
          set: { sortOrder: brand.sortOrder, status: "ACTIVE" },
        })
        .returning({ id: brands.id });

      if (!brandRow) {
        throw new Error(`Failed to upsert brand: ${brand.name}`);
      }

      for (const [idx, modelName] of brand.models.entries()) {
        const [modelRow] = await db
          .insert(models)
          .values({
            brandId: brandRow.id,
            name: modelName,
            sortOrder: idx + 1,
            status: "ACTIVE",
          })
          .onConflictDoUpdate({
            target: [models.brandId, models.name],
            set: { sortOrder: idx + 1, status: "ACTIVE" },
          })
          .returning({ id: models.id });

        if (!modelRow) {
          throw new Error(`Failed to upsert model: ${modelName}`);
        }

        if (modelName === "iPhone 14") {
          iphone14ModelId = modelRow.id;
        }
      }
    }
  }

  // 5. Starter Predefined Repair Issues (Global + Category-scoped)
  const issueSeeds = [
    {
      categoryId: null,
      name: "Cracked / Broken Screen",
      defaultEstimatedPrice: "250.00",
      sortOrder: 1,
    },
    {
      categoryId: null,
      name: "Battery Drain / Swollen",
      defaultEstimatedPrice: "120.00",
      sortOrder: 2,
    },
    {
      categoryId: null,
      name: "Charging Port Not Working",
      defaultEstimatedPrice: "95.00",
      sortOrder: 3,
    },
    {
      categoryId: null,
      name: "Water / Liquid Damage",
      defaultEstimatedPrice: "150.00",
      sortOrder: 4,
    },
    {
      categoryId: null,
      name: "No Power / Dead Motherboard",
      defaultEstimatedPrice: "180.00",
      sortOrder: 5,
    },
    {
      categoryId: smartphonesCatId,
      name: "Face ID / Touch ID Fault",
      defaultEstimatedPrice: "160.00",
      sortOrder: 6,
    },
    {
      categoryId: smartphonesCatId,
      name: "Back Glass Cracked",
      defaultEstimatedPrice: "140.00",
      sortOrder: 7,
    },
  ];

  for (const issue of issueSeeds) {
    const existingIssue = await db.query.repairIssues.findFirst({
      where: and(
        issue.categoryId === null
          ? isNull(repairIssues.categoryId)
          : eq(repairIssues.categoryId, issue.categoryId),
        eq(repairIssues.name, issue.name),
      ),
    });

    if (existingIssue) {
      await db
        .update(repairIssues)
        .set({
          defaultEstimatedPrice: issue.defaultEstimatedPrice,
          sortOrder: issue.sortOrder,
          status: "ACTIVE",
        })
        .where(eq(repairIssues.id, existingIssue.id));
    } else {
      await db.insert(repairIssues).values({
        categoryId: issue.categoryId,
        name: issue.name,
        defaultEstimatedPrice: issue.defaultEstimatedPrice,
        sortOrder: issue.sortOrder,
        status: "ACTIVE",
      });
    }
  }

  // 6. Starter Unified Catalog & Multi-Branch Stock
  const catalogSeeds = [
    {
      sku: "PART-IP14-OLED",
      barcode: "880000100001",
      name: "iPhone 14 Soft OLED Screen Assembly",
      type: "PART" as const,
      categoryId: smartphonesCatId,
      modelId: iphone14ModelId,
      costPrice: "165.00",
      sellingPrice: "320.00",
      trackStock: true,
      hqQty: 8,
      branchBQty: 3,
    },
    {
      sku: "RET-TG-IP14",
      barcode: "880000200001",
      name: "AfixGadget Privacy Tempered Glass (iPhone 14)",
      type: "RETAIL" as const,
      categoryId: accessoriesCatId,
      modelId: iphone14ModelId,
      costPrice: "4.50",
      sellingPrice: "25.00",
      trackStock: true,
      hqQty: 25,
      branchBQty: 15,
    },
    {
      sku: "SRV-DIAG-STD",
      barcode: null,
      name: "Standard Hardware & Board Diagnostic Fee",
      type: "SERVICE" as const,
      categoryId: smartphonesCatId,
      modelId: null,
      costPrice: "0.00",
      sellingPrice: "30.00",
      trackStock: false,
      hqQty: 0,
      branchBQty: 0,
    },
  ];

  for (const item of catalogSeeds) {
    const [catItem] = await db
      .insert(catalogItems)
      .values({
        sku: item.sku,
        barcode: item.barcode,
        name: item.name,
        type: item.type,
        categoryId: item.categoryId,
        modelId: item.modelId,
        costPrice: item.costPrice,
        sellingPrice: item.sellingPrice,
        trackStock: item.trackStock,
        status: "ACTIVE",
      })
      .onConflictDoUpdate({
        target: catalogItems.sku,
        set: {
          name: item.name,
          costPrice: item.costPrice,
          sellingPrice: item.sellingPrice,
          status: "ACTIVE",
        },
      })
      .returning({ id: catalogItems.id });

    if (!catItem) {
      throw new Error(`Failed to upsert catalog item: ${item.sku}`);
    }

    if (item.trackStock) {
      const branchAllocations = [
        { outletId: hqId, qty: item.hqQty },
        { outletId: branchBId, qty: item.branchBQty },
      ];

      for (const alloc of branchAllocations) {
        const existingStock = await db.query.outletStock.findFirst({
          where: and(
            eq(outletStock.outletId, alloc.outletId),
            eq(outletStock.catalogItemId, catItem.id),
          ),
        });

        if (!existingStock) {
          await db.insert(outletStock).values({
            outletId: alloc.outletId,
            catalogItemId: catItem.id,
            quantity: alloc.qty,
          });

          await db.insert(stockMovements).values({
            outletId: alloc.outletId,
            catalogItemId: catItem.id,
            type: "STOCK_IN",
            quantityDelta: alloc.qty,
            balanceAfter: alloc.qty,
            referenceType: "SEED",
            staffId: ownerUserId,
            notes: "Initial seed opening balance",
          });
        }
      }
    }
  }

  console.log("Seed complete: AfixGadget HQ & Branch B ready.");
}

seed()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(() => {
    process.exit(0);
  });
