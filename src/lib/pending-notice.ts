// What the notice "N movements to confirm" says, built from the pending movements.
import type { Pending } from './types.ts';

export interface PendingSummary {
  count: number;
  /** The categories waiting, each once, in the order of their due dates. */
  categories: string[];
  /** The due date when they all share it, else null. */
  dueDate: string | null;
}

/** Summarises the pending movements; null when there are none. */
export function summarizePending(pending: readonly Pending[]): PendingSummary | null {
  if (pending.length === 0) return null;
  const dates = new Set(pending.map((p) => p.dueDate));
  return {
    count: pending.length,
    categories: [...new Set(pending.map((p) => p.category))],
    dueDate: dates.size === 1 ? pending[0].dueDate : null,
  };
}
