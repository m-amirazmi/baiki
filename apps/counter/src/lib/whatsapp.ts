import type { Translator } from "@baiki/shared";
import { trackerUrl } from "./format";

export interface HandoffTarget {
  techToken: string;
  ticketNumber: string;
  deviceLabel: string;
  techName: string | null;
  /** Digits with country prefix, e.g. 60123456789. */
  techPhone: string | null;
}

/** The message language follows the counter locale at the time of handoff. */
export function buildWhatsappLink(target: HandoffTarget, t: Translator): string | null {
  if (!target.techPhone) return null;
  const url = trackerUrl("t", target.techToken);
  const message = { ticket: target.ticketNumber, device: target.deviceLabel, url };
  const text = target.techName
    ? t("handoff.message", { ...message, name: target.techName })
    : t("handoff.messageNoName", message);
  return `https://wa.me/${target.techPhone}?text=${encodeURIComponent(text)}`;
}

