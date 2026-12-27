import BN from "perps-bignumber";
import type { SystemConfig } from "@/features/perps/api/tee";
import { PRICE_SCALE } from "@/features/perps/config/constants";
import {
  calculateAvailableBalance,
  calculatePositionNotional,
  calculatePositionUnrealizedPnL,
  calculateTotalInitialMargin,
  calculateTotalUnrealizedPnL,
  resolvePositionLeverage,
  resolvePositionPrice,
} from "@/features/perps/lib/margin";
import { getDisplaySymbol } from "@/features/perps/lib/utils";
import type { CreateOrderInput } from "@/features/perps/hooks/mutations/useSubmitOrder";
import { marketIDFromPosition } from "@/features/perps/utils/venueMarkets";
import type { Order, OrderResponse, Position, PriceData } from "@/features/perps/types";
import { fromScaledQuantity } from "@/features/perps/utils/formatting";
import { calculateEstimatedOrderReserve } from "@/features/perps/utils/orderSizing";

export interface ReversePositionPreflightInput {
  position: Position;
  positions: Position[];
  pendingOrders: Order[];
  prices: Record<string, PriceData>;
  balance: bigint;
  leveragePreferences?: Record<string, number>;
  teeConfig?: SystemConfig;
  feeRateBps: number;
}

export interface ReversePositionPreflight {
  canReverse: boolean;
  reason?: string;
  postCloseAvailable: bigint;
  openingReserve: bigint;
  closeFee: bigint;
  postCloseBalance: bigint;
}

function absBigInt(value: bigint) {
  return value >= 0n ? value : -value;
}

function applyBps(value: bigint, bps: number) {
  return (value * BigInt(Math.trunc(bps))) / 10_000n;
}

function displayAmountToScaledCeil(value: BN) {
  if (!value.isFinite() || value.lte(0)) return 0n;
  return BigInt(
    value
      .multipliedBy(PRICE_SCALE.toString())
      .decimalPlaces(0, BN.ROUND_CEIL)
      .toFixed(0),
  );
}

function getSymbolConfig(teeConfig: SystemConfig | undefined, symbol: string) {
  const base = getDisplaySymbol(symbol);
  return teeConfig?.symbolConfigs[symbol] ?? teeConfig?.symbolConfigs[base];
}

/**
 * Whether two positions are on the same market. A venue-qualified position
 * matches only the same venue and canonical symbol; positions on the other
 * venue are independent. Legacy (venue-less) positions match by symbol.
 */
export function isSamePositionMarket(candidate: Position, position: Position) {
  if (position.venue || candidate.venue) {
    return (
      candidate.venue === position.venue && candidate.symbol === position.symbol
    );
  }
  return getDisplaySymbol(candidate.symbol) === getDisplaySymbol(position.symbol);
}

export function buildReversePositionOrders(
  position: Position,
): { closeInput: CreateOrderInput; openInput: CreateOrderInput } | null {
  if (position.quantity === 0n) return null;

  const quantity = absBigInt(position.quantity);
  const side: CreateOrderInput["side"] =
    position.quantity > 0n ? "SELL" : "BUY";
  const baseInput = {
    symbol: position.symbol,
    market: marketIDFromPosition(position),
    orderType: "MARKET" as const,
    side,
    quantity,
    timeInForce: "GTC" as const,
  };

  return {
    closeInput: {
      ...baseInput,
      closePosition: true,
    },
    openInput: {
      ...baseInput,
      reduceOnly: false,
      closePosition: false,
    },
  };
}

