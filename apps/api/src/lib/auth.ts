import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { eq } from "drizzle-orm";
import { db } from "@baiki/db";
import * as schema from "@baiki/db/schema";
import { authTrustedOrigins, env, isProd } from "./env";

export const auth = betterAuth({
  baseURL: env.BETTER_AUTH_URL,
  basePath: "/api/auth",
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: authTrustedOrigins,
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
    usePlural: true,
  }),
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    minPasswordLength: 8,
    requireEmailVerification: false,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
    cookieCache: { enabled: false },
  },
  advanced: {
    cookiePrefix: "baiki",
    // Explicit: Better Auth otherwise disables origin checks when NODE_ENV=test.
    disableOriginCheck: false,
    useSecureCookies: isProd,
    defaultCookieAttributes: { httpOnly: true, sameSite: "lax", path: "/" },
    ipAddress: { ipAddressHeaders: ["x-forwarded-for"] },
    database: {
      generateId: () => Bun.randomUUIDv7(),
    },
  },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
    },
  },
  databaseHooks: {
    session: {
      create: {
        before: async (session) => {
          const [user] = await db
            .select({ status: schema.users.status, role: schema.users.role })
            .from(schema.users)
            .where(eq(schema.users.id, session.userId))
            .limit(1);
          if (!user || user.status !== "ACTIVE" || user.role === "technician" || user.role === "frontdesk") {
            throw new APIError("FORBIDDEN", { message: "This account cannot sign in here." });
          }
        },
      },
    },
  },
  user: {
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: "frontdesk",
        input: false,
      },
      pinHash: {
        type: "string",
        required: false,
        input: false,
        returned: false,
      },
      phone: {
        type: "string",
        required: false,
        input: false,
      },
      outletId: {
        type: "string",
        required: false,
        input: false,
      },
      status: {
        type: "string",
        required: false,
        defaultValue: "ACTIVE",
        input: false,
      },
    },
  },
});

export type AuthSession = typeof auth.$Infer.Session;
export type AuthUser = typeof auth.$Infer.Session.user;
