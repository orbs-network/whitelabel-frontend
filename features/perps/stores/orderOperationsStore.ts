import { create } from "zustand";

interface OrderOperationsState {
  pendingOrderReplacementCount: number;
  beginOrderReplacement: () => void;
  endOrderReplacement: () => void;
}

export const useOrderOperationsStore = create<OrderOperationsState>((set) => ({
  pendingOrderReplacementCount: 0,
  beginOrderReplacement: () => set((state) => ({
    pendingOrderReplacementCount: state.pendingOrderReplacementCount + 1,
  })),
  endOrderReplacement: () => set((state) => ({
    pendingOrderReplacementCount: Math.max(0, state.pendingOrderReplacementCount - 1),
  })),
}));

let confirmations: { key: string; expiresAt: number }[] = [];

export function recordLocalFill(key: string) {
  const now = Date.now();
  confirmations = confirmations.filter((item) => item.expiresAt > now);
  confirmations.push({ key, expiresAt: now + 30_000 });
}

export function consumeLocalFill(key: string) {
  const index = confirmations.findIndex((item) => item.key === key && item.expiresAt > Date.now());
  if (index < 0) return false;
  confirmations.splice(index, 1);
  return true;
}

export function resetOrderOperations() {
  confirmations = [];
  useOrderOperationsStore.setState({ pendingOrderReplacementCount: 0 });
}
