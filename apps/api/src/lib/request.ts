import { HttpError } from "./errors";

interface IpServer {
  requestIP(request: Request): { address: string } | null;
}

export function getClientIp(request: Request, server: IpServer | null | undefined): string {
  const xff = request.headers.get("x-forwarded-for");
  if (xff) {
    const last = xff.split(",").pop()?.trim();
    if (last) return last;
  }
  return server?.requestIP(request)?.address ?? "unknown";
}

export function assertOrigin(request: Request, allowed: readonly string[]): void {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return;
  const origin = request.headers.get("origin");
  if (origin !== null && !allowed.includes(origin)) {
    throw new HttpError(403, "ORIGIN_FORBIDDEN", "Origin not allowed");
  }
}
