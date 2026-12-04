import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import type { ShopSettings } from "@baiki/shared";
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
let original: ShopSettings;

const admin = (jar: Jar | undefined, method: string, body?: unknown) =>
  req(method, "/api/shop/settings", { jar, body, origin: ADMIN_ORIGIN });

beforeAll(async () => {
  owner = await signIn(OWNER_EMAIL, OWNER_PASSWORD);
  manager = await signIn(MANAGER_EMAIL, MANAGER_PASSWORD);
  original = await json<ShopSettings>(await admin(owner, "GET"));
});
afterAll(async () => {
  await admin(owner, "PATCH", {
    receiptHeader: original.receiptHeader ?? "",
    receiptFooter: original.receiptFooter ?? "",
    tncContent: original.tncContent,
  });
});

describe("shop settings", () => {
  test("GET requires auth; admin manager can read", async () => {
    expect((await admin(undefined, "GET")).status).toBe(401);
    expect((await admin(manager, "GET")).status).toBe(200);
  });

  test("PATCH is owner-only", async () => {
    expect((await admin(manager, "PATCH", { receiptHeader: "x" })).status).toBe(403);
    expect((await admin(undefined, "PATCH", { receiptHeader: "x" })).status).toBe(401);
  });

  test("owner patches fields; empty string nulls; invalid rejected; row stays single", async () => {
    const res = await admin(owner, "PATCH", { receiptHeader: " Hello ", receiptFooter: "", tncContent: "New T&C" });
    expect(res.status).toBe(200);
    const body = await json<ShopSettings>(res);
    expect(body.receiptHeader).toBe("Hello");
    expect(body.receiptFooter).toBeNull();
    expect(body.tncContent).toBe("New T&C");
    expect(body.id).toBe(original.id);
    expect((await admin(owner, "PATCH", { tncContent: "" })).status).toBe(400);
  });

  test("unlocked counter staff can read", async () => {
    const jar = await bindTerminal("KT-HQ");
    expect((await unlock(jar, "3333")).status).toBe(200);
    expect((await req("GET", "/api/shop/settings", { jar, origin: COUNTER_ORIGIN })).status).toBe(200);
  });
});
