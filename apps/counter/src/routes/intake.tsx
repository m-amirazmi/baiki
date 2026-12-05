import { createFileRoute } from "@tanstack/react-router";
import { intakeRouteSearchSchema } from "@baiki/shared";
import { IntakePage } from "../pages/intake-page";

export const Route = createFileRoute("/intake")({
  validateSearch: intakeRouteSearchSchema,
  component: IntakePage,
});
