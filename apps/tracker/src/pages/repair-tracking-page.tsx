import { getRouteApi } from "@tanstack/react-router";

const route = getRouteApi("/r/$trackingToken");

export function RepairTrackingPage() {
  const { trackingToken } = route.useParams();
  return (
    <main>
      <h1>Repair Tracking</h1>
      <p>{trackingToken}</p>
    </main>
  );
}
