import type { enCommon, enConnection, enNav, enPin, enPrimitives, enShell, enStatus } from "../en/common";

type Dict<T> = Record<keyof T, string>;

export const msCommon: Dict<typeof enCommon> = {
  "common.close": "Tutup",
  "common.retry": "Cuba lagi",
  "common.refresh": "Muat semula",
  "common.previous": "Kembali",
  "common.next": "Seterusnya",
  "common.continue": "Teruskan",
  "common.loading": "Memuatkan...",
  "common.unknownError": "Ralat tidak diketahui",
  "common.ticket": "Tiket",
  "common.customer": "Pelanggan",
  "common.phone": "Telefon",
  "common.device": "Peranti",
  "common.imei": "IMEI / nombor siri",
  "common.issue": "Masalah",
  "common.technician": "Juruteknik",
  "common.status": "Status",
  "common.estimate": "Anggaran",
  "common.deposit": "Deposit",
  "common.created": "Dibuat",
  "common.unassigned": "Belum ditugaskan",
  "common.technicianHandoff": "Serahan kepada juruteknik",
  "common.theme": "Tema",
  "common.themeDark": "Gelap",
  "common.themeLight": "Cerah",
  "common.switchToDark": "Tukar ke tema gelap",
  "common.switchToLight": "Tukar ke tema cerah",
  "common.language": "Bahasa",
  "common.switchLanguage": "Tukar bahasa",
};

export const msNav: Dict<typeof enNav> = {
  "nav.sell": "Jual",
  "nav.repair": "Baiki",
  "nav.tradeIn": "Tukar beli",
  "nav.records": "Rekod",
  "nav.soon": "Akan datang",
  "nav.modes": "Mod kaunter",
  "nav.menu": "Menu",
  "nav.collapse": "Kecilkan menu",
  "nav.expand": "Besarkan menu",
  "nav.stepOf": "Langkah {current} daripada {total}",
  "nav.nextStep": "Seterusnya: {label}",
  "nav.allSteps": "Semua langkah",
  "nav.showSteps": "Tunjuk semua langkah",
};

export const msShell: Dict<typeof enShell> = {
  "shell.appName": "Baiki POS",
  "shell.lockCounter": "Kunci kaunter",
  "shell.staffMenu": "Menu staf",
  "shell.rebind": "Ikat semula terminal",
  "shell.switchStaff": "Tukar staf",
  "shell.notSynced":
    "Kaunter ini belum disegerakkan dan pelayan tidak dapat dicapai. Sambung ke rangkaian sekali untuk memuatkan pengikatan cawangan.",
};

export const msPin: Dict<typeof enPin> = {
  "pin.clear": "Esc",
  "pin.backspace": "Padam satu digit",
  "pin.lockedFor": "Dikunci. Cuba lagi dalam {seconds}s",
  "pin.progress": "{filled} daripada {total}",
  "pin.rejected": "PIN ditolak",
  "pin.managerTitle": "Kelulusan pengurus",
  "pin.managerDescription": "Masukkan PIN pengurus atau pemilik untuk meluluskan tindakan ini.",
  "pin.managerOffline": "Kelulusan pengurus memerlukan sambungan rangkaian.",
  "pin.lockedTitle": "Kaunter dikunci",
  "pin.enterPin": "Masukkan PIN 4 digit anda untuk memulakan syif.",
  "pin.lockedBy": "Dikunci oleh {name}. Masukkan PIN anda untuk teruskan.",
  "pin.unlockOffline":
    "Buka kunci PIN memerlukan sambungan rangkaian. Sambung semula ke Wi-Fi kedai untuk membuka kunci kaunter ini.",
};

export const msConnection: Dict<typeof enConnection> = {
  "connection.online": "Dalam talian",
  "connection.offline": "Luar talian",
  "connection.syncing": "Menyegerak",
  "outbox.QUEUED": "Dalam baris",
  "outbox.SYNCING": "Menyegerak",
  "outbox.SYNCED": "Disegerakkan",
  "outbox.FAILED": "Gagal",
};

export const msStatus: Dict<typeof enStatus> = {
  "status.INTAKE": "Diterima",
  "status.DIAGNOSING": "Sedang diperiksa",
  "status.WAITING_PARTS": "Menunggu alat ganti",
  "status.IN_REPAIR": "Sedang dibaiki",
  "status.READY": "Sedia diambil",
  "status.COMPLETED": "Selesai",
  "status.CANCELLED": "Dibatalkan",
  "status.VOIDED": "Dibatalkan (void)",
  "stage.INTAKE": "Penerimaan",
  "stage.DIAGNOSTIC": "Diagnostik",
  "stage.AFTER_REPAIR": "Selepas pembaikan",
  "role.OWNER": "Pemilik",
  "role.OUTLET_MANAGER": "Pengurus cawangan",
  "role.FRONTDESK": "Kaunter depan",
  "role.TECHNICIAN": "Juruteknik",
  "payment.CASH": "Tunai",
  "payment.CARD": "Kad",
  "payment.QR_DUITNOW": "QR DuitNow",
  "payment.TRANSFER": "Pindahan bank",
  "payment.SPLIT": "Bayaran berpecah",
};

export const msPrimitives: Dict<typeof enPrimitives> = {
  "signature.label": "Tandatangan",
  "signature.clear": "Padam",
  "photo.take": "Ambil gambar",
  "photo.offline": "Muat naik gambar memerlukan sambungan rangkaian.",
  "photo.failed": "Muat naik gagal",
};
