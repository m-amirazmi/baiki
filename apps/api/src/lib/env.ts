import { z } from "zod/v4";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(14000),
  DATABASE_URL: z.string().min(1),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url(),
  COOKIE_SECRET: z.string().min(32),
  COOKIE_SECRET_PREVIOUS: z.preprocess((v) => (v === "" ? undefined : v), z.string().min(32).optional()),
  ADMIN_ORIGIN: z.url().default("http://localhost:14100"),
  COUNTER_ORIGIN: z.url().default("http://localhost:14200"),
  TRACKER_ORIGIN: z.url().default("http://localhost:14300"),
  S3_ENDPOINT: z.url().default("http://localhost:9000"),
  S3_REGION: z.string().min(1).default("us-east-1"),
  S3_BUCKET: z.string().min(1).default("baiki-assets"),
  S3_ACCESS_KEY: z.string().min(1).default("rustfsadmin"),
  S3_SECRET_KEY: z.string().min(1).default("rustfsadmin"),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  throw new Error(`Invalid environment configuration: ${z.prettifyError(parsed.error)}`);
}

export const env = parsed.data;
export const isProd = env.NODE_ENV === "production";
export const allowedOrigins = [env.ADMIN_ORIGIN, env.COUNTER_ORIGIN, env.TRACKER_ORIGIN];
export const authTrustedOrigins = [env.ADMIN_ORIGIN, env.COUNTER_ORIGIN];
export const cookieSecrets: string[] = env.COOKIE_SECRET_PREVIOUS
  ? [env.COOKIE_SECRET, env.COOKIE_SECRET_PREVIOUS]
  : [env.COOKIE_SECRET];
export const counterOrigins = [env.COUNTER_ORIGIN];
export const trackerOrigins = [env.TRACKER_ORIGIN];
export const adminOrigins = [env.ADMIN_ORIGIN];
