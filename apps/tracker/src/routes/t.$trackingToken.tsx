import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/t/$trackingToken")({
  component: () => <div>Baiki Ready Track T</div>,
});
