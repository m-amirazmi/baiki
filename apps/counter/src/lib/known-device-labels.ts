import type { InfoLabel, KnownDevice } from "@baiki/shared";

export interface DeviceLabel {
  label: InfoLabel;
  /** ISO date; the view formats it for the locale. */
  at: string;
}

/** The history line on a known-device tile: "Bought" for a purchase, otherwise "Repaired" with the last ticket's date. */
export function knownDeviceHistory(device: KnownDevice): DeviceLabel | null {
  if (device.source === "PURCHASE" && device.purchasedAt) return { label: "bought", at: device.purchasedAt };
  if (device.lastTicket) return { label: "repaired", at: device.lastTicket.createdAt };
  return null;
}

/** The warranty badge: only a device whose last completed repair is still inside the window carries one. */
export function knownDeviceWarranty(device: KnownDevice): DeviceLabel | null {
  return device.rework ? { label: "warranty", at: device.rework.expiresAt } : null;
}
