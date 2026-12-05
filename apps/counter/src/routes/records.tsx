import { createFileRoute } from "@tanstack/react-router";
import { recordsRouteSearchSchema } from "@baiki/shared";
import { RecordsPage } from "../pages/records-page";

export const Route = createFileRoute("/records")({
  validateSearch: recordsRouteSearchSchema,
  component: RecordsPage,
});
