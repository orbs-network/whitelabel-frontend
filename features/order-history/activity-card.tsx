import { Button } from "@/components/ui/button";
import { OrderStatus } from "@orbs-network/spot-ui";
import { ArrowRightIcon, ChevronRightIcon } from "lucide-react";
import { NetworkLabel } from "@/components/network-label";
import { CurrencyLogo } from "@/components/ui/currency-logo";
import { toAmountUI } from "@/lib/spot/token-utils";
import { useDateLocale, useTranslations } from "@/lib/use-translations";
import { formatActivityNumber, getOrderTypeLabel, isZeroValue, normalizeTimestamp } from "./format";
import { OrderStatusLabel } from "./order-status-label";
import { TokenSymbol } from "./token-symbol";
import type { ActivityRow } from "./use-activity-rows";

function Asset({ token, amount, loading }: {
  token: ActivityRow["inputToken"];
  amount?: string;
  loading: boolean;
}) {
  const value = toAmountUI(amount, token?.decimals);
  return <span className="inline-flex min-w-0 items-center gap-1.5">
    <CurrencyLogo currency={token} className="size-5 shrink-0" />
    <span className="min-w-0 [overflow-wrap:anywhere]">
      {value && <span className="tabular-nums" title={value}>{formatActivityNumber(value)} </span>}
      <TokenSymbol symbol={token?.symbol} isLoading={loading} />
    </span>
  </span>;
}

export function ActivityCard({ row, pending, onSelect }: {
  row: ActivityRow;
  pending: boolean;
  onSelect: (id: string, chainId: number) => void;
}) {
  const t = useTranslations();
  const locale = useDateLocale();
  const { original: order, inputToken, outputToken } = row;
  const timestamp = normalizeTimestamp(order.createdAt);
  const date = timestamp ? new Date(timestamp) : undefined;
  const hasFill = !isZeroValue(order.srcAmountFilled);
  const partial = hasFill && order.status !== OrderStatus.Completed;
  const unexecuted = !hasFill && (order.status === OrderStatus.Expired || order.status === OrderStatus.Cancelled);
  const progress = Math.max(0, Math.min(100, order.progress || 0));
  return (
    <div role="listitem" className="pb-3">
      <Button unstyled type="button" data-activity-card disabled={pending}
        onClick={() => onSelect(order.historyKey, order.chainId)}
        className="group isolate flex w-full flex-col gap-3 rounded-[18px] border border-border bg-card p-3 text-left text-sm transition-colors enabled:hover:border-primary/20 focus-visible:!outline-offset-[-3px] sm:p-4">
        <span className="flex w-full items-center justify-between gap-2">
          <span className="flex flex-wrap items-baseline gap-x-2 text-sm font-medium">
            {t(getOrderTypeLabel(order.type))}
            {date && <time dateTime={date.toISOString()} className="text-xs tabular-nums text-muted-foreground">
              {date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}
            </time>}
          </span>
          <span data-order-status={order.status} data-partial={partial && order.status === OrderStatus.Open || undefined} className="shrink-0 whitespace-nowrap">
            {pending ? t("Pending") : <OrderStatusLabel order={order} />}
          </span>
        </span>
        <span className="flex w-full items-center gap-2 font-semibold sm:text-base">
          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <Asset token={inputToken} amount={hasFill ? order.srcAmountFilled : order.srcAmount} loading={row.inputLoading} />
            <ArrowRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            <Asset token={outputToken} amount={hasFill ? order.dstAmountFilled : undefined} loading={row.outputLoading} />
          </span>
          <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground group-hover:text-foreground" />
        </span>
        <span className="flex w-full items-center justify-between gap-2 text-xs text-muted-foreground">
          <NetworkLabel chainId={order.chainId} />
          {unexecuted && t("Not executed")}
          {partial && t("{percent}% filled", { percent: Math.round(progress) })}
        </span>
        {partial && <span role="progressbar" aria-label={t("progress")} aria-valuenow={progress}
          className="h-1 w-full overflow-hidden rounded-full bg-border">
          <span className="block h-full rounded-full bg-[var(--orbs-positive)]" style={{ width: progress + "%" }} />
        </span>}
      </Button>
    </div>
  );
}
