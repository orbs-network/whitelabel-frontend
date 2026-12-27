import { useTranslation } from "@/features/perps/hooks/useSafeTranslation";
import { cn } from "@/features/perps/lib/utils";
import type { MarketAdjustment } from "@/features/perps/api/markets";

// T-016: the lane's Binance contract size adjustment (share split) state.

const BADGE_LABELS: Record<MarketAdjustment, string> = {
  close_only: "Close only",
  in_progress: "Adjusting",
};

const BADGE_TITLES: Record<MarketAdjustment, string> = {
  close_only:
    "A contract size adjustment (share split) is coming up: only closing orders are accepted.",
  in_progress:
    "Binance is adjusting this contract's size (share split). PnL and trading resume when the adjustment is applied.",
};

export function SymbolAdjustmentBadge({
  adjustment,
  className,
}: {
  adjustment: MarketAdjustment | undefined;
  className?: string;
}) {
  const { t } = useTranslation();
  if (!adjustment) return null;
  return (
    <span
      data-testid="symbol-adjustment-badge"
      title={t(BADGE_TITLES[adjustment])}
      className={cn(
        "shrink-0 rounded px-1 py-0.5 text-[10px] font-semibold leading-none",
        adjustment === "in_progress"
          ? "bg-down/15 text-down"
          : "bg-accent-primary/15 text-accent-primary",
        className,
      )}
    >
      {t(BADGE_LABELS[adjustment])}
    </span>
  );
}

const BANNER_TEXT: Record<MarketAdjustment, string> = {
  close_only:
    "A Binance contract size adjustment (share split) is coming up for this market. Only closing orders and reduce-only TP/SL are accepted until it is applied.",
  in_progress:
    "Binance is adjusting this contract's size (share split). Trading is paused and PnL is hidden until the adjustment is applied to your position.",
};

export function SymbolAdjustmentBanner({
  adjustment,
}: {
  adjustment: MarketAdjustment | undefined;
}) {
  const { t } = useTranslation();
  if (!adjustment) return null;
  return (
    <div
      role="status"
      data-testid="symbol-adjustment-banner"
      className={cn(
        "mx-2 mt-2 rounded border px-2 py-1.5 text-[11px] leading-snug",
        adjustment === "in_progress"
          ? "border-down/40 bg-down/10 text-content"
          : "border-accent-primary/40 bg-accent-primary/10 text-content",
      )}
    >
      {t(BANNER_TEXT[adjustment])}
    </div>
  );
}