export function evaluateReversePositionPreflight({
  position,
  positions,
  pendingOrders,
  prices,
  balance,
  leveragePreferences,
  teeConfig,
  feeRateBps,
}: ReversePositionPreflightInput): ReversePositionPreflight {
  const emptyResult = {
    canReverse: false,
    postCloseAvailable: 0n,
    openingReserve: 0n,
    closeFee: 0n,
    postCloseBalance: balance,
  };

  if (position.quantity === 0n) {
    return { ...emptyResult, reason: "Position size is unavailable" };
  }

  const markPrice = resolvePositionPrice(prices, position.symbol, position.venue);
  if (!markPrice || markPrice <= 0) {
    return { ...emptyResult, reason: "Latest mark price unavailable" };
  }

  const symbolConfig = getSymbolConfig(teeConfig, position.symbol);
  const leverage = resolvePositionLeverage(
    position.symbol,
    leveragePreferences,
    position.leverage,
    teeConfig,
    position.venue,
  );
  if (leverage <= 0) {
    return { ...emptyResult, reason: "Position leverage is unavailable" };
  }

  const closePnl = calculatePositionUnrealizedPnL(position, markPrice);
  const positionNotional = calculatePositionNotional(position, markPrice);
  const closeFee = applyBps(positionNotional, feeRateBps);
  const postCloseBalance = balance + closePnl - closeFee;
  // Only the position being reversed goes away. A position on the same
  // symbol on the other venue is an independent exposure and keeps its
  // margin and PnL, exactly as the normal order preview counts it.
  const remainingPositions = positions.filter(
    (item) => !isSamePositionMarket(item, position),
  );
  const remainingUnrealizedPnl = calculateTotalUnrealizedPnL(
    remainingPositions,
    prices,
  );
  const remainingInitialMargin = calculateTotalInitialMargin(
    remainingPositions,
    pendingOrders,
    prices,
    leveragePreferences,
    teeConfig,
    feeRateBps,
  );
  const postCloseAvailable = calculateAvailableBalance(
    postCloseBalance,
    remainingUnrealizedPnl,
    remainingInitialMargin,
  );

  const displayQuantity = BN(fromScaledQuantity(absBigInt(position.quantity)));
  const openingNotional = displayQuantity.multipliedBy(markPrice);
  const openingReserve = displayAmountToScaledCeil(
    calculateEstimatedOrderReserve(openingNotional, markPrice, leverage, {
      feeRateBps,
      orderType: "MARKET",
      side: position.quantity > 0n ? "SELL" : "BUY",
      markPrice,
      mmBrackets: symbolConfig?.mmBrackets,
      stepSize: symbolConfig?.stepSize,
    }),
  );

  if (postCloseAvailable < openingReserve) {
    return {
      canReverse: false,
      reason: "Insufficient available balance after close to open the reverse position",
      postCloseAvailable,
      openingReserve,
      closeFee,
      postCloseBalance,
    };
  }

  return {
    canReverse: true,
    postCloseAvailable,
    openingReserve,
    closeFee,
    postCloseBalance,
  };
}

// ---------------------------------------------------------------------------
// Reverse execution: close, confirm the close, then open, then confirm the open.
// ---------------------------------------------------------------------------

/** How long a 202 RECONCILING leg may take to show up in the user state. */
export const REVERSE_CONFIRM_TIMEOUT_MS = 30_000;
export const REVERSE_CONFIRM_POLL_INTERVAL_MS = 1_000;

export type ReverseStage = "close" | "open";

/** A reverse that stopped. `stage` says which leg was not confirmed. */
export class ReversePositionError extends Error {
  readonly stage: ReverseStage;
  readonly reason: string;
  readonly cause?: unknown;

  constructor(stage: ReverseStage, reason: string, cause?: unknown) {
    super(reason);
    this.name = "ReversePositionError";
    this.stage = stage;
    this.reason = reason;
    this.cause = cause;
  }
}

function sign(value: bigint) {
  return value > 0n ? 1 : value < 0n ? -1 : 0;
}

/** What one user-state snapshot says about a pending reverse leg. */
export type LegObservation =
  | { kind: "pending" }
  | { kind: "filled" }
  | { kind: "partial" }
  | { kind: "conflict"; reason: string };

function marketQuantity(positions: Position[], position: Position) {
  return positions
    .filter((item) => isSamePositionMarket(item, position))
    .reduce((total, item) => total + item.quantity, 0n);
}

/**
 * The close is confirmed only when the reversed market is flat: the close
 * removed the whole position. A same-side remainder keeps waiting. A position
 * on the opposite side did not come from this close (a reduce-only close
 * cannot flip it), so it is a conflict: the reverse stops and no open is sent.
 */
export function observeReverseClose(
  positions: Position[],
  position: Position,
): LegObservation {
  const quantity = marketQuantity(positions, position);
  if (quantity === 0n) return { kind: "filled" };
  if (sign(quantity) === sign(position.quantity)) return { kind: "pending" };
  return {
    kind: "conflict",
    reason: "The position changed while the close was pending",
  };
}

/**
 * The open is filled when the opposite-side quantity reaches the requested
 * quantity, partial when some but not all of it is there, pending otherwise.
 */
export function observeReverseOpen(
  positions: Position[],
  position: Position,
  requested: bigint,
): LegObservation {
  const quantity = marketQuantity(positions, position);
  if (sign(quantity) !== -sign(position.quantity)) return { kind: "pending" };
  return absBigInt(quantity) >= requested ? { kind: "filled" } : { kind: "partial" };
}

