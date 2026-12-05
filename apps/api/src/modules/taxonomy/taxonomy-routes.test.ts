import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { eq, like } from "drizzle-orm";
import { db } from "@baiki/db";
import { categories, outlets } from "@baiki/db/schema";
import type { CategoryTree, OutletDto } from "@baiki/shared";
import {
  ADMIN_ORIGIN,
  bindTerminal,
  COUNTER_ORIGIN,
  type Jar,
  json,
  MANAGER_EMAIL,
  MANAGER_PASSWORD,
  OWNER_EMAIL,
  OWNER_PASSWORD,
  req,
  signIn,
  unlock,
} from "../../test/helpers";

let owner: Jar;
let manager: Jar;
const slug = `test-cat-${Date.now()}`;

beforeAll(async () => {
  owner = await signIn(OWNER_EMAIL, OWNER_PASSWORD);
  manager = await signIn(MANAGER_EMAIL, MANAGER_PASSWORD);
});
afterAll(async () => {
  await db.delete(categories).where(like(categories.slug, "test-cat-%"));
  await db.delete(outlets).where(like(outlets.code, "TST%"));
});

const admin = (jar: Jar | undefined, method: string, path: string, body?: unknown) =>
  req(method, `/api${path}`, { jar, body, origin: ADMIN_ORIGIN });
const errCode = async (res: Response) => (await json<{ error: { code: string } }>(res)).error.code;

describe("taxonomy", () => {
  test("scope query is required and validated", async () => {
    expect((await req("GET", "/api/taxonomy/categories")).status).toBe(400);
    expect((await req("GET", "/api/taxonomy/categories?scope=nope")).status).toBe(400);
  });

  test("seeded REPAIR scope returns nested brands and models", async () => {
    const res = await req("GET", "/api/taxonomy/categories?scope=REPAIR");
    expect(res.status).toBe(200);
    const tree = await json<CategoryTree[]>(res);
    expect(tree.some((c) => c.brands.length > 0 && c.brands.some((b) => b.models.length > 0))).toBe(true);
  });

  test("writes require admin role; unauthenticated 401", async () => {
    const body = { name: "X", slug, scopes: ["POS"] };
    expect((await admin(undefined, "POST", "/taxonomy/categories", body)).status).toBe(401);
  });

  test("category/brand/model lifecycle with scope filtering and inactive hiding", async () => {
    const created = await admin(manager, "POST", "/taxonomy/categories", {
      name: "Test Cat",
      slug,
      scopes: ["POS"],
    });
    expect(created.status).toBe(201);
    const cat = await json<CategoryTree>(created);

    expect(await errCode(await admin(manager, "POST", "/taxonomy/categories", { name: "D", slug, scopes: ["POS"] }))).toBe(
      "CATEGORY_SLUG_TAKEN",
    );

    const brandRes = await admin(manager, "POST", "/taxonomy/brands", { categoryId: cat.id, name: "B1" });
    expect(brandRes.status).toBe(201);
    const brand = await json<{ id: string }>(brandRes);
    expect((await admin(manager, "POST", "/taxonomy/brands", { categoryId: cat.id, name: "B1" })).status).toBe(409);
    const modelRes = await admin(manager, "POST", "/taxonomy/models", { brandId: brand.id, name: "M1" });
    expect(modelRes.status).toBe(201);
    const model = await json<{ id: string }>(modelRes);

    const posTree = await json<CategoryTree[]>(await req("GET", "/api/taxonomy/categories?scope=POS"));
    expect(posTree.find((c) => c.id === cat.id)?.brands[0]?.models[0]?.id).toBe(model.id);
    const repairTree = await json<CategoryTree[]>(await req("GET", "/api/taxonomy/categories?scope=REPAIR"));
    expect(repairTree.some((c) => c.id === cat.id)).toBe(false);

    const added = await admin(manager, "POST", `/taxonomy/categories/${cat.id}/scopes`, { scope: "REPAIR" });
    expect((await json<CategoryTree>(added)).scopes.sort()).toEqual(["POS", "REPAIR"]);
    const removed = await admin(manager, "DELETE", `/taxonomy/categories/${cat.id}/scopes/POS`);
    expect((await json<CategoryTree>(removed)).scopes).toEqual(["REPAIR"]);

    expect((await admin(manager, "PATCH", `/taxonomy/models/${model.id}`, { isActive: false })).status).toBe(200);
    const after = await json<CategoryTree[]>(await req("GET", "/api/taxonomy/categories?scope=REPAIR"));
    expect(after.find((c) => c.id === cat.id)?.brands[0]?.models).toEqual([]);
    const adminTree = await json<CategoryTree[]>(await admin(manager, "GET", "/taxonomy/admin/categories"));
    expect(adminTree.find((c) => c.id === cat.id)?.brands[0]?.models.length).toBe(1);

    expect((await admin(manager, "PATCH", `/taxonomy/categories/${cat.id}`, { isActive: false })).status).toBe(200);
    expect(
      (await json<CategoryTree[]>(await req("GET", "/api/taxonomy/categories?scope=REPAIR"))).some((c) => c.id === cat.id),
    ).toBe(false);
    expect((await admin(manager, "PATCH", `/taxonomy/brands/${crypto.randomUUID()}`, { name: "n" })).status).toBe(404);
    expect((await admin(manager, "POST", "/taxonomy/brands", { categoryId: crypto.randomUUID(), name: "n" })).status).toBe(404);
  });

  test("counter terminal cannot write taxonomy", async () => {
    const counter = await bindTerminal("KT-HQ");
    const res = await req("POST", "/api/taxonomy/categories", {
      jar: counter,
      origin: COUNTER_ORIGIN,
      body: { name: "X", slug: `${slug}-c`, scopes: ["POS"] },
    });
    expect([401, 403]).toContain(res.status);
  });
});

