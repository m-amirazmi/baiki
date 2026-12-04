interface PgErrorLike {
  code?: string;
  constraint_name?: string;
  cause?: { code?: string; constraint_name?: string };
}

export function isUniqueViolation(err: unknown, constraint?: string): boolean {
  if (typeof err !== "object" || err === null) return false;
  const e = err as PgErrorLike;
  const code = e.cause?.code ?? e.code;
  if (code !== "23505") return false;
  if (constraint === undefined) return true;
  return (e.cause?.constraint_name ?? e.constraint_name) === constraint;
}
