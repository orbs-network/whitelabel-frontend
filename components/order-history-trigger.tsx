"use client";

import { Button } from "@/components/ui/button";
import { useTranslations } from "@/lib/use-translations";
import { HistoryIcon } from "lucide-react";
import type { MouseEventHandler } from "react";
import { useOpenOrders } from "@/features/order-history/use-open-orders";

export function OrderHistoryTrigger({ onClick }: { onClick: MouseEventHandler<HTMLButtonElement> }) {
  const t = useTranslations();
  const { count } = useOpenOrders();

  return (
    <Button unstyled
      type="button"
      aria-haspopup="dialog"
      onClick={onClick}
      aria-label={count ? t("Activity, {count} open orders", { count }) : t("Activity")}
      className="inline-flex min-h-10 items-center gap-2 self-end rounded-full border border-border bg-card px-4 text-sm font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <HistoryIcon aria-hidden="true" className="size-4" />
      {t("Activity")}
      {count > 0 && <span className="rounded-full bg-secondary px-2 text-xs leading-5 tabular-nums">{count}</span>}
    </Button>
  );
}
