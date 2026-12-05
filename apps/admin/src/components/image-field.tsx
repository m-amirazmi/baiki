import { PhotoUploader, useT } from "@baiki/ui";
import type { StorageFolder } from "@baiki/shared";
import { assetUrl } from "../lib/format";
import { uploadImage } from "../lib/upload";

interface ImageFieldProps {
  folder: StorageFolder;
  imageKey: string | null;
  onChange: (imageKey: string | null) => void;
}

/** Current stored image plus a gallery upload through the presigned RustFS flow. */
export function ImageField({ folder, imageKey, onChange }: ImageFieldProps) {
  const { t } = useT();
  const current = assetUrl(imageKey);
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-semibold uppercase tracking-wide">{t("form.image")}</span>
      {current ? <img src={current} alt="" className="size-24 border bg-field object-contain" /> : null}
      <PhotoUploader
        capture={false}
        label={t("form.chooseImage")}
        onUpload={(file) => uploadImage(folder, file)}
        onUploaded={(key) => onChange(key)}
      />
    </div>
  );
}
