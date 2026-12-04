import { enBind } from "./en/bind";
import { enConnection, enCommon, enNav, enPin, enPrimitives, enShell, enStatus } from "./en/common";
import { enIntake } from "./en/intake";
import { enReceipt } from "./en/receipt";
import { enTrack } from "./en/track";
import { enPos, enRepairs } from "./en/repairs";

/** Source of truth for translation keys. Values are sentence case; uppercase comes from CSS only. */
export const en = {
  ...enCommon,
  ...enNav,
  ...enShell,
  ...enPin,
  ...enConnection,
  ...enStatus,
  ...enPrimitives,
  ...enReceipt,
  ...enBind,
  ...enIntake,
  ...enRepairs,
  ...enPos,
  ...enTrack,
} as const;

export type TranslationKey = keyof typeof en;
