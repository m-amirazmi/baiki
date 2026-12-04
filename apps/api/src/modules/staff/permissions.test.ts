import { describe, expect, test } from "bun:test";
import { HttpError } from "../../lib/errors";
import type { AdminActor } from "../auth/admin-actor";
import { assertCanCreate, assertCanEdit, assertCanSetPin, resolveListOutlet, type StaffTarget } from "./permissions";

const KT = "00000000-0000-7000-8000-000000000001";
const DGN = "00000000-0000-7000-8000-000000000002";
const owner: AdminActor = { userId: "o", role: "owner", outletId: null };
const manager: AdminActor = { userId: "m", role: "outlet_manager", outletId: KT };

const t = (id: string, role: StaffTarget["role"], outletId: string | null): StaffTarget => ({ id, role, outletId });
const floorKt = t("f", "frontdesk", KT);
const floorDgn = t("g", "technician", DGN);
const otherManager = t("m2", "outlet_manager", KT);
const ownerTarget = t("o2", "owner", null);
const self = t("m", "outlet_manager", KT);

function status(fn: () => unknown): number {
  try {
    fn();
    return 200;
  } catch (e) {
    if (e instanceof HttpError) return e.status;
    throw e;
  }
}

describe("list", () => {
  test("owner sees all or filters", () => {
    expect(resolveListOutlet(owner, undefined)).toBeUndefined();
    expect(resolveListOutlet(owner, DGN)).toBe(DGN);
  });
  test("manager forced to own outlet; other outlet 403", () => {
    expect(resolveListOutlet(manager, undefined)).toBe(KT);
    expect(resolveListOutlet(manager, KT)).toBe(KT);
    expect(status(() => resolveListOutlet(manager, DGN))).toBe(403);
  });
});

describe("create", () => {
  test("owner can create anything", () => {
    expect(status(() => assertCanCreate(owner, { role: "owner", outletId: null }))).toBe(200);
    expect(status(() => assertCanCreate(owner, { role: "outlet_manager", outletId: DGN }))).toBe(200);
  });
  test("manager only floor roles in own outlet", () => {
    expect(status(() => assertCanCreate(manager, { role: "technician", outletId: KT }))).toBe(200);
    expect(status(() => assertCanCreate(manager, { role: "frontdesk", outletId: KT }))).toBe(200);
    expect(status(() => assertCanCreate(manager, { role: "frontdesk", outletId: DGN }))).toBe(403);
    expect(status(() => assertCanCreate(manager, { role: "outlet_manager", outletId: KT }))).toBe(403);
    expect(status(() => assertCanCreate(manager, { role: "owner", outletId: null }))).toBe(403);
  });
});

describe("edit others", () => {
  test("owner can edit anything", () => {
    expect(status(() => assertCanEdit(owner, floorDgn, { outletId: KT, role: "frontdesk" }))).toBe(200);
    expect(status(() => assertCanEdit(owner, otherManager, { password: "Password123!" }))).toBe(200);
  });
  test("manager: floor staff in own outlet, limited fields", () => {
    expect(status(() => assertCanEdit(manager, floorKt, { name: "x", phone: "60123456789", status: "INACTIVE" }))).toBe(200);
    expect(status(() => assertCanEdit(manager, floorKt, { role: "technician" }))).toBe(200);
    expect(status(() => assertCanEdit(manager, floorKt, { role: "outlet_manager" }))).toBe(403);
    expect(status(() => assertCanEdit(manager, floorKt, { outletId: DGN }))).toBe(403);
    expect(status(() => assertCanEdit(manager, floorKt, { password: "Password123!" }))).toBe(403);
  });
  test("manager: invisible targets are 404, peers are 403", () => {
    expect(status(() => assertCanEdit(manager, floorDgn, { name: "x" }))).toBe(404);
    expect(status(() => assertCanEdit(manager, ownerTarget, { name: "x" }))).toBe(404);
    expect(status(() => assertCanEdit(manager, otherManager, { name: "x" }))).toBe(403);
  });
});

describe("edit self", () => {
  test("manager may change profile and password only", () => {
    expect(status(() => assertCanEdit(manager, self, { name: "x", phone: "60123456789", email: "a@b.co", password: "Password123!" }))).toBe(200);
    expect(status(() => assertCanEdit(manager, self, { role: "owner" }))).toBe(403);
    expect(status(() => assertCanEdit(manager, self, { status: "INACTIVE" }))).toBe(403);
    expect(status(() => assertCanEdit(manager, self, { outletId: DGN }))).toBe(403);
  });
  test("owner may edit self", () => {
    expect(status(() => assertCanEdit(owner, t("o", "owner", null), { status: "INACTIVE" }))).toBe(200);
  });
});

describe("set pin", () => {
  test("owner any", () => {
    expect(status(() => assertCanSetPin(owner, ownerTarget))).toBe(200);
    expect(status(() => assertCanSetPin(owner, otherManager))).toBe(200);
  });
  test("manager: self or own-outlet floor staff", () => {
    expect(status(() => assertCanSetPin(manager, self))).toBe(200);
    expect(status(() => assertCanSetPin(manager, floorKt))).toBe(200);
    expect(status(() => assertCanSetPin(manager, otherManager))).toBe(403);
    expect(status(() => assertCanSetPin(manager, floorDgn))).toBe(404);
    expect(status(() => assertCanSetPin(manager, ownerTarget))).toBe(404);
  });
});
