import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/r/$trackingToken")({
  component: () => <div>Baiki Ready Tracking token here</div>,
});
