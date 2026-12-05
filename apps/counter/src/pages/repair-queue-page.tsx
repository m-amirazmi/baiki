import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { PageHeader, SegmentedToggle, useOnlineStatus, useT } from "@baiki/ui";
import { OfflineNotice } from "../components/offline-notice";
import { ReadyQueueTable } from "../components/repairs/ready-queue-table";
import { RepairSubNav } from "../components/repairs/repair-sub-nav";
import { RepairDetailDrawer } from "../components/repair-detail-drawer";
import { RepairHistoryTable } from "../components/repair-history-table";
import { WhatsappHandoffModal } from "../components/whatsapp-handoff-modal";
import { api } from "../lib/api";
import { unwrap } from "../lib/api-error";
import { READY_PAGE_SIZE, useReadyRepairs } from "../lib/pos-queries";
import { useSession } from "../lib/session-context";
import type { HandoffTarget } from "../lib/whatsapp";

type QueueView = "READY" | "OPEN";
const OPEN_PAGE_SIZE = 50;

/** Repair tab landing: tickets ready for pickup (Collect & pay) and tickets still being worked on. */
export function RepairQueuePage() {
  const { t } = useT();
  const online = useOnlineStatus();
  const navigate = useNavigate();
  const { terminal } = useSession();
  const outletId = terminal.outlet.id;
  const [view, setView] = useState<QueueView>("READY");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [handoff, setHandoff] = useState<HandoffTarget | null>(null);
  const ready = useReadyRepairs(outletId);
  const open = useQuery({
    queryKey: ["repairs", "open", outletId],
    queryFn: () => unwrap(api.repairs.get({ query: { open: true, outletId, page: 1, pageSize: OPEN_PAGE_SIZE } })),
    networkMode: "online",
    enabled: online && view === "OPEN",
  });

  return (
    <div className="flex flex-col gap-4 p-4 md:p-6">
      <PageHeader
        actions={<RepairSubNav />}
        eyebrow={t("repairQueue.eyebrow")}
        title={t("repairQueue.title")}
        description={terminal.outlet.name}
      />
      <SegmentedToggle
        aria-label={t("repairQueue.view")}
        options={[
          { value: "READY", label: t("repairQueue.ready") },
          { value: "OPEN", label: t("repairQueue.inProgress") },
        ]}
        value={view}
        onValueChange={setView}
      />
      {view === "READY" ? (
        <>
          <ReadyQueueTable
            rows={ready.data?.rows}
            loading={ready.isPending}
            onSelect={(row) => (online ? setSelectedId(row.id) : undefined)}
            onCollect={(row) => void navigate({ to: "/", search: { ticket: row.id } })}
          />
          {(ready.data?.total ?? 0) > READY_PAGE_SIZE ? <p className="text-sm text-muted-foreground">{t("pos.readyRepairsTruncated")}</p> : null}
        </>
      ) : !online ? (
        <OfflineNotice>{t("repairQueue.offlineNote")}</OfflineNotice>
      ) : open.error ? (
        <p role="alert" className="text-sm text-destructive">
          {open.error.message}
        </p>
      ) : (
        <RepairHistoryTable
          items={open.data?.items}
          loading={open.isPending}
          emptyText={t("repairQueue.noOpen")}
          onSelect={(item) => setSelectedId(item.id)}
        />
      )}
      <RepairDetailDrawer repairId={selectedId} onClose={() => setSelectedId(null)} onHandoff={setHandoff} />
      <WhatsappHandoffModal target={handoff} onOpenChange={(next) => (next ? undefined : setHandoff(null))} />
    </div>
  );
}
