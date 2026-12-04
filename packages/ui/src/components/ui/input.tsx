import * as React from "react";
import { fieldVariants } from "../../lib/field";
import { cn } from "../../lib/utils";

export function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        fieldVariants(),
        "file:border-0 file:bg-transparent file:text-base file:font-medium",
        className,
      )}
      {...props}
    />
  );
}
