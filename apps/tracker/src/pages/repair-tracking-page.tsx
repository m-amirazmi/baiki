import { useState } from "react";
import { getRouteApi } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { REPAIR_TOKEN_REGEX } from "@baiki/shared";
import { EmptyState, useT } from "@baiki/ui";
import { RepairFound } from "../components/repair-found";
import { TrackerHeader } from "../components/tracker-header";
import { ErrorState, InvalidState, SyncingState } from "../components/tracking-states";
import { fetchPublicRepair } from "../lib/api";

const route = getRouteApi("/r/$trackingToken");
const POLL_MS = 15_000;
const POLL_WINDOW_MS = 10 * 60_000;

export function RepairTrackingPage() {
  const { t } = useT();
  const { trackingToken } = route.useParams();
  const [startedAt] = useState(() => Date.now());
  const valid = REPAIR_TOKEN_REGEX.test(trackingToken);
  const query = useQuery({
    queryKey: ["public-repair", trackingToken],
    queryFn: () => fetchPublicRepair(trackingToken),
    enabled: valid,
    retry: false,
    refetchInterval: (q) =>
      q.state.data?.kind === "SYNCING" && q.state.dataUpdatedAt - startedAt < POLL_WINDOW_MS ? POLL_MS : false,
  });
  const { data } = query;
  const retry = { refetching: query.isFetching, onRetry: () => void query.refetch() };
  const stale = data?.kind === "SYNCING" && query.dataUpdatedAt - startedAt >= POLL_WINDOW_MS;

  let body;
  if (!valid) body = <InvalidState />;
  else if (query.isPending) body = <EmptyState>{t("track.loading")}</EmptyState>;
  else if (query.isError || !data) body = <ErrorState {...retry} />;
  else if (data.kind === "SYNCING") body = <SyncingState {...retry} stale={stale} checkedAt={query.dataUpdatedAt} />;
  else body = <RepairFound repair={data.repair} />;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-4 p-4 md:p-6">
      <TrackerHeader title={t("track.title")} />
      {body}
    </main>
  );
}
