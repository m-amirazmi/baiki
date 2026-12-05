import { createFileRoute, redirect } from "@tanstack/react-router";

/** Old sidebar destination; sales history now lives under Records. */
export const Route = createFileRoute("/sales")({
  beforeLoad: () => {
    throw redirect({ to: "/records", search: { tab: "sales" }, replace: true });
  },
});
