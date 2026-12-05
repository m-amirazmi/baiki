import { Button, Input, useT } from "@baiki/ui";
import { MinusIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { formatSen } from "@baiki/shared";
import type { CartLine } from "../../lib/pos-cart";

interface CartLineRowProps {
  line: CartLine;
  onQuantity: (quantity: number) => void;
  onRemove: () => void;
}

const adjustable = (line: CartLine): boolean =>
  line.lineType === "SERVICE" || (line.lineType === "RETAIL" && line.serializedUnitId === null);

export function CartLineRow({ line, onQuantity, onRemove }: CartLineRowProps) {
  const { t } = useT();
  const imei = line.lineType === "RETAIL" ? line.imei : null;
  return (
    <li data-testid="cart-line" className="flex flex-col gap-2 border-b py-3 last:border-b-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="break-words text-sm font-bold">{line.name}</p>
          {imei ? <p className="font-mono text-xs text-muted-foreground">{imei}</p> : null}
          <p className="font-mono text-xs text-muted-foreground">{formatSen(line.unitPriceSen)}</p>
        </div>
        <p className="shrink-0 font-mono text-sm font-bold">{formatSen(line.unitPriceSen * line.quantity)}</p>
      </div>
      <div className="flex items-center justify-between gap-2">
        {adjustable(line) ? (
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={t("pos.cart.decrease")}
              disabled={line.quantity <= 1}
              onClick={() => onQuantity(line.quantity - 1)}
            >
              <MinusIcon />
            </Button>
            <Input
              aria-label={t("pos.cart.quantity")}
              inputMode="numeric"
              className="w-20 text-center font-mono"
              value={String(line.quantity)}
              onChange={(event) => {
                const next = Number(event.target.value.replace(/\D/g, ""));
                if (Number.isSafeInteger(next) && next > 0) onQuantity(next);
              }}
            />
            <Button type="button" variant="outline" size="icon" aria-label={t("pos.cart.increase")} onClick={() => onQuantity(line.quantity + 1)}>
              <PlusIcon />
            </Button>
          </div>
        ) : (
          <span className="font-mono text-sm text-muted-foreground">x{line.quantity}</span>
        )}
        <Button type="button" variant="outline" size="icon" aria-label={t("pos.cart.remove")} onClick={onRemove}>
          <Trash2Icon />
        </Button>
      </div>
    </li>
  );
}
