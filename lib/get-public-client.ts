import { createPublicClient } from "viem";
import { SUPPORTED_CHAINS } from "./consts";
import { browserRpcTransport } from "./browser-rpc";

export function getPublicClient(chainId: number, signal?: AbortSignal) {
  const chain = SUPPORTED_CHAINS.find((supportedChain) => supportedChain.id === chainId);

  if (!chain) {
    throw new Error(`Unsupported chain: ${chainId}`);
  }

  return createPublicClient({
    chain,
    transport: browserRpcTransport(chain, signal),
  });
}
