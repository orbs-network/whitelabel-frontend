import { useDerivedSwap } from "@/lib/hooks/use-derived-swap";
import { useBestTradeSwapStore } from "@/lib/hooks/store";
import { SwapStatus } from "@/lib/types";
import { isNativeAddress } from "@/lib/spot/token-utils";
import { useBalance } from "@/lib/hooks/use-balances";
import BN from "bignumber.js";
import { useMemo } from "react";
import { useReviewApprovalLoading } from "@/lib/hooks/use-token-allowance";
import { useTranslations } from "@/lib/use-translations";
import { MIN_SWAP_VALUE_USD } from "@/lib/swap/quotes";

import { SubmitButtonBase, type SubmitButtonBaseProps } from "@/components/spot-submit-button";

export const SubmitSwapButton = ({
  onClick,
  isLoading,
  text,
  chainId,
  disabled,
  review = false,
}: SubmitButtonBaseProps & { review?: boolean }) => {
  const t = useTranslations();
  const {
    inputCurrency,
    outputCurrency,
    parsedInputAmount,
    parsedQuoteAmount,
    isLoadingTrade,
    noLiquidity,
    quoteError,
    trade,
    quoteUsd,
  } = useDerivedSwap();
  const wrappingSwap = useBestTradeSwapStore(({ status, review }) =>
    status === SwapStatus.LOADING && isNativeAddress(review?.inputCurrency.address),
  );
  const inputBalance = useBalance(inputCurrency);
  const inputTokenBalance = inputBalance.wei;
  const priceUnavailable = quoteUsd.inputAmountUsd === undefined;
  const belowMinimum = quoteUsd.inputAmountUsd !== undefined && BN(quoteUsd.inputAmountUsd).lt(MIN_SWAP_VALUE_USD);

  const insufficientBalance = useMemo(() => {
    return BN(inputTokenBalance ?? "0").lt(parsedInputAmount ?? "0");
  }, [inputTokenBalance, parsedInputAmount]);
  const enterAmount = !BN(parsedQuoteAmount).isFinite() || BN(parsedQuoteAmount).lte(0)

  const _disabled =
    disabled ||
    !inputCurrency ||
    !outputCurrency ||
    isLoading ||
    insufficientBalance ||
    inputBalance.isUnavailable ||
    isLoadingTrade ||
    !!quoteError ||
    !trade ||
    priceUnavailable ||
    belowMinimum ||
    enterAmount ||
    noLiquidity;

  const checkingApproval = useReviewApprovalLoading(review && !_disabled ? inputCurrency?.address : undefined);

  const _text = useMemo(() => {
    if (enterAmount) {
      return t("enterAmount");
    }
    if (isLoadingTrade) {
      return t("fetchingQuote");
    }
    if (inputBalance.isUnavailable) return t("Balance unavailable");
    if (insufficientBalance && !wrappingSwap) {
      return t("insufficientFunds");
    }
    if (quoteError) return t("Quote unavailable");
    if (priceUnavailable) return t("USD value unavailable");
    if (belowMinimum) return t("Minimum swap is ${value}", { value: MIN_SWAP_VALUE_USD });
    if(noLiquidity) {
      return t("noLiquidity");
    }
    return text;
  }, [
    enterAmount,
    inputBalance.isUnavailable,
    insufficientBalance,
    wrappingSwap,
    text,
    t,
    isLoadingTrade,
    noLiquidity,
    quoteError,
    priceUnavailable,
    belowMinimum,
  ]);

  return (
    <SubmitButtonBase
      onClick={onClick}
      isLoading={checkingApproval || (isLoading && !noLiquidity)}
      disabled={_disabled}
      text={_text}
      chainId={chainId}
    />
  );
};
