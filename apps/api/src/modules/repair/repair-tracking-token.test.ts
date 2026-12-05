import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { count, eq, inArray, like } from "drizzle-orm";
import { db } from "@baiki/db";
import { customers, repairAttachments, repairStatusLogs, repairTickets } from "@baiki/db/schema";
import { generateRepairToken, REPAIR_TOKEN_REGEX, type RepairDetail } from "@baiki/shared";
import { cleanup as cleanupStaff, json, type Jar } from "../../test/helpers";
import { cleanupRepairs, counterCall, counterJar, RUN, SIG } from "./repair-test-utils";
import { req } from "../../test/helpers";

const PREFIX = `trk-${RUN}-`;
let seq = 0;
const mid = () => `${PREFIX}${++seq}`;
const phone = () => `0197${RUN.slice(-4)}${String(seq).padStart(3, "0")}`;
let counter: Jar;

beforeAll(async () => {
  counter = await counterJar();
});
afterAll(async () => {
  const rows = await db
    .select({ id: repairTickets.id, customerId: repairTickets.customerId })
    .from(repairTickets)
    .where(like(repairTickets.clientMutationId, `${PREFIX}%`));
  const ids = rows.map((r) => r.id);
  if (ids.length > 0) {
    await db.delete(repairAttachments).where(inArray(repairAttachments.ticketId, ids));
    await db.delete(repairStatusLogs).where(inArray(repairStatusLogs.ticketId, ids));
    await db.delete(repairTickets).where(inArray(repairTickets.id, ids));
    await db.delete(customers).where(inArray(customers.id, rows.map((r) => r.customerId)));
  }
  await cleanupRepairs();
  await cleanupStaff();
});

const body = (over: Record<string, unknown> = {}) => ({
  clientMutationId: mid(),
  customer: { name: "Track Cust", phone: phone() },
  deviceLabel: `TRKDEV-${RUN}`,
  reportedIssue: "Dead screen",
  customerSignature: SIG,
  signedAt: new Date().toISOString(),
  ...over,
});
const post = (jar: Jar, b: unknown) => counterCall(jar, "POST", "/repairs", b);
const rowsByMutation = (id: string) => db.select().from(repairTickets).where(eq(repairTickets.clientMutationId, id));

describe("client tracking token on intake", () => {
  test("omitted token is generated server-side", async () => {
    const res = await post(counter, body());
    expect(res.status).toBe(201);
    expect(REPAIR_TOKEN_REGEX.test((await json<RepairDetail>(res)).trackingToken)).toBe(true);
  });

  test("valid client token is kept and resolves publicly", async () => {
    const token = generateRepairToken();
    const b = body({ trackingToken: token });
    const res = await post(counter, b);
    expect(res.status).toBe(201);
    const r = await json<RepairDetail>(res);
    expect(r.trackingToken).toBe(token);
    const [row] = await rowsByMutation(b.clientMutationId);
    expect(row?.trackingToken).toBe(token);
    expect((await req("GET", `/api/public/repairs/${token}`)).status).toBe(200);
  });

  test("malformed or weak token -> 400 VALIDATION, nothing stored", async () => {
    for (const trackingToken of [generateRepairToken().slice(1), `${generateRepairToken().slice(1)}/`, "A".repeat(32)]) {
      const b = body({ trackingToken });
      const res = await post(counter, b);
      expect(res.status).toBe(400);
      expect((await json<{ error: { code: string } }>(res)).error.code).toBe("VALIDATION");
      expect(await rowsByMutation(b.clientMutationId)).toHaveLength(0);
    }
  });

  test("token collision -> 409 TRACKING_TOKEN_CONFLICT with no partial rows", async () => {
    const token = generateRepairToken();
    expect((await post(counter, body({ trackingToken: token }))).status).toBe(201);
    const [{ n: before } = { n: 0 }] = await db.select({ n: count() }).from(repairTickets);
    const b = body({ trackingToken: token });
    const res = await post(counter, b);
    expect(res.status).toBe(409);
    expect((await json<{ error: { code: string } }>(res)).error.code).toBe("TRACKING_TOKEN_CONFLICT");
    const [{ n: after } = { n: 0 }] = await db.select({ n: count() }).from(repairTickets);
    expect(after).toBe(before);
    expect(await db.select().from(customers).where(eq(customers.phone, `60${b.customer.phone.slice(1)}`))).toHaveLength(0);
  });

  test("replay returns the original ticket and token", async () => {
    const token = generateRepairToken();
    const b = body({ trackingToken: token });
    const first = await json<RepairDetail>(await post(counter, b));
    const same = await post(counter, b);
    expect(same.status).toBe(200);
    const sameBody = await json<RepairDetail>(same);
    expect([sameBody.id, sameBody.trackingToken]).toEqual([first.id, token]);
    const other = await post(counter, { ...b, trackingToken: generateRepairToken() });
    expect(other.status).toBe(200);
    const otherBody = await json<RepairDetail>(other);
    expect([otherBody.id, otherBody.trackingToken]).toEqual([first.id, token]);
  });

  test("five concurrent posts of the same intake create exactly one ticket", async () => {
    const b = body({ trackingToken: generateRepairToken() });
    const results = await Promise.all([1, 2, 3, 4, 5].map(() => post(counter, b)));
    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual([200, 200, 200, 200, 201]);
    expect(await rowsByMutation(b.clientMutationId)).toHaveLength(1);
  });

  test("concurrent posts sharing one token: one 201, rest 409, one row", async () => {
    const token = generateRepairToken();
    const bodies = [1, 2, 3, 4, 5].map(() => body({ trackingToken: token }));
    const results = await Promise.all(bodies.map((b) => post(counter, b)));
    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual([201, 409, 409, 409, 409]);
    for (const res of results.filter((r) => r.status === 409)) {
      expect((await json<{ error: { code: string } }>(res)).error.code).toBe("TRACKING_TOKEN_CONFLICT");
    }
    const rows = await db.select().from(repairTickets).where(eq(repairTickets.trackingToken, token));
    expect(rows).toHaveLength(1);
  });

  test("clientMutationId from another outlet -> 409 CLIENT_MUTATION_CONFLICT", async () => {
    const b = body({ trackingToken: generateRepairToken() });
    expect((await post(counter, b)).status).toBe(201);
    const dgn = await counterJar("1111", "DGN");
    const res = await post(dgn, b);
    expect(res.status).toBe(409);
    expect((await json<{ error: { code: string } }>(res)).error.code).toBe("CLIENT_MUTATION_CONFLICT");
  });

  test("techToken in the body is ignored", async () => {
    const forced = generateRepairToken();
    const res = await post(counter, body({ techToken: forced }));
    expect(res.status).toBe(201);
    const r = await json<RepairDetail>(res);
    expect(r.techToken).not.toBe(forced);
    expect(REPAIR_TOKEN_REGEX.test(r.techToken)).toBe(true);
  });
});
