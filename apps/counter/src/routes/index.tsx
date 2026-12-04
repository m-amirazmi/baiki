import { createFileRoute } from "@tanstack/react-router";
import { CounterHomePage } from "../pages/counter-home";

export const Route = createFileRoute("/")({
  component: CounterHomePage,
});
