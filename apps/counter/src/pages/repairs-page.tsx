import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  Button,
  Input,
  PageHeader,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  useOnlineStatus,
} from "@baiki/ui";
import { REPAIR_STATUSES, type RepairStatus } from "@baiki/shared";
import { RepairDetailDrawer } from "../components/repair-detail-drawer";
import { RepairHistoryTable } from "../components/repair-history-table";
import { OfflineNotice } from "../components/offline-notice";
import { WhatsappHandoffModal } from "../components/whatsapp-handoff-modal";
import type { HandoffTarget } from "../lib/whatsapp";
import { api } from "../lib/api";
import { unwrap } from "../lib/api-error";
import { useSession } from "../lib/session-context";

const PAGE_SIZE = 20;

export function RepairsPage() {
  const online = useOnlineStatus();
  const { terminal, staff } = useSession();
  const [status, setStatus] = useState<RepairStatus | "ALL">("ALL");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [handoff, setHandoff] = useState<HandoffTarget | null>(null);
  const term = search.trim();

  const list = useQuery({
    queryKey: ["repairs", "list", { status, term, page, outletId: terminal.outlet.id }],
    queryFn: () =>
      unwrap(
        api.repairs.get({
          query: {
            page,
            pageSize: PAGE_SIZE,
            ...(staff.role === "OWNER" ? {} : { outletId: terminal.outlet.id }),
            ...(status === "ALL" ? {} : { status }),
            ...(term === "" ? {} : { search: term }),
          },
        }),
      ),
    placeholderData: keepPreviousData,
    networkMode: "online",
    enabled: online,
  });
  const totalPages = list.data ? Math.max(1, Math.ceil(list.data.total / PAGE_SIZE)) : 1;

  return (
    <div className="flex flex-col gap-4 p-4 md:p-6">
      <PageHeader eyebrow="Counter system • Repairs" title="Repair history" description={terminal.outlet.name} />
      {!online ? (
        <OfflineNotice>Repair history is read from the server. Tickets saved offline sync when you reconnect.</OfflineNotice>
      ) : null}
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_16rem]">
        <Input
          type="search"
          aria-label="Search repairs"
          placeholder="Ticket, customer, phone, device, IMEI"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
        />
        <Select
          value={status}
          onValueChange={(value) => {
            setStatus(value === "ALL" ? "ALL" : (REPAIR_STATUSES.find((s) => s === value) ?? "ALL"));
            setPage(1);
          }}
        >
          <SelectTrigger aria-label="Status filter">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All statuses</SelectItem>
            {REPAIR_STATUSES.map((value) => (
              <SelectItem key={value} value={value}>
                {value.replaceAll("_", " ")}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {list.error ? (
        <p role="alert" className="text-sm text-destructive">
          {list.error.message}
        </p>
      ) : null}
      <RepairHistoryTable
        items={list.data?.items}
        loading={list.isPending && online}
        onSelect={(item) => setSelectedId(item.id)}
      />
      <div className="flex items-center justify-between gap-2">
        <Button type="button" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>
          Previous
        </Button>
        <span className="font-mono text-sm">
          {page} / {totalPages}
        </span>
        <Button type="button" variant="outline" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
          Next
        </Button>
      </div>
      <RepairDetailDrawer repairId={selectedId} onClose={() => setSelectedId(null)} onHandoff={setHandoff} />
      <WhatsappHandoffModal target={handoff} onOpenChange={(open) => (open ? undefined : setHandoff(null))} />
    </div>
  );
}
