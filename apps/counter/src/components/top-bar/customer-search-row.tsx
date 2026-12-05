import { Button, SelectableTile, Skeleton, useT } from "@baiki/ui";
import { UserIcon, UserPlusIcon, WrenchIcon } from "lucide-react";
import { useCustomerLookup } from "../../lib/use-customer-lookup";

interface CustomerSearchRowProps {
  /** A valid MY phone, digits only. */
  phone: string;
  onNewRepair: (phone: string) => void;
}

/** The customer behind a phone search (or "New customer"), with a shortcut into repair intake. */
export function CustomerSearchRow({ phone, onNewRepair }: CustomerSearchRowProps) {
  const { t } = useT();
  const lookup = useCustomerLookup(phone);
  const customer = lookup.data?.customer ?? null;
  const start = () => onNewRepair(phone);

  return (
    <section data-testid="search-customer" className="flex flex-col gap-2">
      <h3 className="text-sm font-bold uppercase tracking-wider">{t("common.customer")}</h3>
      <div className="flex items-center gap-2">
        {lookup.isPending && !lookup.isError ? (
          <Skeleton className="h-(--control-h) flex-1" />
        ) : (
          <SelectableTile
            className="flex-1"
            icon={customer ? <UserIcon /> : <UserPlusIcon />}
            title={<span data-testid="search-customer-name">{customer?.name ?? t("intake.newCustomer")}</span>}
            subtitle={<span className="font-mono">{phone}</span>}
            onClick={start}
          />
        )}
        <Button type="button" onClick={start}>
          <WrenchIcon />
          {t("search.newRepair")}
        </Button>
      </div>
    </section>
  );
}
