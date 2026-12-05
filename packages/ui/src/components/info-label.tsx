import type { ComponentProps, ReactNode } from "react";
import { formatInfo, type InfoLabel } from "@baiki/shared";
import { cn } from "../lib/utils";
import { useT } from "../providers/i18n-provider";
import { Badge } from "./ui/badge";

interface InfoProps {
  /** One of the approved labels (`INFO_LABELS`); never a sentence. */
  label: InfoLabel;
  value: string | number;
}

type InfoBadgeProps = InfoProps &
  Omit<ComponentProps<typeof Badge>, "children"> & {
    icon?: ReactNode;
  };

/** "Warranty: 25 Dec 2026" as a badge. Wraps inside narrow tiles instead of overflowing. */
export function InfoBadge({ label, value, icon, variant = "outline", className, ...props }: InfoBadgeProps) {
  const { t } = useT();
  return (
    <Badge variant={variant} className={cn("max-w-full whitespace-normal text-left", className)} {...props}>
      {icon}
      {formatInfo(t, label, value)}
    </Badge>
  );
}

type InfoMetaProps = InfoProps & Omit<ComponentProps<"span">, "children">;

/** "Fixed: 26" as plain text, for a tile's meta or subtitle line (inherits that line's mono, muted style). */
export function InfoMeta({ label, value, className, ...props }: InfoMetaProps) {
  const { t } = useT();
  return (
    <span className={cn("min-w-0 truncate", className)} {...props}>
      {formatInfo(t, label, value)}
    </span>
  );
}
