"use client";

import { OrderRate } from "./order-rate";

import BN from "bignumber.js";
import { OrderStatus, OrderVariant, type Order } from "@orbs-network/spot-ui";
import { ArrowRightIcon, ChevronDownIcon } from "lucide-react";
import { DetailRow } from "@/components/ui/detail-row";
import { useTranslations } from "@/lib/use-translations";
import { toAmountUI } from "@/lib/spot/token-utils";
import { getExplorerUrl, makeEllipsisAddress } from "@/lib/utils";
import { useOrderDisplay } from "./use-order-display";
import { formatActivityNumber, formatDetailDate, formatDuration, getOrderTypeLabel, isZeroValue } from "./format";
import { OrderStatusLabel } from "./order-status-label";
import { DirectOrderCancelAction } from "./order-actions";
import { CopyableIdentifier } from "./order-overview";
import { TradeActivity } from "./trade-activity";
import { CurrencyLogo } from "@/components/ui/currency-logo";
import { NetworkLabel } from "@/components/network-label";
import { useState } from "react";
import { OrderProgress } from "./order-progress";
import { useSettledFees } from "./use-settled-fees";
import { formatReceiptAmount } from "@/lib/token-display";
import { MarketTokenLink } from "./market-token-link";
import styles from "./transaction-details.module.css";

