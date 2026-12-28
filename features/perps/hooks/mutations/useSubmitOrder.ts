import { useMarkets } from "../useMarkets";
import { adjustmentMessage, getMarketAdjustment, isOrderBlockedByAdjustment } from "../../lib/symbolAdjustment";
import { QUANTITY_SCALE, resolveCurrentPartnerChainKey } from "../../config/constants";
import { waitForReconciledOrder, UnconfirmedOrderError } from "./reconcileOrder";
import { useCurrentPartnerChainKey } from "../useCurrentPartnerChain";
import { recordLocalFill } from "../../stores/orderOperationsStore";
import { fillKey } from "../../lib/accountPolling";
import { getRequestStatus } from "../../api/orders";
import { useAffiliateGate } from "../useAffiliateGate";
import { useMultiVenueCapabilities } from "../useMultiVenueCapabilities";
import { createOrder, createOrderV2 } from "../../api/orders";
import { generateClientOrderId, generateRequestId } from "../../api/client";
import { useAuthStore } from "../../stores/authStore";
import { useAuthSession } from "../useAuthSession";
import { signOrder, signOrderV2, signBracketOrder, signBracketOrderV2, signCancel, signCancelOrderV2 } from "../../utils/signing";
import type { MarketID, OrderResponse, OrderResponseV2, OrderType, OrderSide, TimeInForce } from "../../types";
import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "@/features/perps/hooks/useSafeTranslation";

import {
  domainPriceToDecimal,
  domainPriceToLegacyPrice,
} from "@/features/perps/utils/formatting";
import BN from "perps-bignumber";
import { orderFailureReason } from "@/features/perps/utils/orderFailureReason";

import { useActiveAddress } from "@/features/perps/hooks/useActiveAddress";
import { useSupportedChainId } from "@/features/perps/hooks/useSupportedChainId";

// All prices are exact backend/TEE PriceScale (1e18) bigints.
export interface CreateOrderInput {
  symbol: string;
  market?: MarketID;
  orderType: OrderType;
  side: OrderSide;
  quantity: bigint;
  price?: bigint;
  stopPrice?: bigint;
  reduceOnly?: boolean;
  closePosition?: boolean;
  timeInForce?: TimeInForce;
  skipRiskEngine?: boolean;
  bracket?: BracketOrderInput;
  replacement?: OrderReplacementInput;
}

function normalizeOrderV2Response(
  response: Awaited<ReturnType<typeof createOrderV2>>,
  input: CreateOrderInput,
  timestamp: number,
): OrderResponse {
  const prices = buildOrderPriceParams(input);
  // A terminal IOC can leave part of the requested size unfilled.
  const filled = new BN(response.cumulativeQuantity ?? "0").times(QUANTITY_SCALE.toString());
  const hasFill = filled.isInteger() && filled.gt(0);
  const status = response.status || (
    response.terminal && response.outcome === "FULL" && filled.eq(input.quantity.toString())
      ? "FILLED"
      : response.terminal && response.outcome === "PARTIAL" && hasFill
        ? "PARTIALLY_FILLED"
        : "RECONCILING"
  );
  return {
    orderId: response.protocolOrderId ?? response.venueOrderId ?? response.clientOrderId,
    clientOrderId: response.clientOrderId,
    requestId: response.requestId,
    venue: response.venue,
    venueSymbol: response.venueSymbol,
    user: "",
    symbol: response.symbol,
    orderType: input.orderType,
    side: input.side,
    quantity: hasFill ? filled.toFixed(0) : input.quantity.toString(),
    price: prices.price ?? "0",
    stopPrice: prices.stopPrice ?? "0",
    priceDecimal: prices.priceDecimal,
    stopPriceDecimal: prices.stopPriceDecimal,
    reduceOnly: input.reduceOnly ?? false,
    closePosition: input.closePosition ?? false,
    timeInForce: input.timeInForce ?? "GTC",
    timestamp,
    status,
    stateRoot: response.stateRoot,
    sequenceNumber: response.sequenceNumber,
    entryPrice: response.averagePrice
      ? new BN(response.averagePrice).multipliedBy("1000000000000000000").toFixed(0)
      : undefined,
    fee: response.fee,
  };
}

