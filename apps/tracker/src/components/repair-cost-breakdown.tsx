import { formatSen, type PublicRepair } from "@baiki/shared";
import { Separator, useT } from "@baiki/ui";

type Props = Pick<PublicRepair, "items" | "estimatedCostSen" | "finalTotalSen" | "status">;

/** Items plus estimated vs final totals. All amounts are integer sen rendered through `formatSen`. */
export function RepairCostBreakdown({ items, estimatedCostSen, finalTotalSen, status }: Props) {
  const { t } = useT();
  const isFinal = status === "READY" || status === "COMPLETED";
  return (
    <section data-testid="tracking-cost" className="flex flex-col gap-3 border bg-card p-5">
      <h2 className="text-sm font-bold uppercase tracking-wide text-muted-foreground">{t("track.items")}</h2>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("track.noItems")}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((item, index) => (
            <li key={`${item.description}-${index}`} className="flex items-start justify-between gap-3">
              <span className="flex flex-col">
                <span className="font-bold">{item.description}</span>
                <span className="text-sm text-muted-foreground">
                  {t("track.itemQty", { qty: item.quantity })} · {formatSen(item.unitPriceSen)}
                </span>
              </span>
              <span className="font-mono">{formatSen(item.lineTotalSen)}</span>
            </li>
          ))}
        </ul>
      )}
      <Separator />
      <dl className="flex flex-col gap-2">
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">{t("track.estimated")}</dt>
          <dd className="font-mono">{formatSen(estimatedCostSen)}</dd>
        </div>
        <div className="flex justify-between gap-3 text-lg font-bold">
          <dt>{t("track.finalTotal")}</dt>
          <dd className="font-mono" data-testid="tracking-final-total">
            {finalTotalSen > 0 || isFinal ? formatSen(finalTotalSen) : t("track.notFinal")}
          </dd>
        </div>
      </dl>
    </section>
  );
}
