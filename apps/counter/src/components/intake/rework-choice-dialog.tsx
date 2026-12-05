import { SelectableTile, useT } from "@baiki/ui";
import type { KnownDevice } from "@baiki/shared";
import { PlusIcon, ShieldCheckIcon } from "lucide-react";
import { formatDate } from "../../lib/format";
import { ResponsiveModal } from "../responsive-modal";

interface ReworkChoiceDialogProps {
  /** A known device with an open warranty window; null closes the dialog. */
  device: KnownDevice | null;
  onChoose: (device: KnownDevice, rework: boolean) => void;
  onCancel: () => void;
}

/** Asked when a known device is still under warranty: link this intake as a rework, or start a chargeable repair. */
export function ReworkChoiceDialog({ device, onChoose, onCancel }: ReworkChoiceDialogProps) {
  const { t, locale } = useT();
  const rework = device?.rework;
  if (!device || !rework) return null;
  const ticket = rework.ticketNumber;
  return (
    <ResponsiveModal
      open
      onOpenChange={(open) => (open ? undefined : onCancel())}
      title={t("intake.reworkChoiceTitle")}
      description={t("intake.reworkChoiceDescription", {
        device: device.deviceLabel,
        ticket,
        date: formatDate(rework.expiresAt, locale),
      })}
    >
      <div role="radiogroup" aria-label={t("intake.reworkChoiceTitle")} className="flex flex-col gap-2">
        <SelectableTile
          size="lg"
          data-testid="rework-choice-rework"
          icon={<ShieldCheckIcon />}
          title={t("intake.reworkOption", { ticket })}
          subtitle={t("intake.reworkOptionHint", { ticket })}
          onClick={() => onChoose(device, true)}
        />
        <SelectableTile
          size="lg"
          data-testid="rework-choice-new"
          icon={<PlusIcon />}
          title={t("intake.newRepairOption")}
          subtitle={t("intake.newRepairOptionHint")}
          onClick={() => onChoose(device, false)}
        />
      </div>
    </ResponsiveModal>
  );
}
