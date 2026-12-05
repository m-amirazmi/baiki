import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { CameraIcon, Loader2Icon } from "lucide-react";
import type { AttachmentStage } from "@baiki/shared";
import { useOnlineStatus } from "../hooks/use-online-status";
import { cn } from "../lib/utils";
import { useT } from "../providers/i18n-provider";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

export interface PhotoUploaderProps {
  /** Repair stage tag. Omit for non-repair uploads (catalog and taxonomy images): no tag is shown. */
  stage?: AttachmentStage;
  /**
   * Performs the presigned upload (request presign URL, PUT the file) and
   * resolves with the stored `objectKey`. Rejections are shown inline.
   */
  onUpload: (file: File, stage: AttachmentStage | undefined) => Promise<string>;
  onUploaded?: (objectKey: string, stage: AttachmentStage | undefined) => void;
  /** Open the camera directly (phones). Set false to pick from the gallery or disk. Default true. */
  capture?: boolean;
  label?: string;
  offlineMessage?: string;
  className?: string;
}

type UploadState = { kind: "IDLE" } | { kind: "UPLOADING" } | { kind: "DONE" } | { kind: "ERROR"; message: string };

/** Camera-capture photo picker with preview and stage tag. Uploads are server-only, so it disables offline. */
export function PhotoUploader({
  stage,
  onUpload,
  onUploaded,
  capture = true,
  label,
  offlineMessage,
  className,
}: PhotoUploaderProps) {
  const { t } = useT();
  const online = useOnlineStatus();
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [state, setState] = useState<UploadState>({ kind: "IDLE" });

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setPreview(URL.createObjectURL(file));
    setState({ kind: "UPLOADING" });
    try {
      const objectKey = await onUpload(file, stage);
      setState({ kind: "DONE" });
      onUploaded?.(objectKey, stage);
    } catch (error) {
      setState({ kind: "ERROR", message: error instanceof Error ? error.message : t("photo.failed") });
    }
  };

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <Input ref={inputRef} type="file" accept="image/*" capture={capture ? "environment" : undefined} className="sr-only" tabIndex={-1} onChange={handleFile} />
      <div className="flex items-center gap-3">
        <Button type="button" variant="outline" disabled={!online || state.kind === "UPLOADING"} onClick={() => inputRef.current?.click()}>
          {state.kind === "UPLOADING" ? <Loader2Icon className="animate-spin" /> : <CameraIcon />}
          {label ?? t("photo.take")}
        </Button>
        {stage ? <Badge variant="outline">{t(`stage.${stage}`)}</Badge> : null}
      </div>
      {preview ? <img src={preview} alt={stage ?? ""} className="max-h-48 w-fit border object-contain" /> : null}
      {!online ? <p className="text-sm text-muted-foreground">{offlineMessage ?? t("photo.offline")}</p> : null}
      {state.kind === "ERROR" ? (
        <p role="alert" className="text-sm text-destructive">
          {state.message}
        </p>
      ) : null}
    </div>
  );
}
