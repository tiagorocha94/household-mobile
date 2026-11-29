// What the "In my account" figure in the top bar says about how old it is. The figure itself comes
// from the server (balance-load.ts); this turns its read time into a short wording and adds what
// still waits to be sent.
import type { Direction } from './types.ts';

export type BalanceAge = { kind: 'today' } | { kind: 'yesterday' } | { kind: 'days'; days: number };

const DAY_MS = 24 * 60 * 60 * 1000;

/** The calendar day of a time on this phone, as a number of days (so a day change counts). */
function dayNumber(d: Date): number {
  return Math.floor((d.getTime() - d.getTimezoneOffset() * 60 * 1000) / DAY_MS);
}

/**
 * How many calendar days ago the figure was read. Read today, in the future or at a time that is
 * not a time all count as today: only a figure that is clearly old says so.
 */
export function balanceAge(readAt: string, now: Date): BalanceAge {
  const at = new Date(readAt);
  if (Number.isNaN(at.getTime())) return { kind: 'today' };
  const days = dayNumber(now) - dayNumber(at);
  if (days <= 0) return { kind: 'today' };
  if (days === 1) return { kind: 'yesterday' };
  return { kind: 'days', days };
}

/** What the movements still waiting to be sent do to the account balance. */
export interface UnsentEffect {
  /** How many new movements are added to the figure (those dated up to the balance's month). */
  unsent: number;
  /** Their sum: incomes up, expenses down. */
  netCents: number;
  /** True when an edit or a delete of a movement the server has is waiting: not counted. */
  differs: boolean;
}

export const NOTHING_UNSENT: UnsentEffect = { unsent: 0, netCents: 0, differs: false };

/** The movements the phone knows the server has not got, as a figure to add. */
export interface UnsentMovement {
  date: string;
  category: string;
  amountCents: number;
}

const signed = (direction: Direction | undefined, cents: number): number =>
  direction === 'income' ? cents : direction === 'expense' ? -cents : 0;

/**
 * Works out what waits to be sent. The figure is the cash at the end of `month`, so only movements
 * dated up to that month change it. `waiting` is how many operations wait in all: more than the new
 * movements means edits or deletes of movements the server already has, whose effect the phone
 * cannot know (it keeps no old amount), so the figure may differ until the next reading.
 */
export function unsentEffect(
  newMovements: readonly UnsentMovement[],
  waiting: number,
  month: string,
  directionOf: (category: string) => Direction | undefined,
): UnsentEffect {
  let unsent = 0;
  let netCents = 0;
  for (const m of newMovements) {
    if (m.date.slice(0, 7) > month) continue;
    unsent += 1;
    netCents += signed(directionOf(m.category), m.amountCents);
  }
  return { unsent, netCents, differs: waiting > newMovements.length };
}

/** A movement as far as the balance is concerned. */
export interface BalanceMovement {
  direction: Direction;
  amountCents: number;
  date: string;
}

/**
 * The balance once a movement is saved: the figure shown, plus the movement. When editing, what
 * the saved movement already did is taken off first. A movement dated after the balance's month
 * changes nothing.
 */
export function balanceAfter(
  figureCents: number,
  month: string,
  next: BalanceMovement,
  saved: BalanceMovement | null,
): number {
  const effect = (m: BalanceMovement) =>
    m.date.slice(0, 7) > month ? 0 : signed(m.direction, m.amountCents);
  return figureCents + effect(next) - (saved ? effect(saved) : 0);
}
