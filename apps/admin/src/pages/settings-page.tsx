import { PageHeader, useT } from "@baiki/ui";
import { OutletsPanel } from "../components/settings/outlets-panel";
import { ShopSettingsForm } from "../components/settings/shop-settings-form";

export function SettingsPage() {
  const { t } = useT();
  return (
    <>
      <PageHeader eyebrow={t("settings.eyebrow")} title={t("settings.title")} description={t("settings.description")} />
      <OutletsPanel />
      <ShopSettingsForm />
    </>
  );
}
