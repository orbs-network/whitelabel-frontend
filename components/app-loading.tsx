"use client";

import { TradingLoading } from "./trading-loading";
import { usePathname } from "@/lib/navigation";
import { Skeleton } from "@/components/ui/skeleton";
import { getTradingPathname } from "@/lib/developer-routes";

export function AppLoading() {
  const pathname = getTradingPathname(usePathname());
  if (!pathname.startsWith("/orders")) return <TradingLoading />;

  return (
    <div data-app-loading role="status" aria-busy="true" className="app-shell flex-1 text-foreground">
      <span className="sr-only">Loading activity…</span>
      <div aria-hidden="true">
        <div id="main-content" className="flex justify-center px-4 pt-[60px] sm:pt-[72px]">
          <div data-orders-loading className="mx-auto flex w-full max-w-[1400px] flex-col gap-5 rounded-[28px] bg-card p-6">
            <Skeleton className="h-7 w-32" /><Skeleton className="h-10 w-60" />
            {[0, 1, 2, 3, 4].map(index => <Skeleton key={index} className="h-20 w-full rounded-2xl" />)}
          </div>
        </div>
      </div>
    </div>
  );
}
