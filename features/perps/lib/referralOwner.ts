// Prefer the verified code lookup. Older responses may only identify ownership
// through the connected wallet's own referral summary for this partner.
export function ownsReferralCode(
  wallet: string,
  code: string,
  creatorAddress?: string,
  createdCode?: string,
): boolean {
  if (!code.trim() || !wallet) return false;
  if (creatorAddress) return creatorAddress.toLowerCase() === wallet.toLowerCase();
  return createdCode?.trim().toUpperCase() === code.trim().toUpperCase();
}
