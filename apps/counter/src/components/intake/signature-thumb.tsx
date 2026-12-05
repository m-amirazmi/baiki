import { cn } from "@baiki/ui";

/**
 * Customer signature preview on the theme's field surface. The stored PNG is black ink (on transparent,
 * or on white for older tickets); dark mode inverts the image so the ink reads as light.
 */
export function SignatureThumb({ src, alt, className }: { src: string; alt: string; className?: string }) {
  return (
    <span className={cn("block border bg-field", className)}>
      <img src={src} alt={alt} className="size-full object-contain dark:invert" />
    </span>
  );
}
