import { Button, SegmentedToggle, useT, useTheme } from "@baiki/ui";
import { MoonIcon, SunIcon } from "lucide-react";

/** DARK | LIGHT segments in the full sidebar, a single icon button in the icon rail. */
export function ThemeToggle({ rail }: { rail: boolean }) {
  const { t } = useT();
  const { resolvedTheme, setTheme } = useTheme();
  const options = [
    { value: "dark", label: t("common.themeDark") },
    { value: "light", label: t("common.themeLight") },
  ] as const;
  if (rail) {
    const next = resolvedTheme === "dark" ? "light" : "dark";
    return (
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={next === "dark" ? t("common.switchToDark") : t("common.switchToLight")}
        onClick={() => setTheme(next)}
        className="mx-auto text-sidebar-foreground hover:bg-sidebar-accent"
      >
        {resolvedTheme === "dark" ? <SunIcon /> : <MoonIcon />}
      </Button>
    );
  }
  return (
    <SegmentedToggle
      aria-label={t("common.theme")}
      options={options}
      value={resolvedTheme}
      onValueChange={setTheme}
      className="w-full [&>button]:flex-1"
    />
  );
}
