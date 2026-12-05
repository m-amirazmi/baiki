import { createFileRoute } from "@tanstack/react-router";
import { IntakePage } from "../pages/intake-page";

export const Route = createFileRoute("/intake")({
  component: IntakePage,
});
