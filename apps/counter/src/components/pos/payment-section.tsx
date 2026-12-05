import { Button, CurrencyInput, FormField, ToggleGroup, ToggleGroupItem, useT } from "@baiki/ui";
import { PAYMENT_METHODS, formatSen, type PaymentMethod } from "@baiki/shared";
import type { CartTotals } from "../../lib/pos-cart";
import { quickTenders } from "../../lib/quick-tenders";

interface PaymentSectionProps {
  method: PaymentMethod;
  totals: CartTotals;
  onMethod: (method: PaymentMethod) => void;
  onTendered: (sen: number) => void;
}

const isMethod = (value: string): value is PaymentMethod => (PAYMENT_METHODS as readonly string[]).includes(value);

export function PaymentSection({ method, totals, onMethod, onTendered }: PaymentSectionProps) {
  const { t } = useT();
  const short = method === "CASH" && totals.tenderedSen < totals.totalSen;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm font-semibold">{t("pos.paymentMethod")}</p>
      <ToggleGroup
        type="single"
        aria-label={t("pos.paymentMethod")}
        value={method}
        onValueChange={(value) => (isMethod(value) ? onMethod(value) : undefined)}
        className="w-full flex-wrap gap-2"
      >
        {PAYMENT_METHODS.map((value) => (
          <ToggleGroupItem key={value} value={value} className="flex-1 first:ml-0">
            {t(`payment.${value}`)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {method === "CASH" ? (
        <>
          <FormField label={t("pos.tendered")} error={short ? t("pos.tenderInsufficient") : undefined}>
            {(control) => <CurrencyInput {...control} value={totals.tenderedSen} onValueChange={onTendered} />}
          </FormField>
          <div className="flex flex-wrap gap-2">
            {quickTenders(totals.totalSen).map((amount, index) => (
              <Button key={amount} type="button" variant="outline" className="flex-1" onClick={() => onTendered(amount)}>
                {index === 0 ? t("pos.exact") : formatSen(amount, { symbol: false })}
              </Button>
            ))}
          </div>
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">{t("pos.change")}</span>
            <span data-testid="change" className="font-mono text-lg font-bold">
              {formatSen(totals.changeSen)}
            </span>
          </div>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          {t("pos.tenderedEqualsTotal")}: <span className="font-mono">{formatSen(totals.totalSen)}</span>
        </p>
      )}
      {method === "SPLIT" ? <p className="text-sm text-muted-foreground">{t("pos.splitNote")}</p> : null}
    </div>
  );
}
