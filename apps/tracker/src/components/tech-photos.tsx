import type { AttachmentStage, TechTicket } from "@baiki/shared";
import { PhotoUploader, useT } from "@baiki/ui";
import { errorText } from "../lib/error-text";
import type { useTechActions } from "../lib/use-tech-actions";
import { RepairPhotoGallery } from "./repair-photo-gallery";

type Actions = ReturnType<typeof useTechActions>;
type TechStage = Extract<AttachmentStage, "DIAGNOSTIC" | "AFTER_REPAIR">;

/** Camera capture for DIAGNOSTIC and AFTER_REPAIR photos, then the existing gallery. */
export function TechPhotos({ ticket, actions }: { ticket: TechTicket; actions: Actions }) {
  const { t } = useT();
  const upload = async (file: File, stage: AttachmentStage | undefined): Promise<string> => {
    if (stage !== "DIAGNOSTIC" && stage !== "AFTER_REPAIR") throw new Error(t("apiError.UNKNOWN"));
    try {
      const next = await actions.photo.mutateAsync({ stage, file });
      return next.attachments.at(-1)?.objectKey ?? "";
    } catch (error) {
      throw new Error(errorText(error, t), { cause: error });
    }
  };
  const stages: { stage: TechStage; label: string }[] = [
    { stage: "DIAGNOSTIC", label: t("tech.addDiagnostic") },
    { stage: "AFTER_REPAIR", label: t("tech.addAfterRepair") },
  ];
  return (
    <div className="flex flex-col gap-4">
      <section data-testid="tech-photos" className="flex flex-col gap-4 border bg-card p-5">
        <h2 className="text-sm font-bold uppercase tracking-wide text-muted-foreground">{t("tech.photos")}</h2>
        {stages.map(({ stage, label }) => (
          <PhotoUploader key={stage} stage={stage} label={label} onUpload={upload} offlineMessage={t("tech.offline")} />
        ))}
      </section>
      {ticket.attachments.length > 0 ? <RepairPhotoGallery attachments={ticket.attachments} /> : null}
    </div>
  );
}
