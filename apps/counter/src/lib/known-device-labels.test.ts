import { describe, expect, test } from "bun:test";
import type { CustomerTicketSummary, KnownDevice } from "@baiki/shared";
import { knownDeviceHistory, knownDeviceWarranty } from "./known-device-labels";

const ticket: CustomerTicketSummary = {
  id: "0193f1a0-0000-7000-8000-000000000042",
  ticketNumber: "R-2611-0042",
  outletId: "0193f1a0-0000-7000-8000-000000000001",
  outletName: "KT",
  deviceLabel: "Apple iPhone 13",
  status: "COMPLETED",
  createdAt: "2026-11-20T00:00:00.000Z",
  completedAt: "2026-11-25T00:00:00.000Z",
};

const device = (patch: Partial<KnownDevice>): KnownDevice => ({
  key: "356938035643825",
  source: "REPAIR",
  categoryId: null,
  brandId: null,
  modelId: null,
  deviceLabel: "Apple iPhone 13",
  imeiOrSerial: "356938035643825",
  lastSeenAt: "2026-11-20T00:00:00.000Z",
  purchasedAt: null,
  lastTicket: null,
  rework: null,
  ...patch,
});

describe("known device labels", () => {
  test("a purchase shows Bought with the sale date, even when it was also repaired", () => {
    expect(knownDeviceHistory(device({ source: "PURCHASE", purchasedAt: "2026-10-21T00:00:00.000Z", lastTicket: ticket }))).toEqual({
      label: "bought",
      at: "2026-10-21T00:00:00.000Z",
    });
  });

  test("a repaired device shows Repaired with its last ticket date", () => {
    expect(knownDeviceHistory(device({ lastTicket: ticket }))).toEqual({ label: "repaired", at: ticket.createdAt });
  });

  test("no history line without a sale or a ticket", () => {
    expect(knownDeviceHistory(device({}))).toBeNull();
  });

  test("the warranty badge appears only inside the window, dated by its expiry", () => {
    expect(knownDeviceWarranty(device({}))).toBeNull();
    const rework = { ticketId: ticket.id, ticketNumber: ticket.ticketNumber, completedAt: "2026-11-25T00:00:00.000Z", expiresAt: "2026-12-25T00:00:00.000Z" };
    expect(knownDeviceWarranty(device({ rework }))).toEqual({ label: "warranty", at: "2026-12-25T00:00:00.000Z" });
  });
});
