import { useEffect, useMemo, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { getMultiVenueCapabilities, hintFundingMarket } from "@/features/perps/api/multivenue";
import { useCurrentPartnerChainKey } from "./useCurrentPartnerChain";
import type { MultiVenueCapabilityMarket, Venue } from "@/features/perps/types";
import type { SystemConfig } from "@/features/perps/api/tee";
import { useTeeConfig } from "./useTeeConfig";
import {
  selectableVenueMarkets,
  type SelectableVenueMarket,
} from "@/features/perps/utils/venueMarkets";

interface MarketPolicyMismatch {
  market: string;
  signed: { openEnabled: boolean; allocationPct: number };
  backend: { openEnabled: boolean; allocationPct: number };
}

const marketIdentity = ({ market }: SelectableVenueMarket) =>
  JSON.stringify([market.venue, market.symbol, market.venueSymbol]);

function samePolicy(left: SelectableVenueMarket, right: SelectableVenueMarket) {
  return (
    left.openEnabled === right.openEnabled &&
    left.allocationPct === right.allocationPct
  );
}

type MarketSelection = { markets: MultiVenueCapabilityMarket[]; mismatches: MarketPolicyMismatch[] };
const EMPTY_SELECTION: MarketSelection = { markets: [], mismatches: [] };
const catalogs = new WeakMap<SystemConfig, WeakMap<MultiVenueCapabilityMarket[], {
  all: MarketSelection;
  bySymbol: Map<string, MarketSelection>;
}>>();

// Each immutable config/capabilities pair is reconciled once, using exact
// venue/canonical/native identity. Every observer shares that result.
function marketSelection(config: SystemConfig | undefined, backend: MultiVenueCapabilityMarket[] | undefined, symbol?: string) {
  if (!config || !backend) return EMPTY_SELECTION;
  let versions = catalogs.get(config);
  if (!versions) { versions = new WeakMap(); catalogs.set(config, versions); }
  let catalog = versions.get(backend);
  if (!catalog) {
    const byIdentity = new Map<string, MultiVenueCapabilityMarket>();
    for (const entry of backend) {
      const identity = marketIdentity(entry);
      if (!byIdentity.has(identity)) byIdentity.set(identity, entry);
    }
    const all: MarketSelection = { markets: [], mismatches: [] };
    const bySymbol = new Map<string, MarketSelection>();
    for (const key of Object.keys(config.multiVenue?.markets ?? {})) {
      const selection: MarketSelection = { markets: [], mismatches: [] };
      for (const signed of selectableVenueMarkets(config, key)) {
        const counterpart = byIdentity.get(marketIdentity(signed));
        if (!counterpart) continue;
        if (samePolicy(counterpart, signed)) {
          selection.markets.push({ ...signed, fundingReady: counterpart.fundingReady === true });
        } else {
          selection.mismatches.push({
            market: `${signed.market.venue}:${signed.market.symbol}`,
            signed: { openEnabled: signed.openEnabled, allocationPct: signed.allocationPct },
            backend: { openEnabled: counterpart.openEnabled, allocationPct: counterpart.allocationPct },
          });
        }
      }
      bySymbol.set(key, selection);
      all.markets.push(...selection.markets);
      all.mismatches.push(...selection.mismatches);
    }
    catalog = { all, bySymbol };
    versions.set(backend, catalog);
  }
  return symbol ? catalog.bySymbol.get(symbol) ?? EMPTY_SELECTION : catalog.all;
}

export function useMultiVenueCapabilities(symbol?: string, watchVenue?: Venue | null, enabled = true) {
  const lane = useCurrentPartnerChainKey();
  const query = useQuery({
    queryKey: ["multiVenueCapabilities", lane],
    enabled,
    queryFn: ({ signal }) => getMultiVenueCapabilities(signal),
    staleTime: 30_000,
    retry: 1,
    refetchInterval: ({ state }) => {
      if (!watchVenue || state.data === null) return false;
      const selected = state.data?.markets.find(({ market }) =>
        market.symbol === symbol && market.venue === watchVenue);
      return state.status === "error" || (selected?.openEnabled && selected.fundingReady !== true)
        ? 3_000 : 30_000;
    },
  });
  const { data: config, isError: configError } = useTeeConfig(enabled);
  const isV2 = query.data?.schemaVersion === 2;
  const incompatible = !!config && query.isFetched && isV2 !== !!config.multiVenue;
  const isError = query.isError || configError || incompatible;
  const backendMarkets = query.data?.markets;

  // Fail closed: a market is selectable only when the signed TEE config and
  // the backend policy agree on identity AND policy. Disagreements are still
  // dropped, but recorded so the silent blank selector is diagnosable.
  const { markets, mismatches } = useMemo(
    () => marketSelection(config, backendMarkets, symbol),
    [backendMarkets, config, symbol],
  );

  // Renew the 30-second backend hint on successful capability polls while the
  // selected market is waiting. Other catalog readers never express interest.
  const selected = watchVenue && symbol ? markets.find(({ market }) => market.venue === watchVenue) : undefined;
  const waitingMarket = enabled && !isError && selected?.openEnabled && !selected.fundingReady
    ? selected.market : undefined;
  const lastHint = useRef<{ key: string; at: number } | null>(null);
  useEffect(() => {
    if (!waitingMarket || document.visibilityState === "hidden") return;
    const key = JSON.stringify([lane, waitingMarket.venue, waitingMarket.symbol, waitingMarket.venueSymbol]);
    const now = Date.now();
    if (lastHint.current?.key === key && now - lastHint.current.at < 20_000) return;
    lastHint.current = { key, at: now };
    // Readiness always comes from capabilities, including when this POST fails.
    void hintFundingMarket(waitingMarket).catch(() => {});
  }, [lane, waitingMarket, query.dataUpdatedAt]);

  // Keyed on the serialized mismatches so each distinct disagreement is logged
  // once rather than on every render.
  const mismatchKey = JSON.stringify(mismatches);
  useEffect(() => {
    const current = JSON.parse(mismatchKey) as MarketPolicyMismatch[];
    for (const mismatch of current) {
      console.error(
        `[multivenue] dropping market ${mismatch.market}: signed TEE config and backend policy disagree ` +
          `(openEnabled signed=${mismatch.signed.openEnabled} backend=${mismatch.backend.openEnabled}; ` +
          `allocationPct signed=${mismatch.signed.allocationPct} backend=${mismatch.backend.allocationPct})`,
        mismatch,
      );
    }
  }, [mismatchKey]);

  return {
    ...query,
    enabled: isV2,
    isError,
    isFetched: query.isFetched && !!config,
    isLoading: query.isLoading || (enabled && !config && !isError),
    markets: isError ? EMPTY_SELECTION.markets : markets,
    symbolConfigs: config?.symbolConfigs,
  };
}
