import { partner } from "./partners";
import { getAppTargetChainId, getPartnerChainIds } from "../utils/config";
import { getChainDetails } from "./chains";

export const isMobile = typeof window !== 'undefined' && /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

const appTargetChainId = getAppTargetChainId();

const configuredChainIds = [appTargetChainId, ...getPartnerChainIds(partner.chains)].filter(
  (chainId, index, chainIds) => chainIds.indexOf(chainId) === index,
);
const configuredChains = configuredChainIds.map((chainId) => getChainDetails(chainId));
export const allChains = configuredChains;

