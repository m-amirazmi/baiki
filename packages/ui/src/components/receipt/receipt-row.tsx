import type { ReactNode } from "react";
import { cn } from "../../lib/utils";

export function ReceiptRow({ label, value, bold }: { label: ReactNode; value: ReactNode; bold?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-2", bold && "font-bold")}>
      <span>{label}</span>
      <span className="text-right">{value}</span>
    </div>
  );
}

export function ReceiptRule() {
  return <hr className="my-2 border-t border-dashed border-current" />;
}
