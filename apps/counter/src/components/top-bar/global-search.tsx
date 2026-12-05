import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Button, cn, Input, useOnlineStatus, useT } from "@baiki/ui";
import type { RepairListItem } from "@baiki/shared";
import { SearchIcon } from "lucide-react";
import { useDebouncedValue } from "../../lib/use-debounced-value";
import type { HandoffTarget } from "../../lib/whatsapp";
import { OfflineNotice } from "../offline-notice";
import { RepairDetailDrawer } from "../repair-detail-drawer";
import { ResponsiveModal } from "../responsive-modal";
import { SaleDetailDrawer } from "../sales/sale-detail-drawer";
import { WhatsappHandoffModal } from "../whatsapp-handoff-modal";
import { GlobalSearchResults } from "./global-search-results";
import { TOPBAR_SLOT, topbarControl } from "./topbar-control";

/** Top bar search trigger + panel: phone, IMEI, ticket or receipt across repairs and sales. */
export function GlobalSearch() {
  const { t } = useT();
  const online = useOnlineStatus();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const term = useDebouncedValue(text.trim(), 300);
  const [repairId, setRepairId] = useState<string | null>(null);
  const [saleId, setSaleId] = useState<string | null>(null);
  const [handoff, setHandoff] = useState<HandoffTarget | null>(null);

  const collect = (item: RepairListItem) => {
    setOpen(false);
    void navigate({ to: "/", search: { ticket: item.id } });
  };
  const newRepair = (phone: string) => {
    setOpen(false);
    void navigate({ to: "/intake", search: { phone } });
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        data-slot={TOPBAR_SLOT}
        aria-label={t("search.trigger")}
        onClick={() => setOpen(true)}
        className={cn(topbarControl, "justify-start font-normal normal-case tracking-normal text-muted-foreground max-md:w-(--nav-control-h) max-md:justify-center max-md:px-0 md:w-36 lg:w-56")}
      >
        <SearchIcon />
        <span className="truncate max-md:hidden">{t("search.placeholder")}</span>
      </Button>
      <ResponsiveModal open={open} onOpenChange={setOpen} title={t("search.title")} description={t("search.description")}>
        <div className="flex flex-col gap-4">
          <Input
            type="search"
            autoFocus
            aria-label={t("search.label")}
            placeholder={t("search.placeholder")}
            value={text}
            disabled={!online}
            onChange={(event) => setText(event.target.value)}
          />
          {online ? (
            <GlobalSearchResults
              term={term}
              onOpenRepair={(item) => setRepairId(item.id)}
              onCollect={collect}
              onOpenSale={(item) => setSaleId(item.id)}
              onNewRepair={newRepair}
            />
          ) : (
            <OfflineNotice>{t("search.offline")}</OfflineNotice>
          )}
        </div>
      </ResponsiveModal>
      <RepairDetailDrawer repairId={repairId} onClose={() => setRepairId(null)} onHandoff={setHandoff} />
      <WhatsappHandoffModal target={handoff} onOpenChange={(next) => (next ? undefined : setHandoff(null))} />
      <SaleDetailDrawer
        saleId={saleId}
        onClose={() => setSaleId(null)}
        onVoided={() => {
          for (const key of ["sales", "pos", "repairs", "search"]) void queryClient.invalidateQueries({ queryKey: [key] });
        }}
      />
    </>
  );
}
