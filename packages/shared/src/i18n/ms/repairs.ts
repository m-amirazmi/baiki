import type { enPos, enRepairs } from "../en/repairs";

export const msRepairs: Record<keyof typeof enRepairs, string> = {
  "repairs.eyebrow": "Sistem kaunter • Pembaikan",
  "repairs.title": "Sejarah pembaikan",
  "repairs.searchLabel": "Cari pembaikan",
  "repairs.searchPlaceholder": "Tiket, pelanggan, telefon, peranti, IMEI",
  "repairs.statusFilter": "Tapis status",
  "repairs.allStatuses": "Semua status",
  "repairs.offlineNote":
    "Sejarah pembaikan dibaca daripada pelayan. Tiket yang disimpan luar talian akan disegerakkan apabila anda bersambung semula.",
  "repairs.empty": "Tiada tiket pembaikan yang sepadan dengan penapis ini.",
  "repairs.ticketFallback": "Tiket pembaikan",
  "repairs.loadingDetails": "Memuatkan butiran tiket",
  "repairs.diagnosticNotes": "Nota diagnostik",
  "repairs.finalTotal": "Jumlah akhir",
  "repairs.statusLog": "Sejarah status",
  "handoff.title": "Serahan kepada juruteknik",
  "handoff.description":
    "Hantar pautan meja kerja melalui WhatsApp atau minta juruteknik mengimbas kod QR. Meja kerja akan meminta PIN mereka.",
  "handoff.openWhatsapp": "Buka WhatsApp",
  "handoff.noPhone": "Tiada nombor WhatsApp juruteknik. Gunakan kod QR sebaliknya.",
  "handoff.message": "Hai {name}, pembaikan baharu {ticket} ({device}). Buka meja kerja: {url}",
  "handoff.messageNoName": "Hai, pembaikan baharu {ticket} ({device}). Buka meja kerja: {url}",
};

export const msPos: Record<keyof typeof enPos, string> = {
  "pos.eyebrow": "Sistem kaunter • Baiki POS",
  "pos.title": "Kaunter Baiki",
  "pos.description": "Cawangan aktif dimuatkan melalui Eden Treaty + TanStack Query",
  "pos.branchActive": "Cawangan aktif",
  "pos.noOutlets": "Tiada cawangan ditemui.",
};
