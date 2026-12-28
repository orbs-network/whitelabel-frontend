import apiClient from "./client";
import { safeUpperCase } from "@/features/perps/lib/string";

export interface LinkReferralCodeRequest {
  partnerId: string;
  user: string;
  code: string;
  timestamp: number;
  signature: string;
}

export interface ReferralLinkResponse {
  partnerId: string;
  userAddress: string;
  code: string;
  referrerAddress: string;
  linkedAt: number;
}

export interface CreatedReferralCodeSummary {
  code: string;
  createdAt: number;
}

export interface LinkedReferralCodeSummary {
  code: string;
  referrerAddress: string;
  linkedAt: number;
}

export interface ReferredUserSummary {
  userAddress: string;
  linkedAt: number;
}

export interface UserReferralSummaryResponse {
  createdCode?: CreatedReferralCodeSummary;
  linkedCode?: LinkedReferralCodeSummary;
  referredUsers: ReferredUserSummary[];
}

export function normalizeReferralCode(code: string | null | undefined) {
  return safeUpperCase(code).trim();
}

export function normalizePartnerId(partnerId: string) {
  return partnerId.trim();
}

function validCode(code: unknown): code is string {
  return typeof code === "string" && /^[A-Z0-9_-]{1,30}$/.test(code);
}

function validLink(link: LinkedReferralCodeSummary, user: string): boolean {
  return !!link && validCode(link.code) && typeof link.referrerAddress === "string" &&
    /^0x[0-9a-f]{40}$/i.test(link.referrerAddress) &&
    link.referrerAddress.toLowerCase() !== user.toLowerCase() &&
    Number.isSafeInteger(link.linkedAt) && link.linkedAt > 0;
}

export async function linkReferralCode(
  request: LinkReferralCodeRequest,
  signal?: AbortSignal,
): Promise<ReferralLinkResponse> {
  const response = await apiClient.post<ReferralLinkResponse>(
    "/api/v1/referrals/link",
    request,
    { signal },
  );
  const link = response.data;
  if (!validLink(link, request.user) || link.partnerId !== request.partnerId ||
      typeof link.userAddress !== "string" || link.userAddress.toLowerCase() !== request.user.toLowerCase() ||
      link.code !== normalizeReferralCode(request.code)) {
    throw new Error("The referral link could not be confirmed.");
  }
  return link;
}

/** Validate the backend response before treating a code as registered. */
export async function checkReferralCode(
  partnerId: string,
  code: string,
  signal?: AbortSignal,
): Promise<{ valid: boolean; creatorAddress?: string }> {
  const normalizedCode = normalizeReferralCode(code);
  const response = await apiClient.get<unknown>(
    `/api/v1/referrals/check/${encodeURIComponent(normalizedCode)}`,
    { params: { partnerId: normalizePartnerId(partnerId) }, signal },
  );
  const data = response.data;
  if (typeof data !== "object" || data === null || !("valid" in data) ||
      typeof data.valid !== "boolean" ||
      ("code" in data && (typeof data.code !== "string" || normalizeReferralCode(data.code) !== normalizedCode)) ||
      ("partnerId" in data && data.partnerId !== normalizePartnerId(partnerId))) {
    throw new Error("Invalid referral code status response");
  }
  const creatorAddress = "creatorAddress" in data && typeof data.creatorAddress === "string" &&
    /^0x[0-9a-f]{40}$/i.test(data.creatorAddress) ? data.creatorAddress : undefined;
  return { valid: data.valid, creatorAddress };
}

export async function getUserReferralSummary(
  partnerId: string,
  address: string,
  signal?: AbortSignal,
): Promise<UserReferralSummaryResponse> {
  const response = await apiClient.get<UserReferralSummaryResponse>(
    `/api/v1/referrals/user/${address}`,
    {
      params: { partnerId: normalizePartnerId(partnerId) },
      signal,
    },
  );
  const summary = response.data;
  if (!summary || !Array.isArray(summary.referredUsers) ||
      (summary.linkedCode !== undefined && !validLink(summary.linkedCode, address)) ||
      (summary.createdCode !== undefined && !validCode(summary.createdCode?.code))) {
    throw new Error("Invalid referral summary.");
  }
  return summary;
}
