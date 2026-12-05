import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, FormField, Input, Skeleton, Textarea, useT } from "@baiki/ui";
import type { ShopSettings } from "@baiki/shared";
import { api } from "../../lib/api";
import { unwrap } from "../../lib/api-error";
import { useAdmin } from "../../lib/admin-context";
import { errorText } from "../../lib/error-text";
import { QuantityField } from "../quantity-field";
import { shopSettingsQuery } from "../../lib/queries";

interface Draft {
  shopName: string;
  ssmNumber: string;
  phone: string;
  email: string;
  receiptHeader: string;
  receiptFooter: string;
  tncContent: string;
  repairWarrantyDays: string;
}

type SettingsPatch = Omit<Draft, "repairWarrantyDays"> & { repairWarrantyDays: number };

const MAX_WARRANTY_DAYS = 365;

const toDraft = (s: ShopSettings): Draft => ({
  shopName: s.shopName,
  ssmNumber: s.ssmNumber ?? "",
  phone: s.phone ?? "",
  email: s.email ?? "",
  receiptHeader: s.receiptHeader ?? "",
  receiptFooter: s.receiptFooter ?? "",
  tncContent: s.tncContent,
  repairWarrantyDays: String(s.repairWarrantyDays),
});

const warrantyDaysOf = (draft: Draft): number | null => {
  const days = Number.parseInt(draft.repairWarrantyDays, 10);
  return Number.isInteger(days) && days <= MAX_WARRANTY_DAYS ? days : null;
};

/** Receipt text and master T&C. Only the owner can save; managers see it read-only. */
export function ShopSettingsForm() {
  const { data } = useQuery(shopSettingsQuery());
  if (!data) return <Skeleton className="h-96 w-full" />;
  return <SettingsEditor settings={data} />;
}

function SettingsEditor({ settings }: { settings: ShopSettings }) {
  const { t } = useT();
  const queryClient = useQueryClient();
  const readOnly = useAdmin().role !== "OWNER";
  const [draft, setDraft] = useState<Draft>(toDraft(settings));

  const save = useMutation({
    networkMode: "online",
    mutationFn: (value: SettingsPatch) => unwrap(api.shop.settings.patch(value)),
    onSuccess: (saved) => queryClient.setQueryData(shopSettingsQuery().queryKey, saved),
  });

  const set = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch });
  const warrantyDays = warrantyDaysOf(draft);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (readOnly || warrantyDays === null || draft.shopName.trim() === "" || draft.tncContent.trim() === "") return;
    save.mutate({ ...draft, repairWarrantyDays: warrantyDays });
  };
  const text = (key: Exclude<keyof Draft, "repairWarrantyDays">, label: string) => (
    <FormField label={label}>
      {(control) => <Input {...control} disabled={readOnly} value={draft[key]} onChange={(e) => set({ [key]: e.target.value })} />}
    </FormField>
  );
  const area = (key: Exclude<keyof Draft, "repairWarrantyDays">, label: string, rows: number, helper?: string) => (
    <FormField label={label} helper={helper}>
      {(control) => <Textarea {...control} rows={rows} disabled={readOnly} value={draft[key]} onChange={(e) => set({ [key]: e.target.value })} />}
    </FormField>
  );

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 border bg-card p-5">
      <h2 className="text-sm font-bold uppercase tracking-wider">{t("settings.shop")}</h2>
      {readOnly ? <p className="text-sm text-muted-foreground">{t("settings.ownerOnly")}</p> : null}
      <div className="grid gap-4 md:grid-cols-2">
        {text("shopName", t("settings.shopName"))}
        {text("ssmNumber", t("settings.ssm"))}
        {text("phone", t("common.phone"))}
        {text("email", t("bind.email"))}
      </div>
      {area("receiptHeader", t("settings.receiptHeader"), 2)}
      {area("receiptFooter", t("settings.receiptFooter"), 2)}
      {area("tncContent", t("settings.tnc"), 8, t("settings.tncHint"))}
      <div className="grid gap-4 md:grid-cols-2">
        <QuantityField
          label={t("settings.repairWarrantyDays")}
          helper={t("settings.repairWarrantyDaysHint")}
          error={warrantyDays === null ? t("settings.repairWarrantyDaysInvalid") : undefined}
          readOnly={readOnly}
          value={draft.repairWarrantyDays}
          onChange={(repairWarrantyDays) => set({ repairWarrantyDays })}
        />
      </div>
      {save.error ? (
        <p role="alert" className="text-sm text-destructive">
          {errorText(save.error, t)}
        </p>
      ) : null}
      {save.isSuccess ? <p role="status" className="text-sm text-muted-foreground">{t("settings.saved")}</p> : null}
      {readOnly ? null : (
        <Button type="submit" className="self-end" disabled={save.isPending || warrantyDays === null}>
          {t("form.save")}
        </Button>
      )}
    </form>
  );
}
