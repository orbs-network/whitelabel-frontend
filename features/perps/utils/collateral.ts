// Internal collateral accounting always uses 1e6 protocol units. The ERC-20
// used by a partner-chain lane can expose a different native precision.
export const PROTOCOL_COLLATERAL_DECIMALS = 6;

function collateralScale(collateralDecimals: number): bigint {
  if (collateralDecimals !== PROTOCOL_COLLATERAL_DECIMALS && collateralDecimals !== 18) {
    throw new Error(`Unsupported collateral decimals: ${collateralDecimals}`);
  }
  return 10n ** BigInt(collateralDecimals - PROTOCOL_COLLATERAL_DECIMALS);
}

export function protocolToTokenAmount(
  amount: bigint,
  collateralDecimals: number,
): bigint {
  return amount * collateralScale(collateralDecimals);
}

export function tokenToProtocolAmount(
  amount: bigint,
  collateralDecimals: number,
): bigint {
  return amount / collateralScale(collateralDecimals);
}
