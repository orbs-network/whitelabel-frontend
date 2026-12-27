import { failureReason } from "../lib/failureReason";
// Only the API's public error message belongs in the order UI. Never surface
// response bodies, request headers, signatures or internal error details.
export function orderFailureReason(error: unknown, t: (value: string) => string): string {
  const value = error as {
    code?: string;
    message?: string;
    response?: { data?: { error?: unknown } };
  } | null;
  const publicMessage = value?.response?.data?.error;
  if (typeof publicMessage === "string" && failureReason(publicMessage)) return failureReason(publicMessage)!;
  if (value?.code === "ECONNABORTED" || value?.code === "ETIMEDOUT") {
    return t("The order request timed out. Its status is unknown. Check Order History before submitting another order.");
  }
  if (value?.code === "ERR_NETWORK") {
    return t("Connection lost while submitting the order. Check Order History after reconnecting before submitting another order.");
  }
  return failureReason(error) ?? t("The order could not be confirmed. Check Order History before submitting another order.");
}
