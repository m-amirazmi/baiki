import { getRouteApi } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { REPAIR_TOKEN_REGEX } from "@baiki/shared";
import { Button, EmptyState, useOnlineStatus, useT } from "@baiki/ui";
import { TechPinUnlock } from "../components/tech-pin-unlock";
import { TechTicketWorkbench } from "../components/tech-ticket-workbench";
import { TrackerHeader } from "../components/tracker-header";
import { ApiRequestError } from "../lib/api-error";
import { lockTech } from "../lib/tech-api";
import { setTechState, useTechState } from "../lib/tech-state";

const route = getRouteApi("/t/$techToken");

export function TechWorkbenchPage() {
  const { t } = useT();
  const { techToken } = route.useParams();
  const online = useOnlineStatus();
  const qc = useQueryClient();
  const valid = REPAIR_TOKEN_REGEX.test(techToken);
  const query = useTechState(techToken, valid);
  const lock = () => {
    void lockTech(techToken).finally(() =>
      setTechState(qc, techToken, { kind: "LOCKED", expired: false }),
    );
  };

  let body;
  if (!valid || (query.error instanceof ApiRequestError && query.error.status === 404)) {
    body = <Notice testId="tech-not-found" title={t("tech.notFoundTitle")} body={t("tech.notFoundBody")} />;
  } else if (query.isPending) body = <EmptyState>{t("common.loading")}</EmptyState>;
  else if (query.isError) {
    body = (
      <div className="flex flex-col gap-3">
        <EmptyState>{t("track.errorBody")}</EmptyState>
        <Button type="button" onClick={() => void query.refetch()}>
          {t("common.retry")}
        </Button>
      </div>
    );
  } else if (query.data.kind === "CLOSED") {
    body = <Notice testId="tech-rejected" title={t("tech.rejectedTitle")} body={t("tech.rejectedBody")} />;
  } else if (query.data.kind === "LOCKED") body = <TechPinUnlock techToken={techToken} expired={query.data.expired} />;
  else body = <TechTicketWorkbench techToken={techToken} ticket={query.data.ticket} onLock={lock} />;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-4 p-4 md:p-6">
      <TrackerHeader title={t("tech.title")} />
      {online ? null : (
        <p role="status" data-testid="tech-offline" className="border border-destructive bg-card p-3 text-sm font-bold">
          {t("tech.offline")}
        </p>
      )}
      {body}
    </main>
  );
}

function Notice({ testId, title, body }: { testId: string; title: string; body: string }) {
  return (
    <div data-testid={testId} className="flex flex-col gap-2">
      <h2 className="text-lg font-bold">{title}</h2>
      <EmptyState>{body}</EmptyState>
    </div>
  );
}
