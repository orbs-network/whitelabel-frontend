import { Button } from "@/components/ui/button";
import type { Venue } from "@/features/perps/types";
import type { ReactNode } from "react";
import { useTranslation } from "@/features/perps/hooks/useSafeTranslation";
import { getDisplaySymbol, cn } from "@/features/perps/lib/utils";
import { useSelectTradeSymbol } from "@/features/perps/hooks/useSelectTradeSymbol";

interface SymbolSelectorButtonProps {
  symbol: string | null | undefined;
  venue?: Venue;
  children?: ReactNode;
  className?: string;
  isClose?: boolean;
  tone?: "auto" | "content";
}


export function SymbolSelectorButton({
  symbol,
  venue,
  children,
  className,
  isClose = false,
  tone = "auto",
}: SymbolSelectorButtonProps) {
  const { t } = useTranslation();
  const selectTradeSymbol = useSelectTradeSymbol();

  if (!symbol) {
    return <span className={className}>-</span>;
  }

  return (
    <Button unstyled
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        if (venue) selectTradeSymbol(symbol, venue); else selectTradeSymbol(symbol);
      }}
      title={`${t("Select")} ${symbol}`}
      className={cn(
        "transition-colors focus-visible:outline-none",
        className,
        tone === "content"
          ? "text-content hover:text-content focus-visible:text-content"
          : isClose
            ? "text-down-light hover:text-down focus-visible:text-down"
            : "text-up-light hover:text-up focus-visible:text-up",
      )}
    >
      {children ?? getDisplaySymbol(symbol)}
    </Button>
  );
}
