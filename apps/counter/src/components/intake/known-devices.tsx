import { InfoBadge, InfoMeta, SelectableTile, useT } from "@baiki/ui";
import type { KnownDevice } from "@baiki/shared";
import { ShieldCheckIcon, ShoppingBagIcon, SmartphoneIcon } from "lucide-react";
import { formatDate } from "../../lib/format";
import { isKnownDeviceSelected, type IntakeDraft } from "../../lib/intake-draft";
import { knownDeviceHistory, knownDeviceWarranty } from "../../lib/known-device-labels";

interface KnownDevicesProps {
  devices: KnownDevice[];
  draft: IntakeDraft;
  onPick: (device: KnownDevice) => void;
}

/** Devices the shop has already seen for this customer (repairs and serialized purchases), newest first. */
export function KnownDevices({ devices, draft, onPick }: KnownDevicesProps) {
  const { t, locale } = useT();
  const meta = (device: KnownDevice) => {
    const history = knownDeviceHistory(device);
    const warranty = knownDeviceWarranty(device);
    return (
      <>
        {history ? <InfoMeta label={history.label} value={formatDate(history.at, locale)} /> : null}
        {warranty ? (
          <InfoBadge
            data-testid="known-device-warranty"
            variant="default"
            icon={<ShieldCheckIcon />}
            label={warranty.label}
            value={formatDate(warranty.at, locale)}
          />
        ) : null}
      </>
    );
  };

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
