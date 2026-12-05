import { createFileRoute, redirect } from "@tanstack/react-router";
import { adminMeQuery } from "../lib/auth";
import { LoginPage } from "../pages/login-page";

interface LoginSearch {
  reason?: "forbidden";
}

export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>): LoginSearch =>
    search.reason === "forbidden" ? { reason: "forbidden" } : {},
  beforeLoad: async ({ context }) => {
    // Already signed in: skip the form.
    const admin = await context.queryClient.fetchQuery(adminMeQuery()).catch(() => null);
    if (admin) throw redirect({ to: "/" });
  },
  component: LoginPage,
});
