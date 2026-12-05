import type { Translator } from "@baiki/shared";
import type { CartError } from "./pos-cart";

/** Translated message for the last rejected cart action. */
export function cartErrorText(error: CartError, t: Translator): string {
  switch (error.code) {
    case "maxLines":
      return t("pos.cart.maxLines");
    case "maxQty":
      return t("pos.cart.maxQty");
    case "tooLarge":
      return t("pos.cart.tooLarge");
    case "invalidTicket":
      return t("pos.cart.invalidTicket");
    case "discountExceeds":
      return t("pos.discount.exceeds");
    case "onlyLeft":
      return t("pos.cart.onlyLeft", { count: error.count });
  }
}
