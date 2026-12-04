import { getRouteApi } from "@tanstack/react-router";

const route = getRouteApi("/t/$techToken");

export function TechWorkbenchPage() {
  const { techToken } = route.useParams();
  return (
    <main>
      <h1>Technician Workbench</h1>
      <p>{techToken}</p>
    </main>
  );
}
