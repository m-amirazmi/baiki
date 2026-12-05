import { enAdmin } from "./en/admin";
import { enBind } from "./en/bind";
import { enConnection, enCommon, enNav, enPin, enPrimitives, enShell, enStatus } from "./en/common";
import { enIntake } from "./en/intake";
import { enLabel } from "./en/label";
import { enReceipt } from "./en/receipt";
import { enTrack } from "./en/track";
import { enPos } from "./en/pos";
import { enRepairs } from "./en/repairs";
import { enSales } from "./en/sales";
import { enCounter } from "./en/counter";

/** Source of truth for translation keys. Values are sentence case; uppercase comes from CSS only. */
export const en = {
  ...enCommon,
  ...enNav,
  ...enShell,
  ...enPin,
  ...enConnection,
  ...enStatus,
  ...enPrimitives,
  ...enLabel,
  ...enReceipt,
  ...enBind,
  ...enIntake,
  ...enRepairs,
  ...enPos,
  ...enSales,
  ...enCounter,
  ...enTrack,
  ...enAdmin,
} as const;

export type TranslationKey = keyof typeof en;
