import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type ThemeSetting = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

interface ThemeContextValue {
  theme: ThemeSetting;
  resolvedTheme: ResolvedTheme;
  setTheme: (theme: ThemeSetting) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function systemTheme(): ResolvedTheme {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function readStored(key: string, fallback: ThemeSetting): ThemeSetting {
  const stored = window.localStorage.getItem(key);
  return stored === "light" || stored === "dark" || stored === "system" ? stored : fallback;
}

export interface ThemeProviderProps {
  children: ReactNode;
  /** Counter passes "dark"; admin/tracker pass "system". */
  defaultTheme?: ThemeSetting;
  storageKey?: string;
}

/** Toggles the `.dark` class on `<html>` and persists the choice in localStorage. */
export function ThemeProvider({
  children,
  defaultTheme = "system",
  storageKey = "baiki-theme",
}: ThemeProviderProps) {
  const [theme, setThemeState] = useState<ThemeSetting>(() => readStored(storageKey, defaultTheme));
  const [systemPref, setSystemPref] = useState<ResolvedTheme>(systemTheme);
  const resolvedTheme: ResolvedTheme = theme === "system" ? systemPref : theme;

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => setSystemPref(media.matches ? "dark" : "light");
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", resolvedTheme === "dark");
  }, [resolvedTheme]);

  const setTheme = useCallback(
    (next: ThemeSetting) => {
      window.localStorage.setItem(storageKey, next);
      setThemeState(next);
    },
    [storageKey],
  );

  const value = useMemo(() => ({ theme, resolvedTheme, setTheme }), [theme, resolvedTheme, setTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used inside <ThemeProvider>");
  return ctx;
}
