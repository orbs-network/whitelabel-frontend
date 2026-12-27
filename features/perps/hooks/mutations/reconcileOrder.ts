import type { RequestStatusResponse } from "@/features/perps/api/orders";

/** How long a 202 RECONCILING order is followed before the UI stops waiting. */
export const RECONCILE_TIMEOUT_MS = 60_000;
export const RECONCILE_POLL_INTERVAL_MS = 1_500;

export type ReconciledOrderOutcome =
  /** The request was recorded as done. `filled` says it is a fill, not a resting order. */
  | { kind: "success"; filled: boolean; quantity?: string; price?: string }
  /** The request was recorded as refused or failed. */
  | { kind: "failed"; reason?: string }
  /** No terminal record within the deadline. The order may still fill. */
  | { kind: "timeout" };

export interface ReconcileOrderDeps {
  /** The recorded request, or null while there is no record yet. */
  fetchStatus: () => Promise<RequestStatusResponse | null>;
  timeoutMs?: number;
  pollIntervalMs?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

const defaultSleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/** What one request-status read says about a reconciling order. */
export function classifyRequestStatus(
  status: RequestStatusResponse | null,
): ReconciledOrderOutcome | null {
  if (!status) return null;
  const value = status.status?.toUpperCase();
  if (!value || value === "PENDING") return null;
  if (value === "SUCCESS") {
    return {
      kind: "success",
      filled: status.operationType === "FILL_ORDER",
      quantity: status.quantity,
      price: status.price,
    };
  }
  return { kind: "failed", reason: status.rejectReason?.trim() || undefined };
}

/**
 * Poll the request status until it is terminal. A missing record, a pending
 * record and a failed read all mean "not known yet": only a recorded outcome
 * ends the wait before the deadline.
 */
export async function waitForReconciledOrder(
  deps: ReconcileOrderDeps,
): Promise<ReconciledOrderOutcome> {
  const now = deps.now ?? Date.now;
  const sleep = deps.sleep ?? defaultSleep;
  const deadline = now() + (deps.timeoutMs ?? RECONCILE_TIMEOUT_MS);
  for (;;) {
    try {
      const outcome = classifyRequestStatus(await deps.fetchStatus());
      if (outcome) return outcome;
    } catch {
      // A failed read proves nothing; keep polling until the deadline.
    }
    if (now() >= deadline) return { kind: "timeout" };
    await sleep(deps.pollIntervalMs ?? RECONCILE_POLL_INTERVAL_MS);
  }
}

export class UnconfirmedOrderError extends Error {}
