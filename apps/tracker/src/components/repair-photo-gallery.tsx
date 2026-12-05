import { useState } from "react";
import { ATTACHMENT_STAGES, type PublicRepair } from "@baiki/shared";
import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, useT } from "@baiki/ui";

type Photo = PublicRepair["attachments"][number];

/** Attachments grouped by stage (intake, diagnostic, after repair). Tap a thumbnail to enlarge it. */
export function RepairPhotoGallery({ attachments }: { attachments: Photo[] }) {
  const { t } = useT();
  const [open, setOpen] = useState<Photo | null>(null);
  return (
    <section data-testid="tracking-photos" className="flex flex-col gap-4 border bg-card p-5">
      <h2 className="text-sm font-bold uppercase tracking-wide text-muted-foreground">{t("track.photos")}</h2>
      {attachments.length === 0 ? <p className="text-sm text-muted-foreground">{t("track.noPhotos")}</p> : null}
      {ATTACHMENT_STAGES.map((stage) => {
        const photos = attachments.filter((a) => a.stage === stage && a.url);
        if (photos.length === 0) return null;
        return (
          <div key={stage} className="flex flex-col gap-2">
            <h3 className="font-bold">{t(`stage.${stage}`)}</h3>
            <ul className="grid grid-cols-3 gap-2">
              {photos.map((photo) => (
                <li key={photo.objectKey}>
                  <PhotoThumb photo={photo} label={t("track.enlarge")} onOpen={setOpen} />
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      <Dialog open={open !== null} onOpenChange={(next) => !next && setOpen(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{open ? t(`stage.${open.stage}`) : ""}</DialogTitle>
            <DialogDescription>{open?.caption ?? t("track.photos")}</DialogDescription>
          </DialogHeader>
          {open ? <img src={open.url} alt={open.caption ?? open.stage} className="max-h-[70dvh] w-full object-contain" /> : null}
        </DialogContent>
      </Dialog>
    </section>
  );
}

function PhotoThumb({ photo, label, onOpen }: { photo: Photo; label: string; onOpen: (p: Photo) => void }) {
  return (
    <Button
      data-slot="photo-thumb"
      type="button"
      variant="ghost"
      aria-label={label}
      onClick={() => onOpen(photo)}
      className="aspect-square h-auto w-full border bg-muted p-0"
    >
      <img src={photo.url} alt={photo.caption ?? photo.stage} loading="lazy" className="size-full object-cover" />
    </Button>
  );
}
