import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { inArray, like } from "drizzle-orm";
import { db } from "@baiki/db";
import { customers, repairIssues, repairStatusLogs, repairTickets } from "@baiki/db/schema";
import type { CategoryTree, RepairDetail, RepairIssueDto, RepairStats } from "@baiki/shared";
import {
  ADMIN_ORIGIN,
  bindTerminal,
  COUNTER_ORIGIN,
  type Jar,
  json,
  OWNER_EMAIL,
  OWNER_PASSWORD,
  req,
  signIn,
  unlock,
} from "../../test/helpers";

const SIG = "data:image/png;base64,iVBORw0KGgo=";
const run = Date.now().toString().slice(-7);
const phone = `0196${run}`;
const created: string[] = [];
let counter: Jar;
let owner: Jar;
let tree: CategoryTree[];

const counterCall = (method: string, path: string, body?: unknown) =>
  req(method, `/api${path}`, { jar: counter, body, origin: COUNTER_ORIGIN });
const admin = (method: string, path: string, body?: unknown) =>
  req(method, `/api${path}`, { jar: owner, body, origin: ADMIN_ORIGIN });
const errCode = async (res: Response) => (await json<{ error: { code: string } }>(res)).error.code;

const category = (slug: string) => {
  const c = tree.find((x) => x.slug === slug);
  if (!c) throw new Error(`seed category ${slug} missing`);
  return c;
};
const issueId = (cat: string, slug: string) => {
  const i = category(cat).issues.find((x) => x.slug === slug);
  if (!i) throw new Error(`issue ${slug} not under ${cat}`);
  return i.id;
};
const apple = () => {
  const b = category("smartphones").brands.find((x) => x.name === "Apple");
  const m = b?.models.find((x) => x.name === "iPhone 14");
  if (!b || !m) throw new Error("seed Apple iPhone 14 missing");
  return { brandId: b.id, modelId: m.id };
};

const intake = (over: Record<string, unknown>) =>
  counterCall("POST", "/repairs", {
    customer: { name: "Issue Cust", phone },
    deviceLabel: `ISSUEDEV-${run}`,
    customerSignature: SIG,
    signedAt: new Date().toISOString(),
    ...over,
  });

beforeAll(async () => {
  counter = await bindTerminal("KT-HQ");
  expect((await unlock(counter, "3333")).status).toBe(200);
  owner = await signIn(OWNER_EMAIL, OWNER_PASSWORD);
  tree = await json<CategoryTree[]>(await req("GET", "/api/taxonomy/categories?scope=REPAIR"));
});

afterAll(async () => {
  if (created.length > 0) {
    await db.delete(repairStatusLogs).where(inArray(repairStatusLogs.ticketId, created));
    await db.delete(repairTickets).where(inArray(repairTickets.id, created));
  }
  await db.delete(customers).where(like(customers.phone, `%196${run}`));
  await db.delete(repairIssues).where(like(repairIssues.slug, "test-issue-%"));
});

describe("repair issues in the tree", () => {
  test("screen crack applies to phones, tablets and laptops but not watches", () => {
    for (const cat of ["smartphones", "tablets", "laptops"]) {
      expect(category(cat).issues.map((i) => i.slug)).toContain("screen-crack");
    }
    expect(category("smartwatches").issues.map((i) => i.slug)).not.toContain("screen-crack");
    expect(category("smartwatches").issues.map((i) => i.slug)).toContain("strap-buttons");
  });
});

