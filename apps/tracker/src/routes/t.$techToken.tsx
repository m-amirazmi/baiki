import { createFileRoute } from "@tanstack/react-router";
import { TechWorkbenchPage } from "../pages/tech-workbench-page";

export const Route = createFileRoute("/t/$techToken")({
  component: TechWorkbenchPage,
});
