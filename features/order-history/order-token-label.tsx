import type { ReactNode } from "react";
import { CurrencyLogo } from "@/components/ui/currency-logo";
import type { Currency } from "@/lib/types";
import { TokenSymbol } from "./token-symbol";

export function OrderTokenLabel({ currency, loading = false, children }: {
  currency?: Currency;
  loading?: boolean;
  children?: ReactNode;
}) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      {currency && <CurrencyLogo currency={currency} name="" className="size-6" />}
      <span className="min-w-0 truncate">
        {children ?? <TokenSymbol symbol={currency?.symbol} isLoading={loading} />}
      </span>
    </span>
  );
}
