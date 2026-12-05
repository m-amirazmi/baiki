import { useQuery } from "@tanstack/react-query";
import { Button, EmptyState, SelectableTile, Skeleton, StatusBadge, useT } from "@baiki/ui";
import { formatSen, myPhoneSchema, type RepairListItem, type SaleListItem } from "@baiki/shared";
import { ReceiptIcon, WrenchIcon } from "lucide-react";
import { api } from "../../lib/api";
import { unwrap } from "../../lib/api-error";
import { formatDateTime } from "../../lib/format";
import { useSession } from "../../lib/session-context";
import { CustomerSearchRow } from "./customer-search-row";

export const SEARCH_MIN_CHARS = 3;
const LIMIT = 5;

interface GlobalSearchResultsProps {
  term: string;
  onOpenRepair: (item: RepairListItem) => void;
  onCollect: (item: RepairListItem) => void;
  onOpenSale: (item: SaleListItem) => void;
  onNewRepair: (phone: string) => void;
}

/** Digits of the term when it reads as a Malaysian phone number, else null. */
const phoneOf = (term: string): string | null => {
  const digits = term.replace(/[\s-]/g, "");
  return /^\+?\d+$/.test(digits) && myPhoneSchema.safeParse(digits).success ? digits.replace("+", "") : null;
};

/** Search results, led by the customer row when the term is a phone number. */
export function GlobalSearchResults({ onNewRepair, ...props }: GlobalSearchResultsProps) {
  const phone = phoneOf(props.term);
  if (!phone) return <SearchMatches {...props} />;
  return (
    <div className="flex flex-col gap-4">
      <CustomerSearchRow phone={phone} onNewRepair={onNewRepair} />
      <SearchMatches {...props} />
    </div>
  );
}

/** Latest repairs and sales matching a phone, IMEI, ticket or receipt number. Online only. */
function SearchMatches({ term, onOpenRepair, onCollect, onOpenSale }: Omit<GlobalSearchResultsProps, "onNewRepair">) {
  const { t, locale } = useT();
  const { terminal, staff } = useSession();
  const scope = staff.role === "OWNER" ? {} : { outletId: terminal.outlet.id };
  const enabled = term.length >= SEARCH_MIN_CHARS;
  const query = { page: 1, pageSize: LIMIT, search: term, ...scope };
  const repairs = useQuery({
    queryKey: ["search", "repairs", term, scope],
    queryFn: () => unwrap(api.repairs.get({ query })),
    networkMode: "online",
    enabled,
  });
  const sales = useQuery({
    queryKey: ["search", "sales", term, scope],
    queryFn: () => unwrap(api.sales.get({ query })),
    networkMode: "online",
    enabled,
  });

  if (!enabled) return <p className="text-sm text-muted-foreground">{t("search.minChars")}</p>;
  if (repairs.isPending || sales.isPending) return <Skeleton className="h-48 w-full" />;
  const error = repairs.error ?? sales.error;
  if (error) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {error.message}
      </p>
    );
  }
  const repairItems = repairs.data?.items ?? [];
  const saleItems = sales.data?.items ?? [];
  if (repairItems.length === 0 && saleItems.length === 0) return <EmptyState>{t("search.empty", { query: term })}</EmptyState>;
  const truncated = (repairs.data?.total ?? 0) > LIMIT || (sales.data?.total ?? 0) > LIMIT;

  return (
    <div data-testid="search-results" className="flex max-h-[60dvh] flex-col gap-4 overflow-y-auto max-md:max-h-none">
      {repairItems.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-bold uppercase tracking-wider">{t("search.repairs")}</h3>
          {repairItems.map((item) => (
            <div key={item.id} className="flex items-center gap-2">
              <SelectableTile
                className="flex-1"
                icon={<WrenchIcon />}
                title={<span className="font-mono">{item.ticketNumber}</span>}
                subtitle={`${item.customerName} · ${item.deviceLabel}`}
                onClick={() => onOpenRepair(item)}
              />
              {item.status === "READY" && item.outletId === terminal.outlet.id ? (
                <Button type="button" onClick={() => onCollect(item)}>
                  {t("search.collectPay")}
                </Button>
              ) : (
                <StatusBadge status={item.status} className="shrink-0" />
              )}
            </div>
          ))}
        </section>
      ) : null}
      {saleItems.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-bold uppercase tracking-wider">{t("search.sales")}</h3>
          {saleItems.map((item) => (
            <div key={item.id} className="flex items-center gap-2">
              <SelectableTile
                className="flex-1"
                icon={<ReceiptIcon />}
                title={<span className="font-mono">{item.receiptNumber}</span>}
                subtitle={`${formatDateTime(item.createdAt, locale)} · ${formatSen(item.totalAmountSen)}`}
                onClick={() => onOpenSale(item)}
              />
              <StatusBadge status={item.status} className="shrink-0" />
            </div>
          ))}
        </section>
      ) : null}
      {truncated ? <p className="text-sm text-muted-foreground">{t("search.latestOnly", { count: LIMIT })}</p> : null}
    </div>
  );
}
