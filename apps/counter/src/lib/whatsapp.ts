import { trackerUrl } from "./format";

export interface HandoffTarget {
  techToken: string;
  ticketNumber: string;
  deviceLabel: string;
  techName: string | null;
  /** Digits with country prefix, e.g. 60123456789. */
  techPhone: string | null;
}

export function buildWhatsappLink(target: HandoffTarget): string | null {
  if (!target.techPhone) return null;
  const url = trackerUrl("t", target.techToken);
  const text = `Hi${target.techName ? ` ${target.techName}` : ""}, new repair ${target.ticketNumber} (${target.deviceLabel}). Open the workbench: ${url}`;
  return `https://wa.me/${target.techPhone}?text=${encodeURIComponent(text)}`;
}