export interface ReverseExecutionDeps {
  submitOrder: (input: CreateOrderInput) => Promise<OrderResponse>;
  /** Fresh user positions (a refetch of the user state, not a cached read). */
  fetchPositions: () => Promise<Position[] | undefined>;
  /** Translated reason for a failed submit (the API's public message). */
  failureReason: (error: unknown) => string;
  t: (value: string) => string;
  /** Called when a leg returned 202 and the UI waits for its fill. */
  onWaiting?: (stage: ReverseStage) => void;
  timeoutMs?: number;
  pollIntervalMs?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

export interface ReverseExecutionResult {
  response: OrderResponse;
  /** The opening order filled only partly (the position is smaller). */
  partialOpen: boolean;
}

const defaultSleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

type WaitResult =
  | { kind: "filled" }
  | { kind: "partial" }
  | { kind: "conflict"; reason: string }
  | { kind: "timeout" };

/**
 * Poll the user state until a snapshot settles the leg. A partial snapshot
 * settles as partial only when the next read shows the same quantity (or the
 * deadline passes), so a fill that is still being committed is not cut short.
 */
async function waitForLeg(
  observe: (positions: Position[]) => LegObservation,
  quantityOf: (positions: Position[]) => bigint,
  deps: ReverseExecutionDeps,
): Promise<WaitResult> {
  const now = deps.now ?? Date.now;
  const sleep = deps.sleep ?? defaultSleep;
  const deadline = now() + (deps.timeoutMs ?? REVERSE_CONFIRM_TIMEOUT_MS);
  let lastPartial: bigint | undefined;
  for (;;) {
    let positions: Position[] | undefined;
    try {
      positions = await deps.fetchPositions();
    } catch (error) {
      // A failed read proves nothing; keep polling until the deadline.
      console.error(error);
    }
    if (positions) {
      const observation = observe(positions);
      if (observation.kind === "filled" || observation.kind === "conflict") {
        return observation;
      }
      if (observation.kind === "partial") {
        const quantity = quantityOf(positions);
        if (lastPartial === quantity) return { kind: "partial" };
        lastPartial = quantity;
      } else {
        lastPartial = undefined;
      }
    }
    if (now() >= deadline) {
      return lastPartial !== undefined ? { kind: "partial" } : { kind: "timeout" };
    }
    await sleep(deps.pollIntervalMs ?? REVERSE_CONFIRM_POLL_INTERVAL_MS);
  }
}

type LegOutcome =
  | { confirmed: true; partial: boolean }
  | { confirmed: false; reason: string };

async function confirmLeg(
  stage: ReverseStage,
  response: OrderResponse,
  observe: (positions: Position[]) => LegObservation,
  quantityOf: (positions: Position[]) => bigint,
  deps: ReverseExecutionDeps,
): Promise<LegOutcome> {
  const { t } = deps;
  switch (response.status) {
    case "FILLED":
      return { confirmed: true, partial: false };
    case "REJECTED":
    case "CANCELED":
    case "EXPIRED":
      return { confirmed: false, reason: t("The order was not filled") };
    case "PARTIALLY_FILLED":
      // A partial close leaves part of the old position; opening the full
      // reverse size would over-expose the user. A partial open is still an
      // open position on the new side, reported as such.
      return stage === "close"
        ? { confirmed: false, reason: t("The order was only partially filled") }
        : { confirmed: true, partial: true };
    default: {
      // RECONCILING (202) or a status that does not prove a fill: wait for the
      // committed user state to show the leg, the same state single orders
      // reconcile against.
      deps.onWaiting?.(stage);
      const result = await waitForLeg(observe, quantityOf, deps);
      switch (result.kind) {
        case "filled":
          return { confirmed: true, partial: false };
        case "partial":
          // Only the open observes "partial"; a close never settles as partial.
          return { confirmed: true, partial: true };
        case "conflict":
          return { confirmed: false, reason: t(result.reason) };
        default:
          return { confirmed: false, reason: t("Fill not confirmed in time") };
      }
    }
  }
}

/**
 * Reverse a position: send the close, wait until the close is confirmed
 * filled (the reversed market is flat), and only then send the opening order
 * and wait for it (the opposite quantity, compared with the requested size). Throws a
 * ReversePositionError naming the leg that was not confirmed; the opening
 * order is never sent unless the close is confirmed.
 */
export async function executeReversePosition(
  position: Position,
  orders: { closeInput: CreateOrderInput; openInput: CreateOrderInput },
  deps: ReverseExecutionDeps,
): Promise<ReverseExecutionResult> {
  let closeResponse: OrderResponse;
  try {
    closeResponse = await deps.submitOrder(orders.closeInput);
  } catch (error) {
    throw new ReversePositionError("close", deps.failureReason(error), error);
  }
  const close = await confirmLeg(
    "close",
    closeResponse,
    (positions) => observeReverseClose(positions, position),
    (positions) => marketQuantity(positions, position),
    deps,
  );
  if (!close.confirmed) {
    throw new ReversePositionError("close", close.reason);
  }

  let openResponse: OrderResponse;
  try {
    openResponse = await deps.submitOrder(orders.openInput);
  } catch (error) {
    throw new ReversePositionError("open", deps.failureReason(error), error);
  }
  const open = await confirmLeg(
    "open",
    openResponse,
    (positions) => observeReverseOpen(positions, position, orders.openInput.quantity),
    (positions) => marketQuantity(positions, position),
    deps,
  );
  if (!open.confirmed) {
    throw new ReversePositionError("open", open.reason);
  }
  return { response: openResponse, partialOpen: open.partial };
}
