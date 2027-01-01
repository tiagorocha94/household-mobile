import type { MovementDetail } from './movement-detail.ts';

/** Whether a category is money coming in or going out. */
export type Direction = 'income' | 'expense';

/** The part of a category the pure logic needs. */
export interface CategoryRef {
  name: string;
  direction: Direction;
}

/** One recorded movement. The person is not part of it: it is applied on export. */
export interface Movement {
  id: number;
  /** A real calendar day as `YYYY-MM-DD`. */
  date: string;
  category: string;
  /** Integer cents, greater than zero. */
  amountCents: number;
  note: string | null;
  /**
   * The recurring movement that created it, kept on the phone and never sent.
   * Missing for a movement typed by hand, and once its recurring movement is deleted.
   */
  recurringId?: number;
  /** Where the money went, when the person said (movement-detail.ts). Sent with the movement. */
  detail?: MovementDetail;
  /** Up to 3 tags (tags.ts), lower case and in alphabetical order. Missing means none. */
  tags?: string[];
}

/** A movement that repeats every month or every year (docs/design/cashflow.md, "Recurring movements"). */
export interface Recurring {
  id: number;
  category: string;
  /**
   * Integer cents, greater than zero. Missing (null) only when `auto` is off: the
   * amount is then typed each time the movement is confirmed.
   */
  amountCents: number | null;
  note: string | null;
  frequency: 'monthly' | 'yearly';
  /** The first date; its day (and month, for yearly) is the one every date follows. */
  startDate: string;
  /** The date the next movement is created for; never before the last one created. */
  nextDue: string;
  /** The last date a movement can be for, or null for no end. */
  endDate: string | null;
  /** Off pauses it: nothing is created or asked for until it is on again. */
  active: boolean;
  /**
   * On: the movement is created on its date. Off: a pending movement is made
   * instead, for the person to confirm (or skip).
   */
  auto: boolean;
  /** Where the money goes, as far as it is known beforehand; never has a value now. */
  detail?: MovementDetail;
  /** The tags each movement it creates starts with (up to 3); missing means none. */
  tags?: string[];
}

/**
 * A date of a recurring movement that is waiting for the person to confirm it
 * (the recurring movement is not automatic). It is not a movement yet: it is
 * not in any total and is never sent. Its values are the recurring movement's.
 */
export interface Pending {
  id: number;
  recurringId: number;
  /** The date it was due; the date a confirmed movement starts with. */
  dueDate: string;
  category: string;
  /** The suggested amount, or null when the recurring movement has none. */
  amountCents: number | null;
  note: string | null;
}
