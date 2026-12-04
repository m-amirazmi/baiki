/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL: string;
  readonly VITE_TRACKER_URL: string;
  /** Optional `${S3_ENDPOINT}/${S3_BUCKET}`, used to resolve taxonomy image keys. */
  readonly VITE_STORAGE_PUBLIC_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
