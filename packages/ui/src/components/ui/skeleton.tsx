import * as React from "react";
import { cn } from "../../lib/utils";

/** Defaults to the control height so layout never jumps. */
export function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="skeleton" className={cn("h-(--control-h) animate-pulse bg-muted", className)} {...props} />;
}
