import { apiErrorSchema } from "@baiki/shared";

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryAfterSeconds: number | undefined;
  readonly remainingAttempts: number | undefined;
  /** True when the request never reached the server (offline, DNS, CORS, timeout). */
  readonly network: boolean;

  constructor(init: { status: number; code: string; message: string; retryAfterSeconds?: number; remainingAttempts?: number; network?: boolean }) {
    super(init.message);
    this.name = "ApiRequestError";
    this.status = init.status;
    this.code = init.code;
    this.retryAfterSeconds = init.retryAfterSeconds;
    this.remainingAttempts = init.remainingAttempts;
    this.network = init.network ?? false;
  }
}

interface EdenResult<D> {
  data: D | null;
  error: { status: unknown; value: unknown } | null;
}

function networkError(cause: unknown): ApiRequestError {
  const message = cause instanceof Error ? cause.message : "Network unavailable";
  return new ApiRequestError({ status: 0, code: "NETWORK", message, network: true });
}

/** Resolves with `data` or throws `ApiRequestError` (never returns `null`, never swallows). */
export async function unwrap<D>(request: Promise<EdenResult<D>>): Promise<D> {
  let result: EdenResult<D>;
  try {
    result = await request;
  } catch (cause) {
    throw networkError(cause);
  }
  if (result.error) {
    const { status, value } = result.error;
    if (typeof status !== "number" || value instanceof Error) throw networkError(value);
    const parsed = apiErrorSchema.safeParse(value);
    if (parsed.success) {
      const { code, message, retryAfterSeconds, remainingAttempts } = parsed.data.error;
      throw new ApiRequestError({ status, code, message, retryAfterSeconds, remainingAttempts });
    }
    throw new ApiRequestError({ status, code: "HTTP_ERROR", message: `Request failed (${status})` });
  }
  if (result.data === null) throw new ApiRequestError({ status: 0, code: "EMPTY", message: "Empty response" });
  return result.data;
}
