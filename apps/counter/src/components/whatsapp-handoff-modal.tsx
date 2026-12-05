import { QRCodeSVG } from "qrcode.react";
import { Button, EmptyState, useT } from "@baiki/ui";
import { MessageCircleIcon } from "lucide-react";
import { trackerUrl } from "../lib/format";
import { buildWhatsappLink, type HandoffTarget } from "../lib/whatsapp";
import { ResponsiveModal } from "./responsive-modal";

interface WhatsappHandoffModalProps {
  target: HandoffTarget | null;
  onOpenChange: (open: boolean) => void;
}

/** Manual handoff: `wa.me` deep link plus a QR of the PIN-gated /t/$techToken workbench. */
export function WhatsappHandoffModal({ target, onOpenChange }: WhatsappHandoffModalProps) {
  const { t } = useT();
  const link = target ? buildWhatsappLink(target, t) : null;
  return (
    <ResponsiveModal
      open={target !== null}
      onOpenChange={onOpenChange}
      title={t("handoff.title")}
      description={t("handoff.description")}
    >
      {target ? (
        <div className="flex flex-col items-center gap-4">
          <div className="border bg-white p-3">
            <QRCodeSVG value={trackerUrl("t", target.techToken)} size={200} marginSize={1} />
          </div>
          <div className="flex w-full flex-col items-center gap-1">
            <p className="font-mono text-sm">{target.ticketNumber}</p>
            <p className="w-full break-all text-center font-mono text-xs text-muted-foreground select-all">
              {trackerUrl("t", target.techToken)}
            </p>
          </div>
          {link ? (
            <Button asChild size="xl" className="w-full">
              <a href={link} target="_blank" rel="noreferrer">
                <MessageCircleIcon />
                {t("handoff.openWhatsapp")}
              </a>
            </Button>
          ) : (
            <EmptyState>{t("handoff.noPhone")}</EmptyState>
          )}
        </div>
      ) : null}
    </ResponsiveModal>
  );
}
