import { Link } from "@tanstack/react-router";
import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  useT,
} from "@baiki/ui";
import { ChevronDownIcon, UserRoundIcon } from "lucide-react";
import { useSession, useTerminalName } from "../lib/session-context";

/** Active staff, role badge and terminal details. Locking lives in its own destructive button. */
export function StaffMenu() {
  const { t } = useT();
  const { staff, terminal } = useSession();
  const terminalName = useTerminalName(terminal.terminalId);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" aria-label={t("shell.staffMenu")}>
          <UserRoundIcon />
          <span className="max-w-32 truncate max-md:hidden">{staff.name}</span>
          <Badge variant="outline" className="max-lg:hidden">
            {t(`role.${staff.role}`)}
          </Badge>
          <ChevronDownIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel className="flex flex-col gap-1 normal-case">
          <span className="text-base font-bold">{staff.name}</span>
          <span className="font-mono text-xs text-muted-foreground">
            {t(`role.${staff.role}`)} • {terminalName} • {terminal.outlet.code}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/bind">{t("shell.rebind")}</Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
