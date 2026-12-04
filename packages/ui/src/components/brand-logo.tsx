import { useTheme } from "../providers/theme-provider";
import { cn } from "../lib/utils";
import logoBlack from "../assets/brand/afixgadget-logo-black.png";
import logoWhite from "../assets/brand/afixgadget-logo-white.png";

export interface BrandLogoProps {
  /** `auto` follows the resolved theme (white on dark, black on light). Receipts force `black`. */
  variant?: "auto" | "black" | "white";
  alt?: string;
  className?: string;
}

/** AfixGadget logo. Picks the artwork variant instead of using `dark:` colour overrides. */
export function BrandLogo({ variant = "auto", alt = "AfixGadget", className }: BrandLogoProps) {
  return variant === "auto" ? (
    <AutoLogo alt={alt} className={className} />
  ) : (
    <img src={variant === "black" ? logoBlack : logoWhite} alt={alt} className={cn("h-8 w-auto select-none", className)} />
  );
}

function AutoLogo({ alt, className }: { alt: string; className?: string }) {
  const { resolvedTheme } = useTheme();
  return (
    <img
      src={resolvedTheme === "dark" ? logoWhite : logoBlack}
      alt={alt}
      className={cn("h-8 w-auto select-none", className)}
    />
  );
}
