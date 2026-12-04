/** Fresh MS strings: not in MS_FROM_LEGACY, so flagged for native review. */
import type { enTrack } from "../en/track";

export const msTrack: Record<keyof typeof enTrack, string> = {
  "track.title": "Penjejakan pembaikan",
  "track.loading": "Memuatkan pembaikan anda…",
  "track.syncingTitle": "Tiket sedang disegerakkan",
  "track.syncingBody": "Tiket anda masih disegerakkan dari kedai. Sila semak semula sebentar lagi.",
  "track.syncingStale": "Masih tidak muncul? Sila hubungi cawangan dengan resit anda.",
  "track.checkAgain": "Semak semula",
  "track.invalidTitle": "Pautan penjejakan tidak sah",
  "track.invalidBody": "Pautan ini tidak sah. Sila imbas semula kod QR pada resit anda.",
  "track.errorBody": "Kami tidak dapat memuatkan pembaikan anda. Semak sambungan anda dan cuba lagi.",
  "track.outlet": "Cawangan",
  "track.lastChecked": "Kali terakhir disemak {time}",
};
