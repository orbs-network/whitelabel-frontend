import type { Venue } from "@/features/perps/types";

export interface SavingsStreak {
  intent: string;
  // Identifies one pair of venue books; repeats of the same pair are not new updates.
  sample: string | null;
  // The venue that saves money, or null when the current venue is already best.
  winner: Venue | null;
  count: number;
}

export function initialSavingsStreak(intent: string): SavingsStreak {
  return { intent, sample: null, winner: null, count: 0 };
}

// A saving is shown only after the same venue wins two different book updates
// in a row for the same order. A changed order, missing data or a different
// winner starts again, so an old amount is never kept on screen.
export function observeSavingsWinner(previous: SavingsStreak, intent: string, sample: string | null, winner: Venue | null): SavingsStreak {
  if (previous.intent !== intent) {
    return sample === null ? initialSavingsStreak(intent) : { intent, sample, winner, count: 1 };
  }
  if (sample === null) return previous.count === 0 ? previous : initialSavingsStreak(intent);
  if (sample === previous.sample) return previous;
  const count = previous.count > 0 && previous.winner === winner ? previous.count + 1 : 1;
  return { intent, sample, winner, count };
}

export const SAVINGS_CONFIRMATIONS = 2;
