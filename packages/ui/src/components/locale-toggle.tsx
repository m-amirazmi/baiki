import { LOCALES, type Locale } from "@baiki/shared";
import { useT } from "../providers/i18n-provider";
import { Button } from "./ui/button";
import { SegmentedToggle } from "./segmented-toggle";

const OPTIONS = LOCALES.map((value) => ({ value, label: value }));

/** EN | MS segments in the full sidebar; a single button showing the other locale in the icon rail. */
export function LocaleToggle({ rail = false }: { rail?: boolean }) {
  const { t, locale, setLocale } = useT();
  if (rail) {
    const next: Locale = locale === "EN" ? "MS" : "EN";
    return (
      <Button
        type="button"
        variant="ghost"
        aria-label={t("common.switchLanguage")}
        onClick={() => setLocale(next)}
        className="mx-auto min-w-(--control-h) font-mono text-sidebar-foreground uppercase hover:bg-sidebar-accent"
      >
        {next}
      </Button>
    );
  }
  return (
    <SegmentedToggle
      aria-label={t("common.language")}
      options={OPTIONS}
      value={locale}
      onValueChange={setLocale}
      className="w-full [&>button]:flex-1"
    />
  );
}
