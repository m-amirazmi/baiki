import { PRICE_CHANGED } from "@baiki/shared";
import { ApiRequestError } from "./api-error";
import { enqueueSale, postDirectSale, processOutbox, recordDirectSale } from "./outbox";
import { buildSalePayload, type CartState } from "./pos-cart";
import { cartToReceiptSnapshot } from "./sale-receipt";

export interface SubmitContext {
  clientMutationId: string;
  staffId: string;
  cashierName: string;
  outletName: string;
  online: boolean;
}

export type SubmitResult =
  /** Saved to the outbox (path A); replay was kicked off when online. */
  | { kind: "QUEUED" }
  /** Discounted sale accepted by the server directly (path B). */
  | { kind: "DIRECT" }
  /** Network failed on the direct path. Keep cart, id and PIN in memory and retry with the same id. */
  | { kind: "CONNECTION_LOST" }
  | { kind: "PIN_REJECTED"; lockedUntil: number | null }
  | { kind: "PRICE_CHANGED" }
  | { kind: "ERROR"; code: string };

/**
 * Path A (no discount): outbox first, online or offline. Path B (discount, online only): direct post
 * with the manager PIN, then record the finished sale. The PIN is never written to Dexie.
 */
export async function submitSale(cart: CartState, ctx: SubmitContext): Promise<SubmitResult> {
  const payload = buildSalePayload(cart, ctx.clientMutationId);
  const receipt = cartToReceiptSnapshot(cart, ctx);

  if (payload.discountAmountSen === 0) {
    await enqueueSale(payload, receipt, ctx.staffId);
    if (ctx.online) void processOutbox(ctx.staffId);
    return { kind: "QUEUED" };
  }

  const pin = cart.approval?.pin;
  if (!ctx.online || !pin) return { kind: "CONNECTION_LOST" };
  try {
    const sale = await postDirectSale(payload, pin);
    await recordDirectSale(payload, receipt, ctx.staffId, {
      saleId: sale.id,
      receiptNumber: sale.receiptNumber,
      totalAmountSen: sale.totalAmountSen,
    });
    return { kind: "DIRECT" };
  } catch (cause) {
    if (!(cause instanceof ApiRequestError)) return { kind: "ERROR", code: "UNKNOWN" };
    if (cause.network) return { kind: "CONNECTION_LOST" };
    if (cause.code === "INVALID_MANAGER_PIN" || cause.code === "PIN_LOCKED") {
      const lockedUntil = cause.retryAfterSeconds ? Date.now() + cause.retryAfterSeconds * 1000 : null;
      return { kind: "PIN_REJECTED", lockedUntil };
    }
    if (cause.code === PRICE_CHANGED) return { kind: "PRICE_CHANGED" };
    return { kind: "ERROR", code: cause.code };
  }
}
