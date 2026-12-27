"use client";
import { Button } from "@/components/ui/button";
import { useTranslations } from "@/lib/use-translations";
import type { Currency } from "@/lib/types";
import { CurrencySelector } from "./currency-selector";
import { NumericInput } from "./ui/numeric-input";
import { useSpendableBalance } from "@/lib/hooks/use-spendable-balance";
import { type ReactNode, useCallback } from "react";
import BN from "bignumber.js";
import { USD } from "./ui/usd";
import { Balance } from "./ui/balance";
import { TokenSelectorTrigger } from "./ui/token-selector-trigger";
import { FormPanel } from "./ui/form-panel";
import { Skeleton } from "./ui/skeleton";
import { useCurrenciesQuery } from "@/lib/hooks/use-currencies-query";
import { toPresetAmount } from "@/lib/input-amount";

type Props = {
  currency?: Currency;
  onCurrencyChange: (currency: string) => void;
  onAmountChange?: (amount: string) => void;
  amount: string;
  usdValue?: string;
  disabled?: boolean;
  side?: "input" | "output";
  title?: string;
  titleAction?: ReactNode;
  footer?: ReactNode;
  isLoading?: boolean;
  usdLoading?: boolean;
  statusText?: string;
  error?: string;
};

const PERCENTAGE_BUTTONS = [
  {
    label: "25%",
    value: 0.25,
  },
  {
    label: "50%",
    value: 0.5,
  },
  {
    label: "75%",
    value: 0.75,
  },
  {
    label: "100%",
    value: 1,
  },
];

const PercentageButtons = ({
  onAmountChange,
  currency,
}: {
  currency?: Currency;
  onAmountChange: (amount: string) => void;
}) => {
  const t = useTranslations();
  const { spendable: balance, maxDisabled, maxHint } = useSpendableBalance(currency);
  const onPercentageClick = useCallback(
    (percentage: number) => {
      if (!BN(balance).isFinite() || BN(balance).lte(0)) {
        onAmountChange("");
        return;
      }
      onAmountChange(
        toPresetAmount(BN(balance).times(percentage).toFixed(), currency?.decimals),
      );
    },
    [balance, currency?.decimals, onAmountChange],
  );

  return (
    <div data-percentage-controls className="ml-auto flex items-center gap-1">
      {PERCENTAGE_BUTTONS.map((button) => (
        <Button unstyled
          type="button"
          disabled={maxDisabled}
          title={maxHint}
          data-percentage-button
          key={button.value}
          className="flex items-center justify-center rounded-lg px-2 text-xs font-medium transition-colors enabled:cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35"
          onClick={() => onPercentageClick(button.value)}
          aria-label={`Use ${button.value === 1 ? "Max (100%)" : button.label} of available balance`}
        >
          {button.value === 1 ? t("Max") : button.label}
        </Button>
      ))}
    </div>
  );
};

export function CurrencyCard({
  currency,
  onCurrencyChange,
  onAmountChange,
  disabled,
  side = "input",
  amount,
  usdValue,
  title,
  titleAction,
  footer,
  isLoading = false,
  usdLoading = isLoading,
  statusText,
  error,
}: Props) {
  const { isLoading: tokensLoading } = useCurrenciesQuery();

  return (
    <FormPanel data-currency-card className="group relative has-[[data-currency-footer]]:overflow-clip flex min-w-0 flex-col gap-2 bg-secondary/55 transition-colors focus-within:ring-1 focus-within:ring-primary/40">
      <div data-currency-card-header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <p className="text-sm font-medium text-muted-foreground">{title}</p>
          {titleAction}
        </div>
        {!disabled && side === "input" && onAmountChange && (
          <PercentageButtons onAmountChange={onAmountChange} currency={currency} />
        )}
      </div>
      <div
        data-currency-amount-row
        className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2"
      >
        <div className="relative min-w-0" aria-busy={isLoading}>
          <NumericInput
            error={error}
            aria-label={`${title ?? (disabled ? "To" : "From")} amount`}
            name={disabled || side === "output" ? "destination-amount" : "source-amount"}
            placeholder="0"
            disabled={disabled}
            decimalScale={currency?.decimals ?? 18}
            compactOnBlur={side !== "input"}
            value={amount}
            onChange={onAmountChange ?? (() => {})}
            className={`min-w-0 text-[30px] font-medium leading-none ${isLoading ? "text-transparent placeholder:text-transparent" : ""}`}
          />
          {isLoading && <Skeleton role="status" aria-label={`Loading ${title ?? "token"} amount…`} className="pointer-events-none absolute left-0 top-1/2 h-7 w-28 max-w-full -translate-y-1/2" />}
        </div>
        <CurrencySelector
          onCurrencyChange={(currency: Currency) =>
            onCurrencyChange(currency.address)
          }
          trigger={
            <TokenSelectorTrigger
              aria-label={`Select ${title ?? (disabled ? "destination" : "source")} token`}
              currency={currency}
              isLoading={tokensLoading}
              showChevron
              className="gap-1 border border-border/80 bg-card px-2 py-1.5 hover:bg-secondary/45"
              logoClassName="mr-1 size-7"
              symbolClassName="relative top-[-1px] flex-1 text-[14px] font-medium"
            />
          }
        />
      </div>
      <div data-currency-value-row className="flex min-w-0 items-center justify-between gap-2">
        {statusText ? (
          <p className="truncate text-sm font-medium text-muted-foreground">
            {statusText}
          </p>
        ) : (
          <USD value={usdValue} amount={amount} isLoading={usdLoading} />
        )}
        <Balance currency={currency} onAmountChange={side === "input" ? onAmountChange : undefined} />
      </div>
      {footer}
    </FormPanel>
  );
}
