import { createFileRoute } from "@tanstack/react-router";
import { StaffPage } from "../pages/staff-page";

export const Route = createFileRoute("/_app/staff")({
  component: StaffPage,
});