/**
 * The venue answered 200 but did not take the order (`outcome: "REJECTED"`) or
 * filled nothing (`outcome: "ZERO"`). Nothing rests and nothing was filled, so
 * every caller must treat it as a failed order, exactly like a 4xx.
 */
export class OrderNotAcceptedError extends Error {
  readonly outcome: "REJECTED" | "ZERO";

  constructor(outcome: "REJECTED" | "ZERO", message: string) {
    super(message);
    this.name = "OrderNotAcceptedError";
    this.outcome = outcome;
  }
}

export function assertOrderV2Accepted(
  response: Pick<OrderResponseV2, "outcome"> & { error?: unknown; reason?: unknown },
  t: (value: string) => string,
) {
  if (response.outcome !== "REJECTED" && response.outcome !== "ZERO") return;
  // Prefer the backend's own public reason when it sends one.
  const reason = [response.error, response.reason].find(
    (value): value is string => typeof value === "string" && value.trim() !== "",
  );
  throw new OrderNotAcceptedError(
    response.outcome,
    reason ??
      t(
        response.outcome === "REJECTED"
          ? "The execution venue rejected the order. Nothing was filled. Check the order size and price, then try again."
          : "The order was not filled. Nothing was executed.",
      ),
  );
}

export interface OrderReplacementInput {
  /** Protocol order id of the order being replaced. */
  orderId: string;
  /**
   * The replaced order's own clientOrderId. This is NOT the protocol orderId;
   * the two differ in multi-venue mode, and the embedded cancel signature must
   * commit to this value or the backend cannot verify it. Required whenever the
   * replacement is submitted through the venue-qualified (v2) path.
   */
  clientOrderId?: string;
  /**
   * The replaced order's own market. Defaults to the new order's market, which
   * is only correct when the replacement stays on the same venue.
   */
  market?: MarketID;
}

export interface BracketOrderLegInput {
  orderType: OrderType;
  stopPrice: bigint;
  price?: bigint;
  timeInForce?: TimeInForce;
}

export interface BracketOrderInput {
  takeProfit?: BracketOrderLegInput;
  stopLoss?: BracketOrderLegInput;
}

/**
 * Request fields for one exact 1e18 price: the exact decimal string always,
 * plus the legacy 1e6 integer only when the price is representable at 1e6
 * (so an older backend still accepts every on-grid order). A missing or zero
 * price produces no fields.
 */
export function serializeOrderPrice(price?: bigint): {
  legacy?: string;
  decimal?: string;
} {
  if (!price || price <= 0n) return {};
  return {
    legacy: domainPriceToLegacyPrice(price),
    decimal: domainPriceToDecimal(price),
  };
}

function serializeBracketLeg(leg?: BracketOrderLegInput) {
  if (!leg) return undefined;
  const stopPrice = serializeOrderPrice(leg.stopPrice);
  const price = serializeOrderPrice(leg.price);
  return {
    orderType: leg.orderType,
    stopPrice: stopPrice.legacy,
    stopPriceDecimal: stopPrice.decimal,
    price: price.legacy,
    priceDecimal: price.decimal,
    timeInForce: leg.timeInForce ?? "GTC",
  };
}

/**
 * Top-level price fields of the order request. A zero/absent price keeps the
 * legacy "0" exactly as before and sends no decimal field.
 */
export function buildOrderPriceParams(input: Pick<CreateOrderInput, "price" | "stopPrice">) {
  const price = serializeOrderPrice(input.price);
  const stopPrice = serializeOrderPrice(input.stopPrice);
  return {
    price: price.decimal ? price.legacy : "0",
    priceDecimal: price.decimal,
    stopPrice: stopPrice.decimal ? stopPrice.legacy : "0",
    stopPriceDecimal: stopPrice.decimal,
  };
}

