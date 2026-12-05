import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, useT } from "@baiki/ui";
import { STOCK_MOVEMENT_TYPES, type StockMovementType } from "@baiki/shared";
import { movementsQuery } from "../../lib/queries";
import { useOutlets } from "../../lib/use-outlets";
import { ALL_VALUE } from "../outlet-field";
import { TablePager } from "../table-pager";
import { MovementLedgerTable } from "./movement-ledger-table";

const PAGE_SIZE = 25;

export function MovementLedgerPanel() {
  const { t } = useT();
  const { outlets } = useOutlets();
  const [outletId, setOutletId] = useState(ALL_VALUE);
  const [type, setType] = useState<StockMovementType | typeof ALL_VALUE>(ALL_VALUE);
  const [page, setPage] = useState(1);
  const { data, isPending } = useQuery(
    movementsQuery({
      page,
      pageSize: PAGE_SIZE,
      outletId: outletId === ALL_VALUE ? undefined : outletId,
      movementType: type === ALL_VALUE ? undefined : type,
    }),
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-3">
        <Select
          value={outletId}
          onValueChange={(value) => {
            setOutletId(value);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-56" aria-label={t("form.outlet")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_VALUE}>{t("shell.allBranches")}</SelectItem>
            {outlets.map((outlet) => (
              <SelectItem key={outlet.id} value={outlet.id}>
                {outlet.code} • {outlet.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={type}
          onValueChange={(value) => {
            setType(STOCK_MOVEMENT_TYPES.find((m) => m === value) ?? ALL_VALUE);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-56" aria-label={t("inv.col.type")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_VALUE}>{t("form.allTypes")}</SelectItem>
            {STOCK_MOVEMENT_TYPES.map((m) => (
              <SelectItem key={m} value={m}>
                {t(`movement.${m}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <MovementLedgerTable items={data?.items} loading={isPending} />
      <TablePager page={page} pageSize={PAGE_SIZE} total={data?.total ?? 0} onPageChange={setPage} />
    </div>
  );
}