describe("admin issue management", () => {
  test("create, duplicate slug 409, update links, deactivate hides it from the tree", async () => {
    const slug = `test-issue-${run}`;
    const res = await admin("POST", "/taxonomy/issues", { slug, name: "Test issue", categoryIds: [category("laptops").id] });
    expect(res.status).toBe(201);
    const issue = await json<RepairIssueDto>(res);
    expect(issue.categoryIds).toEqual([category("laptops").id]);

    const dup = await admin("POST", "/taxonomy/issues", { slug, name: "Again" });
    expect(dup.status).toBe(409);
    expect(await errCode(dup)).toBe("ISSUE_SLUG_TAKEN");
    expect((await admin("POST", "/taxonomy/issues", { slug: "Bad Slug", name: "x" })).status).toBe(400);

    const renamed = await json<RepairIssueDto>(await admin("PATCH", `/taxonomy/issues/${issue.id}`, { name: "Renamed" }));
    expect(renamed.categoryIds).toEqual([category("laptops").id]); // omitted categoryIds are left alone
    const moved = await json<RepairIssueDto>(
      await admin("PATCH", `/taxonomy/issues/${issue.id}`, { categoryIds: [category("tablets").id], isActive: false }),
    );
    expect(moved.categoryIds).toEqual([category("tablets").id]);

    const publicTree = await json<CategoryTree[]>(await req("GET", "/api/taxonomy/categories?scope=REPAIR"));
    expect(publicTree.flatMap((c) => c.issues).some((i) => i.id === issue.id)).toBe(false);
    const list = await json<RepairIssueDto[]>(await admin("GET", "/taxonomy/admin/issues"));
    expect(list.find((i) => i.id === issue.id)?.isActive).toBe(false);
  });

  test("counter staff cannot manage issues", async () => {
    const res = await counterCall("POST", "/taxonomy/issues", { slug: `test-issue-x${run}`, name: "x" });
    expect([401, 403]).toContain(res.status);
  });
});

describe("intake with issues", () => {
  test("stores frozen issue names, with or without free text", async () => {
    const withText = await intake({ ...apple(), issueIds: [issueId("smartphones", "screen-crack")], reportedIssue: "Top left corner" });
    expect(withText.status).toBe(201);
    const a = await json<RepairDetail>(withText);
    created.push(a.id);
    expect(a.issues).toEqual([{ slug: "screen-crack", name: "Screen crack" }]);
    expect(a.reportedIssue).toBe("Top left corner");

    const onlyIssues = await intake({ ...apple(), issueIds: [issueId("smartphones", "battery"), issueId("smartphones", "camera")] });
    expect(onlyIssues.status).toBe(201);
    const b = await json<RepairDetail>(onlyIssues);
    created.push(b.id);
    expect(b.issues.map((i) => i.slug).sort()).toEqual(["battery", "camera"]);
    expect(b.reportedIssue).toBe("");
  });

  test("text-only intake still works; neither issue nor text is rejected", async () => {
    const res = await intake({ reportedIssue: "Phone is slow" });
    expect(res.status).toBe(201);
    created.push((await json<RepairDetail>(res)).id);
    expect((await intake({ ...apple() })).status).toBe(400);
  });

  test("an issue from another category is rejected", async () => {
    const res = await intake({ ...apple(), issueIds: [issueId("smartwatches", "strap-buttons")] });
    expect(res.status).toBe(400);
    expect(await errCode(res)).toBe("ISSUE_CATEGORY_MISMATCH");
  });

  test("replaying the same clientMutationId does not duplicate issues", async () => {
    const body = { ...apple(), issueIds: [issueId("smartphones", "charging-port")], clientMutationId: `issue-replay-${run}` };
    const first = await json<RepairDetail>(await intake(body));
    created.push(first.id);
    const again = await intake(body);
    expect(again.status).toBe(200);
    expect((await json<RepairDetail>(again)).issues).toEqual(first.issues);
  });
});

describe("repair stats", () => {
  test("counts this outlet's tickets per brand and model with a top issue", async () => {
    const res = await counterCall("GET", "/counter/repair-stats");
    expect(res.status).toBe(200);
    const stats = await json<RepairStats>(res);
    const { brandId, modelId } = apple();
    expect(stats.brands[brandId]?.total ?? 0).toBeGreaterThanOrEqual(4);
    expect(stats.models[modelId]?.topIssueName).not.toBeNull();
    expect(stats.categories[category("smartphones").id]?.topModelName).not.toBeNull();
  });
});
