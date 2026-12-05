import { createFileRoute } from "@tanstack/react-router";
import { RepairsPage } from "../pages/repairs-page";

export const Route = createFileRoute("/repairs")({
  component: RepairsPage,
});
