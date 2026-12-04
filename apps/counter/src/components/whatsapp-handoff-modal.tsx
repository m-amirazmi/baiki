import { QRCodeSVG } from "qrcode.react";
import { Button, EmptyState } from "@baiki/ui";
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
  const link = target ? buildWhatsappLink(target) : null;
  return (
    <ResponsiveModal
      open={target !== null}
      onOpenChange={onOpenChange}
      title="Technician handoff"
      description="Send the workbench link on WhatsApp or let the technician scan the QR. The workbench asks for their PIN."
    >
      {target ? (
        <div className="flex flex-col items-center gap-4">
          <div className="border bg-white p-3">
            <QRCodeSVG value={trackerUrl("t", target.techToken)} size={200} marginSize={1} />
          </div>
          <p className="font-mono text-sm">{target.ticketNumber}</p>
          {link ? (
            <Button asChild size="xl" className="w-full">
              <a href={link} target="_blank" rel="noreferrer">
                <MessageCircleIcon />
                Open WhatsApp
              </a>
            </Button>
          ) : (
            <EmptyState>No WhatsApp number on file for the technician. Use the QR code instead.</EmptyState>
          )}
        </div>
      ) : null}
    </ResponsiveModal>
  );
}
