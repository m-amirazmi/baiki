import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FormField, Input, useT } from "@baiki/ui";
import type { InventoryItemDto } from "@baiki/shared";
import { api } from "../../lib/api";
import { unwrap } from "../../lib/api-error";
import { errorText } from "../../lib/error-text";
import { invalidateInventory } from "../../lib/queries";
import { useOutlets } from "../../lib/use-outlets";
import { ModalActions } from "../modal-actions";
import { OutletField } from "../outlet-field";
import { QuantityField } from "../quantity-field";
import { toQuantity } from "../../lib/quantity";
import { ResponsiveModal } from "../responsive-modal";
import { ItemPicker } from "./item-picker";
import { UnitChecklist } from "./unit-checklist";

interface TransferStockModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Atomic branch-to-branch transfer. Serialized items move the units picked below. */
export function TransferStockModal({ open, onOpenChange }: TransferStockModalProps) {
  const { t } = useT();
  const queryClient = useQueryClient();
  const { outlets, actionable, defaultOutletId } = useOutlets();
  const [fromId, setFromId] = useState("");
  const [toId, setToId] = useState("");
  const [item, setItem] = useState<InventoryItemDto | null>(null);
  const [quantity, setQuantity] = useState("1");
  const [unitIds, setUnitIds] = useState<string[]>([]);
  const [reason, setReason] = useState("");

  const from = fromId || defaultOutletId || (actionable.length === 1 ? (actionable[0]?.id ?? "") : "");
  const serialized = item?.isSerialized === true;
  const qty = serialized ? unitIds.length : toQuantity(quantity);
  const ready = from !== "" && toId !== "" && from !== toId && item !== null && qty >= 1;

  const transfer = useMutation({
    networkMode: "online",
    mutationFn: () =>
      unwrap(
        api.inventory.transfer.post({
          fromOutletId: from,
          toOutletId: toId,
          itemId: item?.id ?? "",
          quantity: qty,
          serializedUnitIds: serialized ? unitIds : undefined,
          reason: reason.trim() === "" ? undefined : reason.trim(),
        }),
      ),
    onSuccess: async () => {
      await invalidateInventory(queryClient);
      onOpenChange(false);
      setItem(null);
      setUnitIds([]);
      setQuantity("1");
      setReason("");
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (ready) transfer.mutate();
  };

  return (
    <ResponsiveModal open={open} onOpenChange={onOpenChange} title={t("inv.transfer")} description={t("inv.transferHint")}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div className="grid gap-4 md:grid-cols-2">
          <OutletField
            label={t("inv.fromBranch")}
            value={from}
            onValueChange={(id) => {
              setFromId(id);
              setUnitIds([]);
            }}
            outlets={actionable}
          />
          <OutletField label={t("inv.toBranch")} value={toId} onValueChange={setToId} outlets={outlets.filter((o) => o.id !== from)} />
        </div>
        <ItemPicker
          value={item}
          onChange={(next) => {
            setItem(next);
            setUnitIds([]);
          }}
        />
        {serialized && item ? (
          <UnitChecklist outletId={from} itemId={item.id} status="IN_STOCK" selected={unitIds} onChange={setUnitIds} />
        ) : (
          <QuantityField label={t("form.quantity")} value={quantity} onChange={setQuantity} />
        )}
        <FormField label={t("form.reasonOptional")}>
          {(control) => <Input {...control} value={reason} onChange={(event) => setReason(event.target.value)} />}
        </FormField>
        <ModalActions
          onCancel={() => onOpenChange(false)}
          submitLabel={t("inv.transfer")}
          pending={transfer.isPending}
          disabled={!ready}
          error={transfer.error ? errorText(transfer.error, t) : null}
        />
      </form>
    </ResponsiveModal>
  );
}
