import { Badge, SelectableTile, useT } from "@baiki/ui";
import type { KnownDevice } from "@baiki/shared";
import { ShieldCheckIcon, ShoppingBagIcon, SmartphoneIcon } from "lucide-react";
import { formatDate } from "../../lib/format";
import { isKnownDeviceSelected, type IntakeDraft } from "../../lib/intake-draft";

interface KnownDevicesProps {
  devices: KnownDevice[];
  draft: IntakeDraft;
  onPick: (device: KnownDevice) => void;
}

/** Devices the shop has already seen for this customer (repairs and serialized purchases), newest first. */
export function KnownDevices({ devices, draft, onPick }: KnownDevicesProps) {
  const { t, locale } = useT();
  const history = (device: KnownDevice): string | null => {
    if (device.source === "PURCHASE" && device.purchasedAt) {
      return t("intake.boughtHere", { date: formatDate(device.purchasedAt, locale) });
    }
    if (device.lastTicket) return t("intake.lastRepair", { date: formatDate(device.lastTicket.createdAt, locale) });
    return null;
  };
  const meta = (device: KnownDevice) => (
    <>
      {history(device) ? <span>{history(device)}</span> : null}
      {device.rework ? (
        <Badge data-testid="known-device-warranty" className="max-w-full whitespace-normal text-left">
          <ShieldCheckIcon />
          {t("intake.underWarranty", { date: formatDate(device.rework.expiresAt, locale) })}
        </Badge>
      ) : null}
    </>
  );

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-sm font-bold uppercase tracking-wider">{t("intake.knownDevices")}</h2>
      <div role="radiogroup" aria-label={t("intake.knownDevices")} className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {devices.map((device) => (
          <SelectableTile
            key={device.key}
            size="lg"
            data-testid="known-device"
            icon={device.source === "PURCHASE" ? <ShoppingBagIcon /> : <SmartphoneIcon />}
            title={device.deviceLabel}
            subtitle={device.imeiOrSerial ? t("intake.imeiTail", { tail: device.imeiOrSerial.slice(-4) }) : undefined}
            meta={meta(device)}
            selected={isKnownDeviceSelected(draft, device)}
            onClick={() => onPick(device)}
          />
        ))}
      </div>
    </section>
  );
}
