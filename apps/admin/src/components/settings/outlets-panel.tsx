import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Badge,
  Button,
  EmptyState,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  useT,
} from "@baiki/ui";
import type { OutletDto } from "@baiki/shared";
import { PlusIcon } from "lucide-react";
import { useAdmin } from "../../lib/admin-context";
import { outletsQuery } from "../../lib/queries";
import { OutletFormModal } from "./outlet-form-modal";

/** Branch list. Owners see inactive branches too and can add or edit; managers get a read-only list. */
export function OutletsPanel() {
  const { t } = useT();
  const isOwner = useAdmin().role === "OWNER";
  const { data, isPending } = useQuery(outletsQuery(isOwner));
  const [editing, setEditing] = useState<{ outlet: OutletDto | null } | null>(null);
  return (
    <section className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-bold uppercase tracking-wider">{t("settings.outlets")}</h2>
        {isOwner ? (
          <Button type="button" onClick={() => setEditing({ outlet: null })}>
            <PlusIcon />
            {t("settings.newOutlet")}
          </Button>
        ) : null}
      </header>
      {isPending ? (
        <Skeleton className="h-40 w-full" />
      ) : !data || data.length === 0 ? (
        <EmptyState>{t("settings.noOutlets")}</EmptyState>
      ) : (
        <div className="overflow-x-auto border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("settings.outletCode")}</TableHead>
                <TableHead>{t("form.name")}</TableHead>
                <TableHead>{t("settings.address")}</TableHead>
                <TableHead>{t("common.phone")}</TableHead>
                <TableHead>{t("common.status")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((outlet) => (
                <TableRow
                  key={outlet.id}
                  tabIndex={isOwner ? 0 : undefined}
                  className={isOwner ? "cursor-pointer" : undefined}
                  onClick={isOwner ? () => setEditing({ outlet }) : undefined}
                  onKeyDown={isOwner ? (e) => (e.key === "Enter" ? setEditing({ outlet }) : undefined) : undefined}
                >
                  <TableCell className="font-mono font-semibold">{outlet.code}</TableCell>
                  <TableCell>{outlet.name}</TableCell>
                  <TableCell className="max-w-64 truncate text-sm">{outlet.address ?? "-"}</TableCell>
                  <TableCell className="font-mono">{outlet.phone ? `+${outlet.phone}` : "-"}</TableCell>
                  <TableCell>
                    <Badge variant={outlet.isActive ? "default" : "muted"}>{outlet.isActive ? t("form.active") : t("form.inactive")}</Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <OutletFormModal open={editing !== null} onOpenChange={(open) => (open ? undefined : setEditing(null))} outlet={editing?.outlet ?? null} />
    </section>
  );
}
