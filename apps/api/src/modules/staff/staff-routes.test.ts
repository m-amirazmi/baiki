import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import type { StaffDto } from "@baiki/shared";
import {
  ADMIN_ORIGIN,
  bindTerminal,
  cleanup,
  type Jar,
  json,
  MANAGER_EMAIL,
  MANAGER_PASSWORD,
  OWNER_EMAIL,
  OWNER_PASSWORD,
  outletIdByCode,
  randomTestPin,
  req,
  resetLimiters,
  signIn,
  unlock,
} from "../../test/helpers";

let owner: Jar;
let manager: Jar;
let kt: string;
let dgn: string;

beforeAll(async () => {
  await cleanup();
  owner = await signIn(OWNER_EMAIL, OWNER_PASSWORD);
  manager = await signIn(MANAGER_EMAIL, MANAGER_PASSWORD);
  kt = await outletIdByCode("KT-HQ");
  dgn = await outletIdByCode("DGN");
});
afterAll(cleanup);
afterEach(resetLimiters);

const call = (jar: Jar | undefined, method: string, path: string, body?: unknown, origin: string | null = ADMIN_ORIGIN) =>
  req(method, `/api/staff${path}`, { jar, body, origin });
const errCode = async (res: Response) => (await json<{ error: { code: string } }>(res)).error.code;
const floorBody = (over: Record<string, unknown> = {}) => ({
  name: "TEST-new",
  role: "TECHNICIAN",
  outletId: dgn,
  pin: randomTestPin(),
  ...over,
});

describe("auth", () => {
  test("401 without a session, even with counter cookies", async () => {
    expect((await call(undefined, "GET", "")).status).toBe(401);
    const counter = await bindTerminal("KT-HQ");
    await unlock(counter, "2222");
    expect((await call(counter, "GET", "")).status).toBe(401);
  });

  test("evil Origin is 403", async () => {
    expect((await call(owner, "POST", "", floorBody(), "http://evil.test")).status).toBe(403);
  });
});

describe("list", () => {
  test("owner list never leaks secrets; seed users have PINs", async () => {
    const res = await call(owner, "GET", "");
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).not.toMatch(/pinHash|pin_hash|argon2|"password"/);
    const rows = JSON.parse(text) as StaffDto[];
    for (const email of ["owner@afixgadget.my", "tech.kt@afixgadget.my"]) {
      expect(rows.find((r) => r.email === email)?.hasPin).toBe(true);
    }
    expect(rows.find((r) => r.email === OWNER_EMAIL)?.hasPassword).toBe(true);
  });

  test("manager sees only KT-HQ; other outlet is 403", async () => {
    const rows = await json<StaffDto[]>(await call(manager, "GET", ""));
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.outletId === kt)).toBe(true);
    expect((await call(manager, "GET", `?outletId=${dgn}`)).status).toBe(403);
  });
});

describe("create", () => {
  test("floor staff without email/password, PIN unlocks on its outlet terminal", async () => {
    const body = floorBody();
    const res = await call(owner, "POST", "", body);
    expect(res.status).toBe(201);
    const dto = await json<StaffDto>(res);
    expect(dto.email).toBeNull();
    expect(dto.hasPassword).toBe(false);
    expect(dto.hasPin).toBe(true);
    const terminal = await bindTerminal("DGN");
    const out = await unlock(terminal, body.pin);
    expect(out.status).toBe(200);
    expect((await json<{ staff: { id: string } }>(out)).staff.id).toBe(dto.id);
  });

  test("PIN conflicts follow outlet-plus-owner scoping", async () => {
    expect((await call(owner, "POST", "", floorBody({ outletId: kt, pin: "3333" }))).status).toBe(409);
    expect((await call(owner, "POST", "", floorBody({ pin: "1111" }))).status).toBe(409);
    const ok = await call(owner, "POST", "", floorBody({ pin: "3333" }));
    expect(ok.status).toBe(201);
    const ownerBody = floorBody({ role: "OWNER", outletId: null, pin: "3333", email: `test+${Bun.randomUUIDv7()}@example.test`, password: "Password123!" });
    const res = await call(owner, "POST", "", ownerBody);
    expect(res.status).toBe(409);
    expect(await errCode(res)).toBe("PIN_CONFLICT");
  });

  test("validation and lookups", async () => {
    const email = `test+${Bun.randomUUIDv7()}@example.test`;
    const cases: [Record<string, unknown>, number][] = [
      [floorBody({ role: "OWNER", outletId: null, email }), 400],
      [floorBody({ password: "Password123!" }), 400],
      [floorBody({ outletId: null }), 400],
      [floorBody({ role: "OWNER", email, password: "Password123!" }), 400],
      [floorBody({ email: "x@floor.baiki.invalid" }), 400],
      [floorBody({ outletId: Bun.randomUUIDv7() }), 404],
    ];
    for (const [body, expected] of cases) expect((await call(owner, "POST", "", body)).status).toBe(expected);
    expect((await call(owner, "POST", "", floorBody({ email }))).status).toBe(201);
    const dup = await call(owner, "POST", "", floorBody({ email }));
    expect(dup.status).toBe(409);
    expect(await errCode(dup)).toBe("EMAIL_TAKEN");
  });

  test("manager can create only floor staff in own outlet", async () => {
    const email = `test+${Bun.randomUUIDv7()}@example.test`;
    expect((await call(manager, "POST", "", floorBody({ role: "OWNER", outletId: null, email, password: "Password123!" }))).status).toBe(403);
    expect((await call(manager, "POST", "", floorBody({ role: "OUTLET_MANAGER", outletId: kt, email, password: "Password123!" }))).status).toBe(403);
    expect((await call(manager, "POST", "", floorBody({ outletId: dgn }))).status).toBe(403);
    expect((await call(manager, "POST", "", floorBody({ outletId: kt }))).status).toBe(201);
  });

  test("concurrent same-PIN creates yield one 201 and one 409", async () => {
    const pin = randomTestPin();
    const results = await Promise.all([
      call(owner, "POST", "", floorBody({ pin })),
      call(owner, "POST", "", floorBody({ pin })),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
  });
});
