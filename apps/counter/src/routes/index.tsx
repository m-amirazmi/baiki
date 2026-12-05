import { createFileRoute } from "@tanstack/react-router";
import { posRouteSearchSchema } from "@baiki/shared";
import { PosPage } from "../pages/pos-page";

export const Route = createFileRoute("/")({
  validateSearch: posRouteSearchSchema,
  component: PosPage,
});
