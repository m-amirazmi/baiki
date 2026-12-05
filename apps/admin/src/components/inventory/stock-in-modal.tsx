import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FormField, Input, useT } from "@baiki/ui";
import type { InventoryItemDto } from "@baiki/shared";
import { api } from "../../lib/api";
import { unwrap } from "../../lib/api-error";
import { errorText } from "../../lib/error-text";
import { parseImeis } from "../../lib/imei";
import { invalidateInventory } from "../../lib/queries";
import { useOutlets } from "../../lib/use-outlets";
import { ModalActions } from "../modal-actions";
import { OutletField } from "../outlet-field";
import { QuantityField } from "../quantity-field";
import { toQuantity } from "../../lib/quantity";
import { ResponsiveModal } from "../responsive-modal";
import { ImeiField } from "./imei-field";
import { ItemPicker } from "./item-picker";

interface StockInModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function StockInModal({ open, onOpenChange }: StockInModalProps) {
  const { t } = useT();
  const queryClient = useQueryClient();
  const { actionable, defaultOutletId } = useOutlets();
  const [outletId, setOutletId] = useState("");
  const [item, setItem] = useState<InventoryItemDto | null>(null);
  const [quantity, setQuantity] = useState("1");
  const [imeiText, setImeiText] = useState("");
  const [reason, setReason] = useState("");

  const serialized = item?.isSerialized === true;
  const parsed = parseImeis(imeiText);
  const effectiveOutlet = outletId || defaultOutletId || (actionable.length === 1 ? (actionable[0]?.id ?? "") : "");
  const qty = serialized ? parsed.imeis.length : toQuantity(quantity);
  const serialsOk = !serialized || (parsed.invalid.length === 0 && parsed.duplicates.length === 0 && qty > 0);
  const ready = effectiveOutlet !== "" && item !== null && qty >= 1 && serialsOk;

  const stockIn = useMutation({
    networkMode: "online",
    mutationFn: () =>
      unwrap(
        api.inventory["stock-in"].post({
          outletId: effectiveOutlet,
          itemId: item?.id ?? "",
          quantity: qty,
          imeis: serialized ? parsed.imeis : undefined,
          reason: reason.trim() === "" ? undefined : reason.trim(),
        }),
      ),
    onSuccess: async () => {
      await invalidateInventory(queryClient);
      onOpenChange(false);
      setItem(null);
      setQuantity("1");
      setImeiText("");
      setReason("");
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (ready) stockIn.mutate();
  };

  return (
    <ResponsiveModal open={open} onOpenChange={onOpenChange} title={t("inv.stockIn")} description={t("inv.stockInHint")}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <OutletField label={t("form.outlet")} value={effectiveOutlet} onValueChange={setOutletId} outlets={actionable} />
        <ItemPicker value={item} onChange={setItem} />
        {serialized ? (
          <ImeiField value={imeiText} onChange={setImeiText} parsed={parsed} />
        ) : (
          <QuantityField label={t("form.quantity")} value={quantity} onChange={setQuantity} />
        )}
        <FormField label={t("form.reasonOptional")}>
          {(control) => <Input {...control} value={reason} onChange={(event) => setReason(event.target.value)} />}
        </FormField>
        <ModalActions
          onCancel={() => onOpenChange(false)}
          submitLabel={t("inv.stockIn")}
          pending={stockIn.isPending}
          disabled={!ready}
          error={stockIn.error ? errorText(stockIn.error, t) : null}
        />
      </form>
    </ResponsiveModal>
  );
}
