import { createFileRoute } from "@tanstack/react-router";
import { RepairTrackingPage } from "../pages/repair-tracking-page";

export const Route = createFileRoute("/r/$trackingToken")({
  component: RepairTrackingPage,
});
