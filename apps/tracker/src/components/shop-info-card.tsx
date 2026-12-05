import { PhoneIcon } from "lucide-react";
import type { PublicRepair } from "@baiki/shared";
import { Button, useT } from "@baiki/ui";

type Props = Pick<PublicRepair, "shopInfo" | "outletName" | "outletPhone">;

/** Shop and branch contact. The phone number is a `tel:` call button (48px target). */
export function ShopInfoCard({ shopInfo, outletName, outletPhone }: Props) {
  const { t } = useT();
  const phone = outletPhone ?? shopInfo.phone;
  return (
    <section data-testid="tracking-shop" className="flex flex-col gap-2 border bg-card p-5">
      <h2 className="text-sm font-bold uppercase tracking-wide text-muted-foreground">{t("track.shop")}</h2>
      <p className="font-bold">{shopInfo.shopName}</p>
      <p className="text-sm text-muted-foreground">{outletName}</p>
      {shopInfo.email ? <p className="text-sm">{shopInfo.email}</p> : null}
      {phone ? (
        <Button asChild variant="outline" className="self-start">
          <a href={`tel:${phone}`}>
            <PhoneIcon />
            {t("track.call")} · {phone}
          </a>
        </Button>
      ) : null}
    </section>
  );
}
