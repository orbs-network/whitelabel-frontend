export interface PublicEnvironmentInput {
  readonly [key: string]: unknown;
  NEXT_DEX_ID?: string;
  NEXT_PUBLIC_BUILDER_NAME?: string;
  NEXT_PUBLIC_PROJECT_ID?: string;
}

export interface PublicEnvironment {
  affiliateId: string;
  builderName: string;
  walletConnectProjectId: string;
}

/** Validate public Perps configuration at startup. */
export function resolvePublicEnvironment(env: PublicEnvironmentInput): Readonly<PublicEnvironment> {
  const affiliateId = (env.NEXT_DEX_ID ?? '').trim().toUpperCase();
  if (affiliateId && !/^[A-Z0-9_-]{1,30}$/.test(affiliateId)) {
    throw new Error('NEXT_DEX_ID must be a referral code of up to 30 letters, numbers, underscores or hyphens.');
  }
  return Object.freeze({
    affiliateId,
    builderName: env.NEXT_PUBLIC_BUILDER_NAME?.trim() ?? '',
    walletConnectProjectId: env.NEXT_PUBLIC_PROJECT_ID?.trim() || '',
  });
}
