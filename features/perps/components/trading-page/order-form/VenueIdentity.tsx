import Image from "next/image";
import { venueLabel } from "@/features/perps/hooks/useTradingMarkets";
import type { Venue } from "@/features/perps/types";

export function VenueIdentity({ venue }: { venue: Venue }) {
  return (
    <span className="inline-flex items-center gap-1.5" translate="no">
      <Image unoptimized width={16} height={16}
        src={venue === "BINANCE" ? "/venue-logos/binance.png" : "/venue-logos/hyperliquid.svg"}
        alt=""
        className="h-4 w-4 shrink-0 object-contain"
      />
      {venueLabel(venue)}
    </span>
  );
}
