import type { MovementDetail } from '../movement-detail.ts';
import type { Frequency } from '../recurring.ts';
import type { Movement, Pending, Recurring } from '../types.ts';

/** What a person enters for a movement; the id and timestamps are the storage's. */
export interface NewMovement {
  date: string;
  category: string;
  amountCents: number;
  note: string | null;
  /** Where the money went; missing says nothing about it. */
  detail?: MovementDetail;
  /** Up to 3 tags; missing or empty means none. Cleaned and sorted when stored. */
  tags?: string[];
}

/** A movement and the instant it was first saved. */
export interface SavedMovement {
  movement: Movement;
  savedAt: string;
}

/** What a person enters for a recurring movement; the id, `nextDue` and timestamps are the storage's. */
export interface NewRecurring {
  category: string;
  /** Greater than zero; null is allowed only when `auto` is off. */
  amountCents: number | null;
  note: string | null;
  frequency: Frequency;
  /** The first date; it sets the day (and month, for yearly) of every date. */
  startDate: string;
  /** The last date a movement can be for (not before `startDate`), or null for no end. */
  endDate: string | null;
  /** Off pauses it. */
  active: boolean;
  /** Off makes a pending movement to confirm instead of creating the movement. */
  auto: boolean;
  /** Where the money goes, as far as it is known beforehand; its values now are not kept. */
  detail?: MovementDetail;
  /** The tags each movement it creates starts with; missing or empty means none. */
  tags?: string[];
}

/** The part of a movement that is sent to the server. */
export interface SyncMovementData {
  date: string;
  category: string;
  amountCents: number;
  note: string | null;
  /** Where the money went, when the person said; missing leaves what the server has. */
  detail?: MovementDetail | null;
  /** The movement's tags; missing means none. Sent only to a server that lists `tags` as a feature. */
  tags?: string[];
}

/**
 * One thing still to tell the server (see docs/design/sync.md, "Sync to
 * household-webapp"). There is at most one per movement: editing a movement twice
 * before a send sends only its latest values. `version` goes up with every
 * change, so an acknowledgement of an older version leaves the newer change
 * queued.
 */
export interface PendingOperation {
  syncId: string;
  op: 'upsert' | 'delete';
  version: number;
  /** `attention` means the server refused it; editing the movement queues it again. */
  status: 'pending' | 'attention';
  /** Why the server refused it, for `attention`. */
  reason: string | null;
  /** The movement's current values for an upsert; null for a delete. */
  movement: SyncMovementData | null;
}

/**
 * Everything the app persists. The phone uses SQLite; tests and the browser use
 * the in-memory implementation. Both must behave the same (see contract.ts).
 * Methods throw an `Error` for invalid input or an unknown id.
 */
export interface Storage {
  /** Movements of one `YYYY-MM` month, newest date first, then newest id first. */
  listMovements(month: string): Promise<Movement[]>;
  /**
   * Movements of the months from `fromMonth` to `toMonth`, both included, newest
   * date first, then newest id first. Throws when a month is invalid or the
   * range is backwards.
   */
  listMovementsBetween(fromMonth: string, toMonth: string): Promise<Movement[]>;
  /**
   * The first and last month (`YYYY-MM`) that have a movement, or null when there is none. The
   * month pickers stay within them (and one month beyond).
   */
  movementMonthRange(): Promise<{ first: string; last: string } | null>;
  /** The movements first saved at or after the instant (ISO), oldest first, with when. For reminders. */
  listSavedSince(since: string): Promise<SavedMovement[]>;
  getMovement(id: number): Promise<Movement | null>;
  addMovement(input: NewMovement): Promise<Movement>;
  updateMovement(id: number, input: NewMovement): Promise<Movement>;
  deleteMovement(id: number): Promise<void>;

  /**
   * The distinct notes of the movements of one category, newest first (by date,
   * then by id), at most `limit`. Movements without a note add nothing. Used to
   * suggest a note while it is typed.
   */
  listNotes(category: string, limit?: number): Promise<string[]>;
  /**
   * The distinct tags used by any movement, the most recently used first (newest movement date,
   * then newest id), at most `limit`. Used to suggest a tag while it is typed.
   */
  listTags(limit?: number): Promise<string[]>;

