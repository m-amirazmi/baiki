import { useState } from "react";
import { Badge, Button, CurrencyInput, FormField, useT } from "@baiki/ui";
import { formatSen } from "@baiki/shared";
import { hasValidApproval, type CartState } from "../../lib/pos-cart";

interface DiscountControlProps {
  cart: CartState;
  subtotalSen: number;
  online: boolean;
  /** Commits the typed amount and opens the manager PIN modal. */
  onApply: (sen: number) => void;
  onRemove: () => void;
}

/** Discounts always need a manager PIN, so they are disabled offline (with the reason shown). */
export function DiscountControl({ cart, subtotalSen, online, onApply, onRemove }: DiscountControlProps) {
  const { t } = useT();
  const [draft, setDraft] = useState(0);
  const approved = hasValidApproval(cart);
  const exceeds = draft > subtotalSen;

  if (approved && cart.approval) {
    return (
      <div className="flex flex-col gap-2" data-testid="discount-approved">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-semibold">{t("pos.discount")}</span>
          <span className="font-mono text-sm font-bold">-{formatSen(cart.discountSen)}</span>
        </div>
        <Badge variant="outline" className="self-start">
          {t("pos.discount.approvedBy", { name: cart.approval.approverName })}
        </Badge>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setDraft(0);
            onRemove();
          }}
        >
          {t("pos.discount.remove")}
        </Button>
      </div>
    );
  }

  return (
    <FormField
      label={t("pos.discount")}
      error={exceeds ? t("pos.discount.exceeds") : undefined}
      helper={online ? t("pos.discount.helper") : t("pos.discount.offlineDisabled")}
    >
      {(control) => (
        <div className="flex gap-2">
          <CurrencyInput {...control} value={draft} onValueChange={setDraft} disabled={!online || subtotalSen === 0} />
          <Button type="button" variant="outline" disabled={!online || draft === 0 || exceeds} onClick={() => onApply(draft)}>
            {t("pos.discount.apply")}
          </Button>
        </div>
      )}
    </FormField>
  );
}