describe("outlets", () => {
  test("owner creates/updates; manager forbidden; duplicate code 409", async () => {
    expect((await admin(manager, "POST", "/outlets", { code: "TST", name: "Test" })).status).toBe(403);
    const created = await admin(owner, "POST", "/outlets", { code: "TST", name: "Test", address: " Addr " });
    expect(created.status).toBe(201);
    const outlet = await json<OutletDto>(created);
    expect(outlet.address).toBe("Addr");
    expect((await admin(owner, "POST", "/outlets", { code: "TST", name: "Dup" })).status).toBe(409);
    expect((await admin(owner, "POST", "/outlets", { code: "bad code", name: "x" })).status).toBe(400);

    const patched = await json<OutletDto>(await admin(owner, "PATCH", `/outlets/${outlet.id}`, { isActive: false }));
    expect(patched.isActive).toBe(false);
    const active = await json<OutletDto[]>(await req("GET", "/api/outlets"));
    expect(active.some((o) => o.id === outlet.id)).toBe(false);
    const all = await json<OutletDto[]>(await admin(owner, "GET", "/outlets/all"));
    expect(all.some((o) => o.id === outlet.id)).toBe(true);
    expect((await admin(owner, "PATCH", `/outlets/${crypto.randomUUID()}`, { name: "n" })).status).toBe(404);
    await db.update(outlets).set({ isActive: false }).where(eq(outlets.code, "TST"));
  });
});

describe("counter brand/model CRUD (owner PIN only)", () => {
  const counter = (jar: Jar, method: string, path: string, body?: unknown) =>
    req(method, `/api/taxonomy/counter${path}`, { jar, body, origin: COUNTER_ORIGIN });

  test("front desk is forbidden, owner can create, rename and remove", async () => {
    const category = await json<CategoryTree>(
      await admin(owner, "POST", "/taxonomy/categories", { name: "CRUD", slug: `${slug}-crud`, scopes: ["REPAIR"] }),
    );
    const desk = await bindTerminal("KT-HQ");
    expect((await unlock(desk, "3333")).status).toBe(200);
    const body = { categoryId: category.id, name: "Nokia" };
    expect((await counter(desk, "POST", "/brands", body)).status).toBe(403);

    const boss = await bindTerminal("KT-HQ");
    expect((await unlock(boss, "1111")).status).toBe(200);
    const created = await counter(boss, "POST", "/brands", body);
    expect(created.status).toBe(201);
    const brand = await json<{ id: string; name: string }>(created);
    expect((await counter(boss, "POST", "/brands", body)).status).toBe(409);

    const model = await json<{ id: string }>(await counter(boss, "POST", "/models", { brandId: brand.id, name: "3310" }));
    expect((await counter(desk, "PATCH", `/models/${model.id}`, { name: "x" })).status).toBe(403);
    const renamed = await json<{ name: string }>(await counter(boss, "PATCH", `/models/${model.id}`, { name: "3310 (2017)" }));
    expect(renamed.name).toBe("3310 (2017)");

    expect((await counter(desk, "DELETE", `/brands/${brand.id}`)).status).toBe(403);
    expect((await counter(boss, "DELETE", `/models/${model.id}`)).status).toBe(200);
    expect((await counter(boss, "DELETE", `/brands/${brand.id}`)).status).toBe(200);
    const tree = await json<CategoryTree[]>(await req("GET", "/api/taxonomy/categories?scope=REPAIR"));
    expect(tree.find((c) => c.id === category.id)?.brands ?? []).toHaveLength(0);
  });
});
