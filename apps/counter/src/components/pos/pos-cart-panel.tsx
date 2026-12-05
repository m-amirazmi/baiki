import { Button, EmptyState, SummaryPanel, useT } from "@baiki/ui";
import { formatSen } from "@baiki/shared";
import { cartTotals, type CartAction, type CartState } from "../../lib/pos-cart";
import { errorKey } from "../../lib/error-keys";
import { CartLineRow } from "./cart-line-row";
import { DiscountControl } from "./discount-control";
import { PaymentSection } from "./payment-section";

interface PosCartPanelProps {
  cart: CartState;
  online: boolean;
  canCheckout: boolean;
  saving: boolean;
  /** Translated problem from the last submit attempt. */
  notice: string | null;
  /** Remaining stock for a cart line, or null when unlimited. Applied to quantity edits. */
  availableFor: (key: string) => number | null;
  dispatch: (action: CartAction) => void;
  onApplyDiscount: (sen: number) => void;
  onCheckout: () => void;
}

export function PosCartPanel({ cart, online, canCheckout, saving, notice, availableFor, dispatch, onApplyDiscount, onCheckout }: PosCartPanelProps) {
  const { t } = useT();
  const totals = cartTotals(cart);
  const needsApproval = cart.discountSen > 0 && !online;
  const rows = [{ label: t("pos.subtotal"), value: formatSen(totals.subtotalSen), mono: true }];
  if (totals.discountSen > 0) rows.push({ label: t("pos.discount"), value: `-${formatSen(totals.discountSen)}`, mono: true });

  return (
    <SummaryPanel
      title={t("pos.cart.title")}
      rows={rows}
      total={{ label: t("pos.total"), value: <span data-testid="cart-total">{formatSen(totals.totalSen)}</span>, mono: true }}
      footer={
        <div className="flex flex-col gap-2">
          {notice ? (
            <p role="alert" className="text-sm text-destructive">
              {notice}
            </p>
          ) : null}
          {needsApproval ? <p className="text-sm text-muted-foreground">{t(errorKey("MANAGER_PIN_REQUIRED"))}</p> : null}
          <Button type="button" size="xl" disabled={!canCheckout} onClick={onCheckout}>
            {t("pos.completeSale")}
          </Button>
        </div>
      }
    >
      {cart.lines.length === 0 ? (
        <EmptyState>{t("pos.cart.empty")}</EmptyState>
      ) : (
        <ul className="flex flex-col">
          {cart.lines.map((line) => (
            <CartLineRow
              key={line.key}
              line={line}
              onQuantity={(quantity) => dispatch({ type: "SET_QTY", key: line.key, quantity, available: availableFor(line.key) })}
              onRemove={() => dispatch({ type: "REMOVE", key: line.key })}
            />
          ))}
        </ul>
      )}
      {cart.lines.length > 0 ? (
        <Button type="button" variant="outline" onClick={() => dispatch({ type: "CLEAR" })}>
          {t("pos.cart.clear")}
        </Button>
      ) : null}
      <DiscountControl
        cart={cart}
        subtotalSen={totals.subtotalSen}
        online={online}
        onApply={onApplyDiscount}
        onRemove={() => dispatch({ type: "SET_DISCOUNT", sen: 0 })}
      />
      <PaymentSection
        method={cart.paymentMethod}
        totals={totals}
        onMethod={(method) => dispatch({ type: "SET_PAYMENT", method })}
        onTendered={(sen) => dispatch({ type: "SET_TENDERED", sen })}
      />
      {saving ? <span className="sr-only">{t("outbox.SYNCING")}</span> : null}
    </SummaryPanel>
  );
}
