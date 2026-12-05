import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Checkbox, FormField, Input, Label, ManagerPinModal, SegmentedToggle, useT } from "@baiki/ui";
import type { InventoryItemDto } from "@baiki/shared";
import { api } from "../../lib/api";
import { ApiRequestError, unwrap } from "../../lib/api-error";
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
import { UnitChecklist } from "./unit-checklist";

type Direction = "ADD" | "REMOVE";

interface StockAdjustmentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Manual correction. The form is step one; a manager PIN confirms it and is sent with the request. */
export function StockAdjustmentModal({ open, onOpenChange }: StockAdjustmentModalProps) {
  const { t } = useT();
  const queryClient = useQueryClient();
  const { actionable, defaultOutletId, isOwner } = useOutlets();
  const [outletId, setOutletId] = useState("");
  const [item, setItem] = useState<InventoryItemDto | null>(null);
  const [direction, setDirection] = useState<Direction>("REMOVE");
  const [quantity, setQuantity] = useState("1");
  const [imeiText, setImeiText] = useState("");
  const [unitIds, setUnitIds] = useState<string[]>([]);
  const [reason, setReason] = useState("");
  const [allowNegative, setAllowNegative] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const [lockedUntil, setLockedUntil] = useState<number | null>(null);

  const outlet = outletId || defaultOutletId || (actionable.length === 1 ? (actionable[0]?.id ?? "") : "");
  const serialized = item?.isSerialized === true;
  const parsed = parseImeis(imeiText);
  const adding = direction === "ADD";
  const magnitude = serialized ? (adding ? parsed.imeis.length : unitIds.length) : toQuantity(quantity);
  const serialsOk = !serialized || !adding || (parsed.invalid.length === 0 && parsed.duplicates.length === 0);
  const ready = outlet !== "" && item !== null && magnitude >= 1 && serialsOk && reason.trim().length >= 3;

  const reset = () => {
    setItem(null);
    setQuantity("1");
    setImeiText("");
    setUnitIds([]);
    setReason("");
    setAllowNegative(false);
  };

  const adjust = useMutation({
    networkMode: "online",
    mutationFn: (managerPin: string) =>
      unwrap(
        api.inventory.adjust.post({
          outletId: outlet,
          itemId: item?.id ?? "",
          quantityDelta: adding ? magnitude : -magnitude,
          reason: reason.trim(),
          managerPin,
          allowNegative: isOwner && allowNegative && !serialized && !adding ? true : undefined,
          imeis: serialized && adding ? parsed.imeis : undefined,
          serializedUnitIds: serialized && !adding ? unitIds : undefined,
        }),
      ),
    onSuccess: async () => {
      await invalidateInventory(queryClient);
      reset();
      onOpenChange(false);
    },
  });

  const approve = async (pin: string): Promise<void> => {
    try {
      await adjust.mutateAsync(pin);
    } catch (cause) {
      if (cause instanceof ApiRequestError && cause.code === "PIN_LOCKED" && cause.retryAfterSeconds) {
        setLockedUntil(Date.now() + cause.retryAfterSeconds * 1000);
      }
      throw new Error(errorText(cause, t), { cause });
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (ready) setPinOpen(true);
  };

  return (
    <>
      <ResponsiveModal open={open} onOpenChange={onOpenChange} title={t("inv.adjust")} description={t("inv.adjustHint")}>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <OutletField label={t("form.outlet")} value={outlet} onValueChange={setOutletId} outlets={actionable} />
          <ItemPicker
            value={item}
            onChange={(next) => {
              setItem(next);
              setUnitIds([]);
            }}
          />
          <SegmentedToggle
            aria-label={t("inv.direction")}
            value={direction}
            onValueChange={(next) => {
              setDirection(next);
              setUnitIds([]);
            }}
            options={[
              { value: "REMOVE", label: t("inv.adjustRemove") },
              { value: "ADD", label: t("inv.adjustAdd") },
            ]}
            className="w-full [&>button]:flex-1"
          />
          {serialized && adding ? <ImeiField value={imeiText} onChange={setImeiText} parsed={parsed} /> : null}
          {serialized && !adding && item ? (
            <UnitChecklist outletId={outlet} itemId={item.id} status="IN_STOCK" selected={unitIds} onChange={setUnitIds} />
          ) : null}
          {!serialized ? <QuantityField label={t("form.quantity")} value={quantity} onChange={setQuantity} /> : null}
          <FormField label={t("form.reason")} helper={t("inv.reasonHint")}>
            {(control) => <Input {...control} value={reason} onChange={(event) => setReason(event.target.value)} />}
          </FormField>
          {isOwner && !serialized && !adding ? (
            <div className="flex min-h-(--control-h) items-center gap-3">
              <Checkbox id="allow-negative" checked={allowNegative} onCheckedChange={(value) => setAllowNegative(value === true)} />
              <Label htmlFor="allow-negative">{t("inv.allowNegative")}</Label>
            </div>
          ) : null}
          <ModalActions
            onCancel={() => onOpenChange(false)}
            submitLabel={t("inv.continueToPin")}
            disabled={!ready}
          />
        </form>
      </ResponsiveModal>
      <ManagerPinModal open={pinOpen} onOpenChange={setPinOpen} onSubmit={approve} lockedUntil={lockedUntil} />
    </>
  );
}
