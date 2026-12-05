import { useState, type FormEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Button, FormField, Input, useOnlineStatus, useT } from "@baiki/ui";
import { useSignIn } from "../lib/auth";
import { errorText } from "../lib/error-text";
import { OfflineNotice } from "./offline-notice";

/** Better Auth email/password sign-in for owners and outlet managers. Server-only, so disabled offline. */
export function LoginForm({ forbidden }: { forbidden: boolean }) {
  const { t } = useT();
  const online = useOnlineStatus();
  const navigate = useNavigate();
  const signIn = useSignIn();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const ready = online && email !== "" && password !== "";

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!ready) return;
    signIn.mutate({ email, password }, { onSuccess: () => void navigate({ to: "/" }) });
  };

  return (
    <form data-testid="login-form" onSubmit={submit} className="afix-accent-bar flex flex-col gap-6 border bg-card p-6">
      <header className="flex flex-col gap-1">
        <h2 className="text-sm font-bold uppercase tracking-wider">{t("login.signIn")}</h2>
        <p className="text-sm text-muted-foreground">{t("login.hint")}</p>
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
      {!online ? <OfflineNotice>{t("login.offline")}</OfflineNotice> : null}
      {forbidden ? (
        <p role="alert" className="text-sm text-destructive">
          {t("login.forbidden")}
        </p>
      ) : null}
      {signIn.error ? (
        <p role="alert" className="text-sm text-destructive">
          {errorText(signIn.error, t)}
        </p>
      ) : null}
      <Button type="submit" size="xl" disabled={!ready || signIn.isPending}>
        {t("login.submit")}
      </Button>
    </form>
  );
}
