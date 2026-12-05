import { createFileRoute } from "@tanstack/react-router";
import { RepairQueuePage } from "../pages/repair-queue-page";

export const Route = createFileRoute("/repairs")({
  component: RepairQueuePage,
});
