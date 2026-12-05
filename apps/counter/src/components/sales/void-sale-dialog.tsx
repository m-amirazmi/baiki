import { useState } from "react";
import { Button, FormField, ManagerPinModal, Textarea, useT } from "@baiki/ui";
import { ApiRequestError, unwrap } from "../../lib/api-error";
import { api } from "../../lib/api";
import { errorKey } from "../../lib/error-keys";
import { ResponsiveModal } from "../responsive-modal";

interface VoidSaleDialogProps {
  saleId: string | null;
  onClose: () => void;
  onVoided: () => void;
}

const MIN = 3;
const MAX = 500;

/** Reason first, then manager PIN. The PIN goes straight to the void request and is not kept. */
export function VoidSaleDialog({ saleId, onClose, onVoided }: VoidSaleDialogProps) {
  const { t } = useT();
  const [reason, setReason] = useState("");
  const [pinOpen, setPinOpen] = useState(false);
  const [lockedUntil, setLockedUntil] = useState<number | null>(null);
  const trimmed = reason.trim();
  const valid = trimmed.length >= MIN && trimmed.length <= MAX;

  const close = () => {
    setReason("");
    setPinOpen(false);
    onClose();
  };

  const submit = async (managerPin: string) => {
    if (!saleId) return;
    try {
      await unwrap(api.sales({ id: saleId }).void.post({ reason: trimmed, managerPin }));
      onVoided();
      close();
    } catch (cause) {
      if (!(cause instanceof ApiRequestError)) throw cause;
      if (cause.status === 429) setLockedUntil(Date.now() + (cause.retryAfterSeconds ?? 60) * 1000);
      throw new Error(t(cause.status === 403 ? "pin.rejected" : errorKey(cause.code)), { cause });
    }
  };

  return (
    <>
      <ResponsiveModal
        open={saleId !== null && !pinOpen}
        onOpenChange={(open) => (open ? undefined : close())}
        title={t("sales.voidTitle")}
        description={t("sales.voidDescription")}
      >
        <FormField label={t("sales.voidReason")} helper={t("sales.voidReasonHint")}>
          {(control) => (
            <Textarea {...control} value={reason} maxLength={MAX} onChange={(event) => setReason(event.target.value)} />
          )}
        </FormField>
        <Button type="button" variant="destructive" disabled={!valid} onClick={() => setPinOpen(true)}>
          {t("sales.voidContinue")}
        </Button>
      </ResponsiveModal>
      <ManagerPinModal
        open={saleId !== null && pinOpen}
        onOpenChange={(open) => (open ? undefined : setPinOpen(false))}
        onSubmit={submit}
        lockedUntil={lockedUntil}
        description={t("sales.voidDescription")}
      />
    </>
  );
}
