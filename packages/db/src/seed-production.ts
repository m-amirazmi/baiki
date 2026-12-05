/**
 * Production first-run seed: shop settings, the 4 outlets and one OWNER. No demo staff, PINs, taxonomy or stock.
 * Insert-only and idempotent: rows that already exist are left untouched, so re-running never overwrites edits
 * made in the admin app and never resets the owner's password or PIN.
 *
 * Env: SEED_OWNER_EMAIL, SEED_OWNER_PASSWORD (>= 12 chars), SEED_OWNER_PIN (4 digits, not a repeated digit),
 *      SEED_OWNER_NAME (optional, default "AfixGadget Owner").
 * Run: `bun run db:seed:prod` (or `bun src/seed-production.ts` inside the api container).
 */
import { and, eq } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import { closeDb, db } from "./index";
import { accounts, outlets, shopSettings, users } from "./schema";
import { OUTLET_SEEDS, SHOP_SETTINGS_SEED } from "./seed-data";

interface OwnerInput {
  name: string;
  email: string;
  password: string;
  pin: string;
}

function readOwner(): OwnerInput {
  const email = process.env.SEED_OWNER_EMAIL?.trim().toLowerCase() ?? "";
  const password = process.env.SEED_OWNER_PASSWORD ?? "";
  const pin = process.env.SEED_OWNER_PIN ?? "";
  const name = process.env.SEED_OWNER_NAME?.trim() || "AfixGadget Owner";
  const problems: string[] = [];
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) problems.push("SEED_OWNER_EMAIL must be an email address");
  if (password.length < 12) problems.push("SEED_OWNER_PASSWORD must be at least 12 characters");
  if (!/^\d{4}$/.test(pin)) problems.push("SEED_OWNER_PIN must be exactly 4 digits");
  else if (/^(\d)\1{3}$/.test(pin) || pin === "1234") problems.push("SEED_OWNER_PIN must not be a repeated digit or 1234");
  if (email === "owner@afixgadget.my" || password === "Owner1234!") problems.push("Do not reuse the demo owner credentials");
  if (problems.length > 0) throw new Error(`Invalid owner input:\n  - ${problems.join("\n  - ")}`);
  return { name, email, password, pin };
}

async function seedProduction(owner: OwnerInput) {
  await db.transaction(async (tx) => {
    const [settings] = await tx.select({ id: shopSettings.id }).from(shopSettings).limit(1);
    if (settings) console.log("shop_settings: exists, left unchanged");
    else {
      await tx.insert(shopSettings).values(SHOP_SETTINGS_SEED);
      console.log("shop_settings: created (review receipt text and T&C in the admin app)");
    }

    const created = await tx
      .insert(outlets)
      .values(OUTLET_SEEDS.map((o) => ({ ...o, isActive: true })))
      .onConflictDoNothing({ target: outlets.code })
      .returning({ code: outlets.code });
    console.log(`outlets: ${created.length} created, ${OUTLET_SEEDS.length - created.length} already present`);

    const [existing] = await tx.select({ id: users.id, role: users.role }).from(users).where(eq(users.email, owner.email)).limit(1);
    if (existing) {
      if (existing.role !== "OWNER") throw new Error(`${owner.email} exists with role ${existing.role}, not OWNER`);
      console.log(`owner: ${owner.email} exists, password and PIN left unchanged`);
      return;
    }
    const [row] = await tx
      .insert(users)
      .values({
        name: owner.name,
        email: owner.email,
        emailVerified: true,
        role: "OWNER",
        outletId: null,
        status: "ACTIVE",
        pinHash: await Bun.password.hash(owner.pin, { algorithm: "argon2id" }),
      })
      .returning({ id: users.id });
    if (!row) throw new Error("Failed to insert owner");
    const [account] = await tx
      .select({ id: accounts.id })
      .from(accounts)
      .where(and(eq(accounts.providerId, "credential"), eq(accounts.userId, row.id)))
      .limit(1);
    if (!account) {
      await tx.insert(accounts).values({
        providerId: "credential",
        accountId: row.id,
        userId: row.id,
        password: await hashPassword(owner.password),
      });
    }
    console.log(`owner: ${owner.email} created`);
  });
}

try {
  await seedProduction(readOwner());
  console.log("Production seed complete. Add staff, taxonomy and catalog in the admin app or with import:deepsky.");
} catch (error) {
  console.error("Production seed failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await closeDb();
}
