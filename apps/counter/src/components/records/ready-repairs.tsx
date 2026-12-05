import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useOnlineStatus, useT } from "@baiki/ui";
import { ReadyQueueTable } from "../repairs/ready-queue-table";
import { RepairDetailDrawer } from "../repair-detail-drawer";
import { WhatsappHandoffModal } from "../whatsapp-handoff-modal";
import { READY_PAGE_SIZE, useReadyRepairs } from "../../lib/pos-queries";
import { useSession } from "../../lib/session-context";
import type { HandoffTarget } from "../../lib/whatsapp";

/** Tickets ready for pickup at this branch, with Collect & pay (opens Sell with the ticket in the cart). */
export function ReadyRepairs() {
  const { t } = useT();
  const online = useOnlineStatus();
  const navigate = useNavigate();
  const { terminal } = useSession();
  const ready = useReadyRepairs(terminal.outlet.id);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [handoff, setHandoff] = useState<HandoffTarget | null>(null);
  return (
    <div className="flex flex-col gap-4">
      <ReadyQueueTable
        rows={ready.data?.rows}
        loading={ready.isPending}
        onSelect={(row) => (online ? setSelectedId(row.id) : undefined)}
        onCollect={(row) => void navigate({ to: "/", search: { ticket: row.id } })}
      />
      {(ready.data?.total ?? 0) > READY_PAGE_SIZE ? <p className="text-sm text-muted-foreground">{t("pos.readyRepairsTruncated")}</p> : null}
      <RepairDetailDrawer repairId={selectedId} onClose={() => setSelectedId(null)} onHandoff={setHandoff} />
      <WhatsappHandoffModal target={handoff} onOpenChange={(next) => (next ? undefined : setHandoff(null))} />
    </div>
  );
}
