export const enCommon = {
  "common.close": "Close",
  "common.retry": "Retry",
  "common.refresh": "Refresh",
  "common.previous": "Previous",
  "common.next": "Next",
  "common.continue": "Continue",
  "common.loading": "Loading...",
  "common.unknownError": "Unknown error",
  "common.ticket": "Ticket",
  "common.customer": "Customer",
  "common.phone": "Phone",
  "common.device": "Device",
  "common.imei": "IMEI / serial",
  "common.issue": "Issue",
  "common.technician": "Technician",
  "common.status": "Status",
  "common.estimate": "Estimate",
  "common.deposit": "Deposit",
  "common.created": "Created",
  "common.unassigned": "Unassigned",
  "common.technicianHandoff": "Technician handoff",
  "common.theme": "Theme",
  "common.themeDark": "Dark",
  "common.themeLight": "Light",
  "common.switchToDark": "Switch to dark theme",
  "common.switchToLight": "Switch to light theme",
  "common.language": "Language",
  "common.switchLanguage": "Switch language",
} as const;

export const enNav = {
  "nav.sell": "Sell",
  "nav.repair": "Repair",
  "nav.tradeIn": "Trade-in",
  "nav.records": "Records",
  "nav.soon": "Soon",
  "nav.modes": "Counter modes",
  "nav.menu": "Menu",
  "nav.collapse": "Collapse menu",
  "nav.expand": "Expand menu",
  "nav.stepOf": "Step {current} of {total}",
} as const;

export const enShell = {
  "shell.appName": "Baiki POS",
  "shell.lockCounter": "Lock counter",
  "shell.staffMenu": "Staff menu",
  "shell.rebind": "Rebind terminal",
  "shell.switchStaff": "Switch staff",
  "shell.notSynced":
    "This counter has not synced yet and the server is unreachable. Connect to the network once to load the branch binding.",
} as const;

export const enPin = {
  "pin.clear": "Esc",
  "pin.backspace": "Backspace",
  "pin.lockedFor": "Locked. Try again in {seconds}s",
  "pin.progress": "{filled} of {total}",
  "pin.rejected": "PIN rejected",
  "pin.managerTitle": "Manager approval",
  "pin.managerDescription": "Enter a manager or owner PIN to approve this action.",
  "pin.managerOffline": "Manager approval needs a network connection.",
  "pin.lockedTitle": "Counter locked",
  "pin.enterPin": "Enter your 4-digit PIN to start your shift.",
  "pin.lockedBy": "Locked by {name}. Enter your PIN to continue.",
  "pin.unlockOffline": "PIN unlock needs a network connection. Reconnect to the shop Wi-Fi to unlock this counter.",
} as const;

export const enConnection = {
  "connection.online": "Online",
  "connection.offline": "Offline",
  "connection.syncing": "Syncing",
  "outbox.QUEUED": "Queued",
  "outbox.SYNCING": "Syncing",
  "outbox.SYNCED": "Synced",
  "outbox.FAILED": "Failed",
} as const;

export const enStatus = {
  "status.INTAKE": "Intake",
  "status.DIAGNOSING": "Diagnosing",
  "status.WAITING_PARTS": "Waiting for parts",
  "status.IN_REPAIR": "In repair",
  "status.READY": "Ready",
  "status.COMPLETED": "Completed",
  "status.CANCELLED": "Cancelled",
  "status.VOIDED": "Voided",
  "stage.INTAKE": "Intake",
  "stage.DIAGNOSTIC": "Diagnostic",
  "stage.AFTER_REPAIR": "After repair",
  "role.OWNER": "Owner",
  "role.OUTLET_MANAGER": "Outlet manager",
  "role.FRONTDESK": "Front desk",
  "role.TECHNICIAN": "Technician",
  "payment.CASH": "Cash",
  "payment.CARD": "Card",
  "payment.QR_DUITNOW": "DuitNow QR",
  "payment.TRANSFER": "Bank transfer",
  "payment.SPLIT": "Split payment",
} as const;

export const enPrimitives = {
  "signature.label": "Signature",
  "signature.clear": "Clear",
  "photo.take": "Take photo",
  "photo.offline": "Photo upload needs a network connection.",
  "photo.failed": "Upload failed",
} as const;
