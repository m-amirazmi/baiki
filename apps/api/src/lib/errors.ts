import { Elysia } from "elysia";
import { clearCookieHeader } from "./cookies";

export type HttpStatus = 400 | 401 | 403 | 404 | 409 | 429;

export interface HttpErrorExtra {
  retryAfterSeconds?: number;
  remainingAttempts?: number;
  available?: number;
  conflicts?: string[];
}

export class HttpError extends Error {
  constructor(
    public readonly status: HttpStatus,
    public readonly code: string,
    message: string,
    public readonly extra: HttpErrorExtra = {},
    public readonly clearCookies: readonly string[] = [],
  ) {
    super(message);
    this.name = "HttpError";
  }
}

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

interface ValidationLike {
  type?: string;
  all?: { path?: string; message?: string; summary?: string }[];
}

function validationIssues(error: ValidationLike): { path: string; message: string }[] {
  // Only path + message; never the rejected value ("value"/"found"/"summary" may echo input).
  return (error.all ?? []).map((i) => ({
    path: (i.path ?? "").replace(/^\//, "").replaceAll("/", "."),
    message: String(i.message ?? "Invalid value").slice(0, 200),
  }));
}

const internal = () => json(500, { error: { code: "INTERNAL", message: "Internal server error" } });

export const errorHandler = new Elysia({ name: "error-handler" }).onError({ as: "global" }, ({ code, error }) => {
  if (error instanceof HttpError) {
    const body = {
      error: { code: error.code, message: error.message, ...error.extra },
    };
    const headers: Record<string, string> = {};
    if (error.status === 429 && error.extra.retryAfterSeconds !== undefined) {
      headers["retry-after"] = String(error.extra.retryAfterSeconds);
    }
    const res = json(error.status, body, headers);
    for (const name of error.clearCookies) res.headers.append("set-cookie", clearCookieHeader(name));
    return res;
  }
  if (code === "VALIDATION") {
    const v = error as unknown as ValidationLike;
    if (v.type === "response") return internal();
    return json(400, {
      error: { code: "VALIDATION", message: "Invalid request", issues: validationIssues(v) },
    });
  }
  if (code === "INVALID_COOKIE_SIGNATURE") {
    const key = (error as unknown as { key?: string }).key ?? "";
    return json(
      401,
      { error: { code: "INVALID_SESSION", message: "Invalid session" } },
      key ? { "set-cookie": clearCookieHeader(key) } : {},
    );
  }
  if (code === "NOT_FOUND") {
    return json(404, { error: { code: "NOT_FOUND", message: "Not found" } });
  }
  if (code === "PARSE") {
    return json(400, { error: { code: "VALIDATION", message: "Malformed request body" } });
  }
  const e = error as { name?: string; message?: string };
  console.error(`[api] unhandled ${e.name ?? "Error"}: ${e.message ?? ""}`);
  return internal();
});
