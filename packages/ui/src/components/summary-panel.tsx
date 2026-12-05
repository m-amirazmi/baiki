import type { ReactNode } from "react";
import { cn } from "../lib/utils";
import { Separator } from "./ui/separator";

export interface SummaryRow {
  label: ReactNode;
  value: ReactNode;
  /** Render value in Fira Code (money, IMEI, numbers). */
  mono?: boolean;
}

export interface SummaryPanelProps {
  title: ReactNode;
  rows: SummaryRow[];
  /** Bold total row shown below the rows. */
  total?: SummaryRow;
  /** CTA area (e.g. the single xl button). */
  footer?: ReactNode;
  children?: ReactNode;
  className?: string;
}

export function SummaryPanel({ title, rows, total, footer, children, className }: SummaryPanelProps) {
  return (
    <aside className={cn("flex flex-col gap-4 border bg-card p-5", className)}>
      <h2 className="text-sm font-bold uppercase tracking-wider">{title}</h2>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
        <dl className="flex flex-col">
          {rows.map((row, index) => (
            <div key={index}>
              {index > 0 ? <Separator /> : null}
              <div className="flex items-start justify-between gap-4 py-3">
                <dt className="text-sm text-muted-foreground">{row.label}</dt>
                <dd className={cn("text-right text-sm font-semibold", row.mono && "font-mono")}>{row.value}</dd>
              </div>
            </div>
          ))}
        </dl>
        {children}
      </div>
      {total ? (
        <>
          <Separator />
          <div className="flex items-center justify-between gap-4">
            <span className="text-sm font-bold uppercase tracking-wider">{total.label}</span>
            <span className={cn("text-xl font-extrabold", total.mono !== false && "font-mono")}>{total.value}</span>
          </div>
        </>
      ) : null}
      {footer}
    </aside>
  );
}
