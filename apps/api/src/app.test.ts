import { describe, expect, test } from "bun:test";
import { app } from "./app";

describe("app", () => {
  test("GET /api/health returns ok", async () => {
    const res = await app.handle(new Request("http://localhost/api/health"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
  });
});

describe("GET /api/outlets", () => {
  test("returns the 4 seeded Terengganu branches", async () => {
    const res = await app.handle(new Request("http://localhost/api/outlets"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { code: string; createdAt: string }[];
    expect(body.map((o) => o.code).sort()).toEqual(["BSU", "DGN", "KMM", "KT-HQ"]);
    expect(typeof body[0]?.createdAt).toBe("string");
  });

  test("CORS allows counter origin with credentials", async () => {
    const res = await app.handle(
      new Request("http://localhost/api/outlets", { headers: { Origin: "http://localhost:14200" } }),
    );
    expect(res.headers.get("access-control-allow-origin")).toBe("http://localhost:14200");
    expect(res.headers.get("access-control-allow-credentials")).toBe("true");
  });
});
