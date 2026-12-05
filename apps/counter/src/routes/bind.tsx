import { createFileRoute } from "@tanstack/react-router";
import { BindPage } from "../pages/bind-page";

export const Route = createFileRoute("/bind")({
  component: BindPage,
});
