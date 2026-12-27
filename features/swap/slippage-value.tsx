import { useTranslations } from "@/lib/use-translations";
import { useSettings } from "@/lib/hooks/use-settings";
import { formatDisplayAmount } from "@/lib/token-display";
import type { BestTradeQuote } from "@/lib/types";

export function SlippageValue({ quote }: { quote: BestTradeQuote }) {
  const { slippageMode, slippage } = useSettings();
  const t = useTranslations();
  const isAuto = slippageMode === "auto" && Number(quote.slippage) === slippage;

  return (
    <span className="inline-flex items-center gap-2 tabular-nums">
      {isAuto && (
        <span className="rounded-md bg-foreground/10 px-2 py-0.5 text-xs font-semibold">
          {t("Auto")}
        </span>
      )}
      {formatDisplayAmount(quote.slippage)}%
    </span>
  );
}
