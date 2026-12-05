// lib
export { cn } from "./lib/utils";
export { fieldVariants } from "./lib/field";

// providers & hooks
export { ThemeProvider, useTheme, type ThemeSetting, type ResolvedTheme, type ThemeProviderProps } from "./providers/theme-provider";
export { I18nProvider, useT, type I18nContextValue, type I18nProviderProps } from "./providers/i18n-provider";
export { useOnlineStatus } from "./hooks/use-online-status";
export { useMediaQuery, useIsPhone } from "./hooks/use-media-query";
export { useBarcodeScanner, type UseBarcodeScannerOptions } from "./hooks/use-barcode-scanner";

// shadcn base
export * from "./components/ui/button";
export * from "./components/ui/input";
export * from "./components/ui/textarea";
export * from "./components/ui/label";
export * from "./components/ui/select";
export * from "./components/ui/checkbox";
export * from "./components/ui/card";
export * from "./components/ui/badge";
export * from "./components/ui/separator";
export * from "./components/ui/dialog";
export * from "./components/ui/sheet";
export * from "./components/ui/drawer";
export * from "./components/ui/dropdown-menu";
export * from "./components/ui/tabs";
export * from "./components/ui/toggle";
export * from "./components/ui/toggle-group";
export * from "./components/ui/tooltip";
export * from "./components/ui/table";
export * from "./components/ui/skeleton";
export * from "./components/ui/scroll-area";
export * from "./components/ui/sonner";
export * from "./components/ui/command";

// layout & selection
export * from "./components/app-shell";
export * from "./components/sidebar-nav";
export * from "./components/page-header";
export * from "./components/summary-panel";
export * from "./components/sticky-footer-nav";
export * from "./components/empty-state";
export * from "./components/selectable-tile";
export * from "./components/stepper-tabs";
export * from "./components/step-progress";
export * from "./components/segmented-toggle";
export * from "./components/locale-toggle";
export * from "./components/status-chip";
export * from "./components/connection-indicator";
export * from "./components/brand-logo";

// domain primitives
export * from "./components/form-field";
export * from "./components/currency-input";
export * from "./components/phone-input";
export * from "./components/barcode-scanner-input";
export * from "./components/status-badge";
export * from "./components/info-label";
export * from "./components/pin-pad";
export * from "./components/signature-pad";
export * from "./components/photo-uploader";
export * from "./components/thermal-receipt-80mm";
export * from "./components/manager-pin-modal";
