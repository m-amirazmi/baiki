import { createFileRoute, redirect } from "@tanstack/react-router";
import { AdminLayout } from "../components/admin-layout";
import { RouteError } from "../components/route-error";
import { ApiRequestError } from "../lib/api-error";
import { adminMeQuery } from "../lib/auth";

export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ context }) => {
    try {
      await context.queryClient.ensureQueryData(adminMeQuery());
    } catch (error) {
      if (error instanceof ApiRequestError && (error.status === 401 || error.status === 403)) {
        throw redirect({ to: "/login", search: error.status === 403 ? { reason: "forbidden" } : {} });
      }
      throw error;
    }
  },
  component: AdminLayout,
  errorComponent: RouteError,
});
