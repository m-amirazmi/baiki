import { useCallback, useReducer } from "react";
import { cartReduce, EMPTY_CART, type CartAction, type CartError, type CartResult, type CartState } from "./pos-cart";

interface Held {
  cart: CartState;
  error: CartError | null;
}

const reducer = (held: Held, action: CartAction): Held => {
  const result: CartResult = cartReduce(held.cart, action);
  return { cart: result.cart, error: result.error };
};

/** Cart state in memory (never persisted: it may hold a manager approval). `error` reflects the last action. */
export function usePosCart(): { cart: CartState; error: CartError | null; dispatch: (action: CartAction) => void; reset: () => void } {
  const [held, dispatch] = useReducer(reducer, { cart: EMPTY_CART, error: null });
  const reset = useCallback(() => dispatch({ type: "CLEAR" }), []);
  return { cart: held.cart, error: held.error, dispatch, reset };
}
