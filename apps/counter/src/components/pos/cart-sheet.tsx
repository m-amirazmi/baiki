import type { ReactNode } from "react";
import { Button, Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, useIsPhone, useT } from "@baiki/ui";
import { ShoppingCartIcon } from "lucide-react";
import { formatSen } from "@baiki/shared";

interface CartSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  quantity: number;
  totalSen: number;
  outletName: string;
  children: ReactNode;
}

/** Below xl the cart lives in a bottom summary bar that opens a sheet (design-system §3). */
export function CartSheet({ open, onOpenChange, quantity, totalSen, outletName, children }: CartSheetProps) {
  const { t } = useT();
  const isPhone = useIsPhone();
  return (
    <>
      <div className="fixed inset-x-0 bottom-(--bottom-nav-h) z-20 border-t bg-card p-3">
        <Button type="button" size="xl" className="w-full justify-between" data-testid="open-cart" onClick={() => onOpenChange(true)}>
          <span className="flex items-center gap-2">
            <ShoppingCartIcon />
            {t("pos.cartSheet", { count: quantity })}
          </span>
          <span className="font-mono">{formatSen(totalSen)}</span>
        </Button>
      </div>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side={isPhone ? "full" : "right"} className="w-full overflow-y-auto sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>{t("pos.cart.title")}</SheetTitle>
            <SheetDescription>{outletName}</SheetDescription>
          </SheetHeader>
          {children}
        </SheetContent>
      </Sheet>
    </>
  );
}
