/** Data shared by the demo seed (`seed.ts`) and the production seed (`seed-production.ts`). */

export const TNC_CONTENT = [
  "1. Devices left uncollected for more than 60 days after READY notification may be disposed of to recover storage and part costs.",
  "2. AfixGadget is not responsible for pre-existing data loss; customers are advised to back up data prior to repair.",
  "3. Liquid-damaged or dead-on-arrival devices carry diagnostic risk during board-level inspection.",
  "4. Warranty covers only the specific replaced component and excludes physical impact, cracks, or subsequent liquid exposure.",
].join("\n");

export const SHOP_SETTINGS_SEED = {
  shopName: "AfixGadget",
  ssmNumber: "202403000000",
  phone: "60199000001",
  email: "admin@afixgadget.my",
  receiptHeader: "AFIXGADGET SMARTPHONE REPAIR & ACCESSORIES",
  receiptFooter: "Thank you for choosing AfixGadget!\nTrack your repair live via the QR code above.",
  tncContent: TNC_CONTENT,
  currency: "MYR" as const,
};

export const OUTLET_SEEDS = [
  { code: "KT-HQ", name: "Kuala Terengganu HQ", address: "Kuala Terengganu, Terengganu", phone: "60199000001" },
  { code: "DGN", name: "Dungun", address: "Dungun, Terengganu", phone: "60199000002" },
  { code: "KMM", name: "Kemaman", address: "Kemaman, Terengganu", phone: "60199000003" },
  { code: "BSU", name: "Besut", address: "Besut, Terengganu", phone: "60199000004" },
];
