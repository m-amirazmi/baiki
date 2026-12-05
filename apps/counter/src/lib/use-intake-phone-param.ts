import { useEffect, useRef } from "react";
import { useNavigate, useSearch } from "@tanstack/react-router";

/** New repair from global search: hands the `?phone=` number to `onPhone` once, then clears the param. */
export function useIntakePhoneParam(onPhone: (phone: string) => void): void {
  const navigate = useNavigate();
  const phone = useSearch({ from: "/intake", select: (s) => s.phone });
  const handled = useRef<string | null>(null);

  useEffect(() => {
    // Forget the number once the param is cleared, so the same customer can be started again.
    if (!phone) handled.current = null;
    if (!phone || handled.current === phone) return;
    handled.current = phone;
    onPhone(phone);
    void navigate({ to: "/intake", search: {}, replace: true });
  }, [phone, onPhone, navigate]);
}
