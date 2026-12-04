import { Button, SegmentedToggle, useTheme } from "@baiki/ui";
import { MoonIcon, SunIcon } from "lucide-react";

const OPTIONS = [
  { value: "dark", label: "Dark" },
  { value: "light", label: "Light" },
] as const;

/** DARK | LIGHT segments in the full sidebar, a single icon button in the icon rail. */
export function ThemeToggle({ rail }: { rail: boolean }) {
  const { resolvedTheme, setTheme } = useTheme();
  if (rail) {
    const next = resolvedTheme === "dark" ? "light" : "dark";
    return (
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={`Switch to ${next} theme`}
        onClick={() => setTheme(next)}
        className="mx-auto text-sidebar-foreground hover:bg-sidebar-accent"
      >
        {resolvedTheme === "dark" ? <SunIcon /> : <MoonIcon />}
      </Button>
    );
  }
  return (
    <SegmentedToggle
      aria-label="Theme"
      options={OPTIONS}
      value={resolvedTheme}
      onValueChange={setTheme}
      className="w-full [&>button]:flex-1"
    />
  );
}