async function signInput(
  input: CreateOrderInput,
  sessionKey: `0x${string}`,
  address: `0x${string}`,
  chainId: number,
) {
  // The EIP-712 types sign every price as uint256 at 1e18, so the exact
  // domain prices are signed as they are.
  const price = input.price || 0n;
  const stopPrice = input.stopPrice || 0n;
  const timestamp = BigInt(Date.now());
  const timeInForce = input.timeInForce || "GTC";

  const takeProfit = input.bracket?.takeProfit;
  const stopLoss = input.bracket?.stopLoss;

  const bracketSignature = input.bracket
    ? await signBracketOrder({
        sessionKey,
        chainId,
        user: address,
        symbol: input.symbol,
        orderType: input.orderType,
        side: input.side,
        quantity: input.quantity,
        price,
        stopPrice,
        reduceOnly: input.reduceOnly || false,
        closePosition: input.closePosition || false,
        timeInForce,
        timestamp,
        takeProfitType: takeProfit?.orderType,
        takeProfitStopPrice: takeProfit?.stopPrice,
        takeProfitPrice: takeProfit?.price,
        stopLossType: stopLoss?.orderType,
        stopLossStopPrice: stopLoss?.stopPrice,
        stopLossPrice: stopLoss?.price,
      })
    : undefined;

  // Bracket orders use the bracket signature as the request authority.
  // If a backend strips the bracket, this signature no longer verifies as
  // a standalone Order signature.
  const signature =
    bracketSignature ??
    (await signOrder({
      sessionKey,
      chainId,
      user: address,
      symbol: input.symbol,
      orderType: input.orderType,
      side: input.side,
      quantity: input.quantity,
      price,
      stopPrice,
      reduceOnly: input.reduceOnly || false,
      closePosition: input.closePosition || false,
      timeInForce,
      timestamp,
    }));

  const replacement = input.replacement
    ? {
        orderId: input.replacement.orderId,
        timestamp: Number(timestamp),
        signature: await signCancel({
          sessionKey,
          chainId,
          user: address,
          orderId: BigInt(input.replacement.orderId),
          timestamp,
        }),
      }
    : undefined;

  return {
    signature,
    bracketSignature,
    timestamp,
    timeInForce,
    replacement,
  };
}

// The embedded replacement-cancel signature is verified against the replaced
// order's real identity. Signing the protocol orderId in the clientOrderId slot
// produces a signature the backend cannot verify, so fail closed instead.
function requireReplacedClientOrderId(replacement: OrderReplacementInput) {
  if (!replacement.clientOrderId) {
    throw new Error("Replaced order identity is incomplete");
  }
  return replacement.clientOrderId;
}

function buildBracketPayload(
  input: CreateOrderInput,
  bracketSignature: string,
) {
  if (!input.bracket || !bracketSignature) return undefined;
  return {
    takeProfit: serializeBracketLeg(input.bracket.takeProfit),
    stopLoss: serializeBracketLeg(input.bracket.stopLoss),
    bracketSignature,
  };
}

// The v2 wire carries every bracket price as the exact 1e18 integer that was
// signed; the legacy 1e6/decimal split above is v1-only.
function serializeBracketLegV2(leg?: BracketOrderLegInput) {
  if (!leg) return undefined;
  return {
    orderType: leg.orderType,
    stopPrice: leg.stopPrice.toString(),
    price: leg.price?.toString(),
    timeInForce: leg.timeInForce ?? "GTC",
  };
}

function buildBracketPayloadV2(
  input: CreateOrderInput,
  bracketSignature: string,
) {
  if (!input.bracket || !bracketSignature) return undefined;
  return {
    takeProfit: serializeBracketLegV2(input.bracket.takeProfit),
    stopLoss: serializeBracketLegV2(input.bracket.stopLoss),
    bracketSignature,
  };
}

export function getSubmitOrderErrorTitle(
  input: CreateOrderInput,
  t: (value: string) => string,
  error?: unknown,
) {
  if (error instanceof UnconfirmedOrderError) return t("Fill not confirmed yet");
  return t(input.closePosition ? "Close failed" : "Order failed");
}

