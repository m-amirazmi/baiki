import type { en } from "./en";
import { msAdmin } from "./ms/admin";
import { msBind } from "./ms/bind";
import {
  msCommon,
  msConnection,
  msNav,
  msPin,
  msPrimitives,
  msShell,
  msStatus,
} from "./ms/common";
import { msIntake } from "./ms/intake";
import { msLabel } from "./ms/label";
import { msReceipt } from "./ms/receipt";
import { msTrack } from "./ms/track";
import { msPos } from "./ms/pos";
import { msRepairs } from "./ms/repairs";
import { msSales } from "./ms/sales";
import { msCounter } from "./ms/counter";

/** Complete by construction: a key missing from any namespace file fails typecheck here. */
export const ms: Record<keyof typeof en, string> = {
  ...msCommon,
  ...msNav,
  ...msShell,
  ...msPin,
  ...msConnection,
  ...msStatus,
  ...msPrimitives,
  ...msLabel,
  ...msReceipt,
  ...msBind,
  ...msIntake,
  ...msRepairs,
  ...msPos,
  ...msSales,
  ...msCounter,
  ...msTrack,
  ...msAdmin,
};
