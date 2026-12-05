import type { PublicRepair } from "@baiki/shared";
import { Badge, StatusBadge, useT } from "@baiki/ui";
import { formatDateTime } from "../lib/format";
import { RepairCostBreakdown } from "./repair-cost-breakdown";
import { RepairPhotoGallery } from "./repair-photo-gallery";
import { RepairStatusStepper } from "./repair-status-stepper";
import { ShopInfoCard } from "./shop-info-card";
import { StatusTimeline } from "./status-timeline";

/** Full customer view of a found ticket. Only allow-listed public fields are rendered. */
export function RepairFound({ repair }: { repair: PublicRepair }) {
  const { t, locale } = useT();
  return (
    <div data-testid="tracking-found" className="flex flex-col gap-4">
      <section className="flex flex-col gap-2 border bg-card p-5">
        <p data-testid="tracking-ticket-number" className="font-mono text-xl font-bold">
          {repair.ticketNumber}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={repair.status} />
          {repair.reworkOfTicketNumber ? (
            <Badge data-testid="tracking-rework" variant="outline">
              {t("track.reworkOf", { ticket: repair.reworkOfTicketNumber })}
            </Badge>
          ) : null}
        </div>
        <dl className="flex flex-col gap-1 text-sm">
          <dt className="text-muted-foreground">{t("track.outlet")}</dt>
          <dd className="font-bold">{repair.outletName}</dd>
          <dt className="mt-2 text-muted-foreground">{t("common.device")}</dt>
          <dd className="font-bold">{repair.deviceLabel}</dd>
          <dt className="mt-2 text-muted-foreground">{t("common.created")}</dt>
          <dd className="font-bold">{formatDateTime(repair.createdAt, locale)}</dd>
        </dl>
      </section>
      <RepairStatusStepper status={repair.status} />
      {repair.diagnosticNotes ? (
        <section className="flex flex-col gap-2 border bg-card p-5">
          <h2 className="text-sm font-bold uppercase tracking-wide text-muted-foreground">{t("track.diagnostic")}</h2>
          <p className="whitespace-pre-wrap">{repair.diagnosticNotes}</p>
        </section>
      ) : null}
      <RepairCostBreakdown
        items={repair.items}
        estimatedCostSen={repair.estimatedCostSen}
        finalTotalSen={repair.finalTotalSen}
        status={repair.status}
      />
      <RepairPhotoGallery attachments={repair.attachments} />
      <StatusTimeline logs={repair.statusLogs} />
      <ShopInfoCard shopInfo={repair.shopInfo} outletName={repair.outletName} outletPhone={repair.outletPhone} />
    </div>
  );
}