export function getSubmitOrderErrorMessage(
  error: unknown,
  t: (value: string) => string,
) {
  return orderFailureReason(error, t);
}

export function useSubmitOrder() {
  const { t } = useTranslation();
  const address = useActiveAddress();
  const partnerChainKey = useCurrentPartnerChainKey();
  const capabilities = useMultiVenueCapabilities();
  const ensureAffiliate = useAffiliateGate();
  const { data: markets } = useMarkets();
  const sessionKey = useAuthSession().sessionKey;
  const chainId = useSupportedChainId();

  return useMutation({
    mutationFn: async ({
      input,
      validationFn,
      confirmViaPositions,
    }: {
      input: CreateOrderInput;
      confirmViaPositions?: boolean;
      validationFn?: () => Promise<void>;
    }) => {
      if (!address || !sessionKey) {
        throw new Error("Sign in required");
      }
      if (!chainId) {
        throw new Error(t("Wallet chain is still loading"));
      }

      if (capabilities.isError || !capabilities.isFetched ||
          capabilities.enabled !== Boolean(input.market)) {
        throw new Error(t("Trading availability could not be verified. Refresh and try again."));
      }
      const adjustment = getMarketAdjustment(markets, input.symbol);
      if (adjustment && isOrderBlockedByAdjustment(adjustment, !!(input.closePosition || input.reduceOnly))) {
        throw new Error(t(adjustmentMessage(adjustment)));
      }
      // Only orders that can open or increase exposure require a referral.
      if (!input.reduceOnly && !input.closePosition) await ensureAffiliate();

      if (validationFn) {
        await validationFn();
      }

      const isClose = input.closePosition || false;
      const serverRequestId = generateRequestId();

      // The user may have switched networks or ended the session during the referral lookup.
      const assertCurrentSession = () => {
        if (resolveCurrentPartnerChainKey() !== partnerChainKey) throw new Error(t("Wallet chain is still loading"));
        if (useAuthStore.getState().getSession(address, partnerChainKey)?.sessionKey !== sessionKey) {
          throw new Error(t("Sign in required"));
        }
      };
      assertCurrentSession();
      const send = async (): Promise<OrderResponse> => {
        if (input.market) {
          if (input.skipRiskEngine) {
            throw new Error("TEE risk validation cannot be skipped in multi-venue mode");
          }
          const timestamp = Date.now();
          const clientOrderId = generateClientOrderId();
          const timeInForce: TimeInForce =
            input.orderType === "MARKET"
              ? input.market.venue === "BINANCE"
                ? "FOK"
                : "IOC"
              : "GTC";
          // Prices are exact 1e18 domain values: the v2 EIP-712 types sign
          // them as uint256 at 1e18, and the v2 wire carries the same
          // integers, so nothing is rescaled here.
          const takeProfit = input.bracket?.takeProfit;
          const stopLoss = input.bracket?.stopLoss;
          const signedOrderParams = {
            sessionKey,
            chainId,
            user: address,
            clientOrderId,
            market: input.market,
            orderType: input.orderType,
            side: input.side,
            quantity: input.quantity,
            price: input.price ?? 0n,
            stopPrice: input.stopPrice ?? 0n,
            reduceOnly: input.reduceOnly ?? false,
            closePosition: input.closePosition ?? false,
            timeInForce,
            timestamp: BigInt(timestamp),
          };
          const signature = input.bracket
            ? await signBracketOrderV2({
                ...signedOrderParams,
                takeProfitType: takeProfit?.orderType,
                takeProfitStopPrice: takeProfit?.stopPrice,
                takeProfitPrice: takeProfit?.price,
                takeProfitTimeInForce: takeProfit?.timeInForce ?? (takeProfit ? "GTC" : undefined),
                stopLossType: stopLoss?.orderType,
                stopLossStopPrice: stopLoss?.stopPrice,
                stopLossPrice: stopLoss?.price,
                stopLossTimeInForce: stopLoss?.timeInForce ?? (stopLoss ? "GTC" : undefined),
              })
            : await signOrderV2(signedOrderParams);
          const replacement = input.replacement
            ? {
                orderId: input.replacement.orderId,
                timestamp,
                signature: await signCancelOrderV2({
                  sessionKey,
                  chainId,
                  user: address,
                  orderId: input.replacement.orderId,
                  clientOrderId: requireReplacedClientOrderId(input.replacement),
                  market: input.replacement.market ?? input.market,
                  timestamp: BigInt(timestamp),
                }),
              }
            : undefined;

          assertCurrentSession();
          const rawResponse = await createOrderV2({
            requestId: serverRequestId,
            order: {
              user: address,
              clientOrderId,
              market: input.market,
              orderType: input.orderType,
              side: input.side,
              quantity: input.quantity.toString(),
              price: (input.price ?? 0n).toString(),
              stopPrice: (input.stopPrice ?? 0n).toString(),
              reduceOnly: input.reduceOnly ?? false,
              closePosition: input.closePosition ?? false,
              timeInForce,
              timestamp,
              signature,
              bracket: input.bracket ? buildBracketPayloadV2(input, signature) : undefined,
              replacement,
            },
          });
          assertOrderV2Accepted(rawResponse, t);
          const response = normalizeOrderV2Response(
            rawResponse,
            { ...input, timeInForce },
            timestamp,
          );
          response.user = address;

          return response;
        }
        const {
          signature,
          bracketSignature,
          timestamp,
          timeInForce,
          replacement,
        } = await signInput(
          input,
          sessionKey,
          address,
          chainId,
        );

        assertCurrentSession();
        const response = await createOrder({
          requestId: serverRequestId,
          user: address,
          symbol: input.symbol,
          orderType: input.orderType,
          side: input.side,
          quantity: input.quantity.toString(),
          ...buildOrderPriceParams(input),
          reduceOnly: input.reduceOnly || false,
          closePosition: isClose,
          timeInForce,
          timestamp: Number(timestamp),
          signature,
          skipRiskEngine: input.skipRiskEngine,
          bracket: bracketSignature
            ? buildBracketPayload(input, bracketSignature)
            : undefined,
          replacement,
        });

        return response;
      };
      let response = await send();

      // A reverse observes both legs against committed positions instead.
      if (response.status === "RECONCILING" && !confirmViaPositions) {
        const requestId = response.requestId || serverRequestId;
        const outcome = await waitForReconciledOrder({
          fetchStatus: () => resolveCurrentPartnerChainKey() === partnerChainKey
            ? getRequestStatus(address, requestId) : Promise.resolve(null),
        });
        if (outcome.kind === "timeout") {
          throw new UnconfirmedOrderError(t("Check your positions and Order History before submitting another order."));
        }
        if (outcome.kind === "failed") throw new Error(outcome.reason || t("The order was not filled"));
        response = {
          ...response,
          status: outcome.filled ? "FILLED" : "NEW",
          entryPrice: outcome.price,
          quantity: outcome.quantity || input.quantity.toString(),
        };
      }
      if (response.status === "FILLED" && response.quantity && BigInt(response.quantity) < input.quantity) {
        response = { ...response, status: "PARTIALLY_FILLED" };
      }
      if (!confirmViaPositions && response.status === "PARTIALLY_FILLED" && (input.closePosition || input.reduceOnly)) {
        throw new Error(t("The order was only partially filled"));
      }
      if (!confirmViaPositions && input.orderType === "MARKET" && response.status === "NEW") {
        throw new UnconfirmedOrderError(t("Check your positions and Order History before submitting another order."));
      }
      if (["REJECTED", "CANCELED", "EXPIRED"].includes(response.status)) {
        throw new Error(t("The order was not filled"));
      }
      if (response.status === "FILLED") {
        recordLocalFill(fillKey(`${partnerChainKey}:${address}`, {
          symbol: input.symbol,
          venue: input.market?.venue,
          venueSymbol: input.market?.venueSymbol,
          side: input.side,
          quantity: response.quantity || input.quantity.toString(),
        }));
      }
      return response;
    },
  });
}