export function OrderTransactionDetails({ order }: { order: Order }) {
  const t = useTranslations();
  const { details, inputToken, outputToken } = useOrderDisplay(order);
  const [parametersOpen, setParametersOpen] = useState(false);
  const signed = order.rawOrder && "order" in order.rawOrder ? order.rawOrder : undefined;
  const witness = signed?.order.witness;
  const platform = signed?.metadata?.platform;
  const protocolFee = signed?.metadata?.protocolFee;
  const fees = useSettledFees(order, parametersOpen && Boolean(outputToken && (
    (protocolFee?.feeBps && protocolFee.wallet) || (platform?.trading_fee_tenths_bps && platform.wallet)
  )));
  if (!details) return null;
  const multiple = details.totalTrades > 1 || order.type === OrderVariant.TWAP_LIMIT || order.type === OrderVariant.TWAP_MARKET;
  const swap = order.type === OrderVariant.SWAP;
  const hasMinimum = BN(order.dstMinAmountPerTrade).gt(0);
  const lastFill = order.filledOrderTimestamp || details.fills.at(-1)?.timestamp;
  const inputSymbol = inputToken?.symbol || makeEllipsisAddress(order.srcTokenAddress);
  const outputSymbol = outputToken?.symbol || makeEllipsisAddress(order.dstTokenAddress);
  const amount = (value: string, symbol: string) => value
    ? <span className="tabular-nums">{formatActivityNumber(value)} {symbol}</span>
    : "—";
  const price = (value: string) => <OrderRate value={value} inputSymbol={inputToken?.symbol} outputSymbol={outputToken?.symbol} />;
  const feeValue = (rate: number, raw?: string) => {
    const paid = toAmountUI(raw, outputToken?.decimals);
    return paid ? `${formatReceiptAmount(paid)} ${outputSymbol} (${rate}%)` : `${rate}%`;
  };
  const single = !multiple && details.fills.length === 1;
  const hash = single ? details.fills[0].txHash || order.txHash : undefined;
  const explorer = getExplorerUrl(order.chainId, hash);
  const showInput = !swap || !BN(order.srcAmount).eq(order.srcAmountFilled);
  const hasPrice = !isZeroValue(details.executionPrice.ui);

  return <div data-order-transaction className={styles.body}>
    <section className={styles.orderCard} aria-label={t("Execution summary")}>
      <div className={styles.metadata}>
        <NetworkLabel chainId={order.chainId} />
        <span aria-hidden>·</span>
        <span>{t(getOrderTypeLabel(order.type))}</span>
        <span data-order-status={order.status} className="ml-auto shrink-0 whitespace-nowrap">
          <OrderStatusLabel order={order} />
        </span>
      </div>
      <div className={styles.tokenPair}>
        <div className={styles.asset}>
          <span>{t("Sold")}</span>
          <strong><CurrencyLogo currency={inputToken} name="" className="size-7" />
            <span title={details.inputAmountFilled.ui}>{formatActivityNumber(details.inputAmountFilled.ui)}</span>
          </strong>
          <MarketTokenLink address={order.srcTokenAddress} chainId={order.chainId} symbol={inputSymbol} isLoading={false} className="font-medium" />
        </div>
        <ArrowRightIcon aria-hidden className={styles.arrow} />
        <div className={styles.asset}>
          <span>{t("Received")}</span>
          <strong><span title={details.outputAmountFilled.ui}>{formatActivityNumber(details.outputAmountFilled.ui)}</span>
            <CurrencyLogo currency={outputToken} name="" className="size-7" />
          </strong>
          <MarketTokenLink address={order.dstTokenAddress} chainId={order.chainId} symbol={outputSymbol} isLoading={false} className="font-medium" />
        </div>
      </div>
      {multiple && <OrderProgress order={order} inline />}
      {(hasPrice || !!lastFill) && <div className={styles.rows}>
        {hasPrice && <DetailRow label={multiple ? t("averageFillPrice") : t("Execution price")}
          tooltip={multiple ? t("averageFillPriceTooltip") : undefined} value={price(details.executionPrice.ui)} />}
        {!!lastFill && <DetailRow label={order.status === OrderStatus.Completed ? t("Completed") : t("Last fill")} value={formatDetailDate(lastFill)} />}
      </div>}
    </section>
    <details className={styles.disclosure} onToggle={event => setParametersOpen(event.currentTarget.open)}>
      <summary>{t("Order parameters")}<ChevronDownIcon aria-hidden /></summary>
      <div className={styles.rows}>
        <DetailRow label={t("createdAt")} value={formatDetailDate(order.createdAt)} />
        {showInput && <DetailRow label={t("Input amount")} value={amount(details.inputAmount.ui, inputSymbol)} />}
        {hasMinimum && <DetailRow label={multiple ? t("Total minimum received") : t("minReceived")}
          tooltip={t(multiple ? "orderTotalMinimumTooltip" : "orderMinimumTooltip")}
          value={amount(multiple ? toAmountUI(order.dstMinAmountTotal, outputToken?.decimals) : details.minOutputAmountPerTrade.ui, outputSymbol)} />}
        {!order.isMarketPrice && !swap && (
          <DetailRow label={t("limitPrice")} tooltip={t("limitPriceTooltip")} value={price(details.limitPrice.ui)} />
        )}
        {(order.isTriggerPrice || !isZeroValue(details.triggerPrice.ui)) &&
          <DetailRow label={t("triggerPrice")} tooltip={t("triggerPriceTooltip")} value={price(details.triggerPrice.ui)} />}
        {witness && Number.isFinite(witness.slippage) &&
          <DetailRow label={t("Slippage tolerance")} tooltip={t("orderSlippageTooltip")} value={`${witness.slippage / 100}%`} />}
        {protocolFee && Number.isFinite(protocolFee.feeBps) &&
          <DetailRow label={t("Protocol fee")} tooltip={t("orderProtocolFeeTooltip")} value={feeValue(protocolFee.feeBps / 100, fees?.protocol)} />}
        {platform && Number.isFinite(platform.trading_fee_tenths_bps) &&
          <DetailRow label={t("Platform fee")} tooltip={t("orderPlatformFeeTooltip")} value={feeValue(platform.trading_fee_tenths_bps / 1000, fees?.platform)} />}
        <DetailRow label={t("expirationLabel")} value={formatDetailDate(order.deadline)} />
        {multiple && <>
          <DetailRow label={t("numberOfTrades")} value={details.totalTrades} />
          <DetailRow label={t("individualTradeSize")} value={amount(details.inputAmountPerTrade.ui, inputSymbol)} />
          {hasMinimum && <DetailRow label={t("minReceivedPerTrade")} tooltip={t("orderTradeMinimumTooltip")} value={amount(details.minOutputAmountPerTrade.ui, outputSymbol)} />}
          <DetailRow label={t("tradeIntervalLabel")} tooltip={t("tradeIntervalTooltip")} value={formatDuration(details.tradeInterval)} />
        </>}
      </div>
    </details>
    <details className={styles.disclosure}>
      <summary>{t("Trade activity")}<span className={styles.meta}>
        {single ? t("1 trade") : t("{count} trades", { count: multiple ? `${details.fills.length} / ${details.totalTrades}` : 0 })}
      </span><ChevronDownIcon aria-hidden /></summary>
      {single ? <div className={styles.rows}>
        {hash ? <DetailRow label={t("Transaction")} value={explorer
          ? <a href={explorer} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">{makeEllipsisAddress(hash)}</a>
          : <CopyableIdentifier value={hash} label="transaction hash" />} />
          : <p className="py-2 text-xs">{t("Transaction hash unavailable.")}</p>}
      </div> : <TradeActivity details={details} />}
    </details>
    <div className={styles.orderId}><span>ID</span><CopyableIdentifier value={order.id} label="order ID" /></div>
    <div className={styles.cancel}><DirectOrderCancelAction order={order} className="min-h-11 w-full" /></div>
  </div>;
}
