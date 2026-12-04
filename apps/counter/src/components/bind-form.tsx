import { useState, type FormEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  Button,
  Checkbox,
  FormField,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  useOnlineStatus,
  useT,
} from "@baiki/ui";
import type { OutletDto } from "@baiki/shared";
import { useBindTerminal } from "../lib/auth";
import { OfflineNotice } from "./offline-notice";

interface BindFormProps {
  outlets: OutletDto[];
  outletId: string;
  onOutletChange: (outletId: string) => void;
}

/** Owner sign-in. Binding a device is server-only, so it is disabled offline. */
export function BindForm({ outlets, outletId, onOutletChange }: BindFormProps) {
  const { t } = useT();
  const online = useOnlineStatus();
  const navigate = useNavigate();
  const bind = useBindTerminal();
  const [bindDevice, setBindDevice] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [terminalName, setTerminalName] = useState("");

  const ready = online && bindDevice && email !== "" && password !== "" && outletId !== "";

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!ready) return;
    bind.mutate(
      { email, password, outletId, terminalName },
      { onSuccess: () => void navigate({ to: "/" }) },
    );
  };

  return (
    <form data-testid="bind-form" onSubmit={submit} className="afix-accent-bar flex flex-col gap-6 border bg-card p-6">
      <header className="flex flex-col gap-1">
        <h2 className="text-sm font-bold uppercase tracking-wider">{t("bind.ownerSignIn")}</h2>
        <p className="text-sm text-muted-foreground">{t("bind.ownerSignInHint")}</p>
      </header>
      <FormField label={t("bind.email")}>
        {(control) => (
          <Input
            {...control}
            type="email"
            inputMode="email"
            autoComplete="username"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        )}
      </FormField>
      <FormField label={t("bind.password")}>
        {(control) => (
          <Input
            {...control}
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        )}
      </FormField>
      <div className="flex min-h-(--control-h) items-center gap-3">
        <Checkbox id="bind-device" checked={bindDevice} onCheckedChange={(value) => setBindDevice(value === true)} />
        <Label htmlFor="bind-device">{t("bind.bindDevice")}</Label>
      </div>
      {bindDevice ? (
        <div className="grid gap-4 md:grid-cols-2">
          <FormField label={t("bind.terminalName")}>
            {(control) => (
              <Input
                {...control}
                placeholder="COUNTER-1"
                value={terminalName}
                onChange={(event) => setTerminalName(event.target.value)}
              />
            )}
          </FormField>
          <FormField label={t("bind.branch")}>
            {(control) => (
              <Select value={outletId} onValueChange={onOutletChange}>
                <SelectTrigger id={control.id} aria-invalid={control["aria-invalid"]}>
                  <SelectValue placeholder={t("bind.selectBranch")} />
                </SelectTrigger>
                <SelectContent>
                  {outlets.map((outlet) => (
                    <SelectItem key={outlet.id} value={outlet.id}>
                      {outlet.code} • {outlet.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </FormField>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{t("bind.tickToBind")}</p>
      )}
      {!online ? <OfflineNotice>{t("bind.offline")}</OfflineNotice> : null}
      {bind.error ? (
        <p role="alert" className="text-sm text-destructive">
          {bind.error.message}
        </p>
      ) : null}
      <Button type="submit" size="xl" disabled={!ready || bind.isPending}>
        {t("bind.submit")}
      </Button>
    </form>
  );
}
