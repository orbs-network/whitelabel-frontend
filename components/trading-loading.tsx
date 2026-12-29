import { Loader2 } from "lucide-react";

export function TradingLoading({ label = "Loading trading interface…" }: { label?: string }) {
  return (
    <div data-trading-loading role="status" aria-busy="true" className="grid flex-1 place-items-center">
      <span className="sr-only">{label}</span>
      <Loader2 aria-hidden="true" className="size-6 text-muted-foreground motion-safe:animate-spin" />
    </div>
  );
}
