import {
  Badge,
  Button,
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  useOnlineStatus,
  useT,
  useTheme,
} from "@baiki/ui";
import { ChevronDownIcon, LanguagesIcon, LinkIcon, MoonIcon, SunIcon, UsersIcon } from "lucide-react";
import { useLock, useUnbindTerminal } from "../lib/auth";
import { useSession, useTerminalName } from "../lib/session-context";
import { usePendingCount } from "../lib/use-outbox";
import { ConnectionDot } from "./top-bar/connection-dot";
import { TOPBAR_SLOT, topbarControl } from "./top-bar/topbar-control";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join("");

/** Connection dot, active staff name + role. The outlet is already on the left of the bar. Locking lives in its own button. */
export function StaffMenu() {
  const { t, locale, setLocale } = useT();
  const { resolvedTheme, setTheme } = useTheme();
  const { staff, terminal } = useSession();
  const terminalName = useTerminalName(terminal.terminalId);
  const pending = usePendingCount();
  const online = useOnlineStatus();
  const lock = useLock();
  const unbind = useUnbindTerminal();
  const nextTheme = resolvedTheme === "dark" ? "light" : "dark";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" data-slot={TOPBAR_SLOT} aria-label={t("shell.staffMenu")} className={cn(topbarControl, "gap-1.5")}>
          <ConnectionDot pendingCount={pending} />
          <span className="font-mono xl:hidden">{initials(staff.name)}</span>
          <span className="max-w-32 truncate max-xl:hidden">{staff.name}</span>
          <Badge variant="outline" className="max-xl:hidden">
            {t(`role.${staff.role}`)}
          </Badge>
          <ChevronDownIcon className="max-md:hidden" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel className="flex flex-col gap-1 normal-case">
          <span className="text-base font-bold">{staff.name}</span>
          <span className="font-mono text-xs text-muted-foreground">
            {t(`role.${staff.role}`)} • {terminalName}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => setLocale(locale === "EN" ? "MS" : "EN")}>
          <LanguagesIcon />
          {t("common.switchLanguage")}
          <span className="ml-auto font-mono text-xs text-muted-foreground">{locale === "EN" ? "MS" : "EN"}</span>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setTheme(nextTheme)}>
          {nextTheme === "dark" ? <MoonIcon /> : <SunIcon />}
          {nextTheme === "dark" ? t("common.switchToDark") : t("common.switchToLight")}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={lock.isPending} onSelect={() => lock.mutate({ terminal, staff, handover: true })}>
          <UsersIcon />
          {t("shell.switchStaff")}
        </DropdownMenuItem>
        {staff.role === "OWNER" ? (
          <DropdownMenuItem disabled={!online || unbind.isPending} onSelect={() => unbind.mutate(staff.id)}>
            <LinkIcon />
            {t("shell.rebind")}
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
