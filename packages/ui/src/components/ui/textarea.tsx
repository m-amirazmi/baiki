import * as React from "react";
import { fieldVariants } from "../../lib/field";
import { cn } from "../../lib/utils";

export function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(fieldVariants(), "min-h-(--control-h) h-auto py-3", className)}
      {...props}
    />
  );
}
