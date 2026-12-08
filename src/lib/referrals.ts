export type ReferralOwnerType = "employee" | "influencer" | "tecpoint";

export interface ReferralCode {
  code: string;
  ownerName: string;
  ownerType: ReferralOwnerType;
  discountPercent: number;
  active: boolean;
  uses: number;
}

export const INITIAL_REFERRAL_CODES: ReferralCode[] = [
  "JORGE", "BENJAMIN", "EDGAR", "JOHANNA", "GLADIS", "ANGELO", "IRANIA", "SANDY",
].map((name) => ({ code: `${name}15`, ownerName: name, ownerType: "employee", discountPercent: 15, active: true, uses: 0 }));

export function normalizeReferralCode(value: unknown) {
  return String(value || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 30);
}
