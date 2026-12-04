import { cva } from "class-variance-authority";

/** The one field surface shared by every text-entry and choice control. */
export const fieldVariants = cva(
  "h-(--control-h) w-full border border-input bg-field text-field-foreground px-4 text-base " +
    "placeholder:text-muted-foreground outline-none transition-colors " +
    "focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 " +
    "disabled:cursor-not-allowed disabled:opacity-50 " +
    "aria-invalid:border-destructive aria-invalid:ring-destructive/30",
);
