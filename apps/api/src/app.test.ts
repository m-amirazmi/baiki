import { describe, expect, test } from "bun:test";
import { app } from "./app";

describe("app", () => {
  test("GET /api/health returns ok", async () => {
    const res = await app.handle(new Request("http://localhost/api/health"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
  });
});
