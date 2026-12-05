import { createContext, useContext, useEffect, useState } from "react";

/** Setter for whether the phone bottom bar (mode tabs) is hidden; provided by the counter top bar. */
export const BottomNavContext = createContext<((hidden: boolean) => void) | null>(null);

/** Owned by the top bar: whether a page has asked to hide the phone mode tabs. */
export function useBottomNavState() {
  const [hidden, setHidden] = useState(false);
  return { hidden, setHidden };
}

/** Hides the phone mode tabs while `hidden` is true and restores them when the page unmounts. */
export function useHideBottomNav(hidden: boolean) {
  const setHidden = useContext(BottomNavContext);
  useEffect(() => {
    if (!setHidden) return;
    setHidden(hidden);
    return () => setHidden(false);
  }, [hidden, setHidden]);
}