  // Recurring movements. They are never sent to the server; the movements they
  // create are ordinary movements and are queued and sent like any other.

  /** All recurring movements, the one due soonest first, then oldest id first. */
  listRecurring(): Promise<Recurring[]>;
  getRecurring(id: number): Promise<Recurring | null>;
  /** The first movement is due on `startDate`, even when that is in the past. */
  addRecurring(input: NewRecurring): Promise<Recurring>;
  /**
   * Changes what future movements will be. When the schedule (frequency or
   * start date) changes, the next date becomes the first one of the new
   * schedule that is not before the old next date, so nothing is recreated.
   * Turning a paused one on again does the same with `today` (default: today
   * on the phone), so what was missed while paused is not created. Movements
   * already created are not touched.
   */
  updateRecurring(id: number, input: NewRecurring, today?: string): Promise<Recurring>;
  /**
   * Deletes it, and its pending movements. Movements it created stay, without
   * the link to it.
   */
  deleteRecurring(id: number): Promise<void>;
  /**
   * For every active recurring movement, takes the dates due up to `today` (or
   * up to its end date, when that is earlier; see `dueDates`) and moves its next
   * date on, each recurring movement in one transaction. For an automatic one it
   * creates the movements and returns them; for one that is not, it makes a
   * pending movement per date instead (see `listPending`). Returns what was
   * created, which is nothing when nothing was due.
   */
  generateDueRecurring(today: string): Promise<Movement[]>;

  // Pending movements: the dates of recurring movements that ask first. Local to
  // the phone and never sent; only a confirmed one becomes a movement.

  /** The pending movements, the oldest due date first, then the oldest id first. */
  listPending(): Promise<Pending[]>;
  /**
   * Turns a pending movement into an ordinary movement with what the person
   * entered (linked to its recurring movement) and removes it, in one step.
   * Throws when it does not exist or the input is invalid.
   */
  confirmPending(id: number, input: NewMovement): Promise<Movement>;
  /** Removes a pending movement without creating anything. Throws when it does not exist. */
  skipPending(id: number): Promise<void>;

  getSetting(key: string): Promise<string | null>;
  setSetting(key: string, value: string): Promise<void>;

  // Sync outbox. Adding, changing and deleting a movement queue the matching
  // operation in the same step, so a movement and its pending send never
  // disagree. Deleting a movement the server has never been told about queues
  // nothing; deleting one it may know about queues a delete.

  /** Operations still to send (status `pending`), oldest first, at most `limit`. */
  listPendingOperations(limit: number): Promise<PendingOperation[]>;
  /**
   * The movements waiting to be sent that the server has never acknowledged (new ones; not edits
   * or deletes of movements it already has). The account balance adds these to the last figure
   * read from the server.
   */
  listUnsentNewMovements(): Promise<SyncMovementData[]>;
  /**
   * Queues an upsert again for every movement that has tags, so a server that has just started
   * to support tags gets them (it ignored them before). Movements already queued stay one
   * operation with a newer version. Returns how many movements were queued.
   */
  requeueTaggedMovements(): Promise<number>;
  /** Operations the server refused (status `attention`), oldest first. */
  listAttentionOperations(): Promise<PendingOperation[]>;
  /** How many operations wait to be sent and how many need attention. */
  countOperations(): Promise<{ pending: number; attention: number }>;
  /**
   * Records that these movements are being sent now, so deleting one of them
   * before the answer arrives still queues a delete.
   */
  markOperationsAttempted(syncIds: string[]): Promise<void>;
  /**
   * The server has the operation. Removes it unless the movement changed since
   * (its version is newer); for an upsert the movement is marked as synced.
   */
  acknowledgeOperation(syncId: string, version: number): Promise<void>;
  /** The server refused the operation; keeps it, marked `attention`, unless it changed since. */
  rejectOperation(syncId: string, version: number, reason: string): Promise<void>;
}
