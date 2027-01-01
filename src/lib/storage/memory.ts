import { detailForCreated, type MovementDetail } from '../movement-detail.ts';
import { dueDates, nextDueAfterEdit } from '../recurring.ts';
import { today as localToday } from '../date.ts';
import type { Movement, Pending, Recurring } from '../types.ts';
import type {
  NewMovement,
  NewRecurring,
  PendingOperation,
  SavedMovement,
  Storage,
  SyncMovementData,
} from './types.ts';
import {
  requireMonth,
  requireMonthRange,
  validateMovement,
  validateRecurring,
} from './validate.ts';

/** What is known about a movement besides what the person typed. */
interface Meta {
  syncId: string;
  /** Set once the server has acknowledged an upsert of the movement. */
  synced: boolean;
  /** When it was first saved (ISO). */
  savedAt: string;
}

interface OutboxRow {
  seq: number;
  syncId: string;
  op: 'upsert' | 'delete';
  version: number;
  attempted: boolean;
  status: 'pending' | 'attention';
  reason: string | null;
}

/** Keeps everything in memory. For tests and for development in a browser. */
export class MemoryStorage implements Storage {
  private nextId = 1;
  private nextSeq = 1;
  private nextRecurringId = 1;
  private nextPendingId = 1;
  private readonly recurring = new Map<number, Recurring>();
  private readonly pending = new Map<
    number,
    { id: number; recurringId: number; dueDate: string }
  >();
  private readonly movements = new Map<number, Movement>();
  private readonly meta = new Map<number, Meta>();
  private readonly outbox = new Map<string, OutboxRow>();
  private readonly settings = new Map<string, string>();

  constructor(private readonly newSyncId: () => string = () => crypto.randomUUID()) {}

  async listMovements(month: string): Promise<Movement[]> {
    requireMonth(month);
    return [...this.movements.values()]
      .filter((m) => m.date.startsWith(month))
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id))
      .map((m) => ({ ...m }));
  }

  async movementMonthRange(): Promise<{ first: string; last: string } | null> {
    const months = [...this.movements.values()].map((m) => m.date.slice(0, 7)).sort();
    return months.length === 0 ? null : { first: months[0], last: months[months.length - 1] };
  }

  async listMovementsBetween(fromMonth: string, toMonth: string): Promise<Movement[]> {
    requireMonthRange(fromMonth, toMonth);
    return [...this.movements.values()]
      .filter((m) => m.date.slice(0, 7) >= fromMonth && m.date.slice(0, 7) <= toMonth)
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id))
      .map((m) => ({ ...m }));
  }

  async getMovement(id: number): Promise<Movement | null> {
    const found = this.movements.get(id);
    return found ? { ...found } : null;
  }

  async addMovement(input: NewMovement): Promise<Movement> {
    const movement: Movement = { id: this.nextId++, ...validateMovement(input) };
    const syncId = this.newSyncId();
    this.movements.set(movement.id, movement);
    this.meta.set(movement.id, { syncId, synced: false, savedAt: new Date().toISOString() });
    this.queue(syncId, 'upsert');
    return { ...movement };
  }

  async listSavedSince(since: string): Promise<SavedMovement[]> {
    return [...this.movements.values()]
      .flatMap((m) => {
        const savedAt = this.meta.get(m.id)?.savedAt ?? '';
        return savedAt >= since ? [{ movement: { ...m }, savedAt }] : [];
      })
      .sort((a, b) =>
        a.savedAt < b.savedAt ? -1 : a.savedAt > b.savedAt ? 1 : a.movement.id - b.movement.id,
      );
  }

  async updateMovement(id: number, input: NewMovement): Promise<Movement> {
    const meta = this.meta.get(id);
    if (!meta) throw new Error(`movement ${id} not found`);
    const recurringId = this.movements.get(id)?.recurringId;
    const movement: Movement = {
      id,
      ...validateMovement(input),
      ...(recurringId === undefined ? {} : { recurringId }),
    };
    this.movements.set(id, movement);
    this.queue(meta.syncId, 'upsert');
    return { ...movement };
  }

  async deleteMovement(id: number): Promise<void> {
    const meta = this.meta.get(id);
    if (!meta) throw new Error(`movement ${id} not found`);
    const row = this.outbox.get(meta.syncId);
    const neverSent = !meta.synced && (!row || (row.op === 'upsert' && !row.attempted));
    this.movements.delete(id);
    this.meta.delete(id);
    if (neverSent) this.outbox.delete(meta.syncId);
    else this.queue(meta.syncId, 'delete', true);
  }

  /** Queues an operation, replacing any earlier one for the same movement. */
  private queue(syncId: string, op: 'upsert' | 'delete', resetAttempt = false): void {
    const row = this.outbox.get(syncId);
    if (!row) {
      this.outbox.set(syncId, {
        seq: this.nextSeq++,
        syncId,
        op,
        version: 1,
        attempted: false,
        status: 'pending',
        reason: null,
      });
      return;
    }
    row.op = op;
    row.version += 1;
    row.status = 'pending';
    row.reason = null;
    if (resetAttempt) row.attempted = false;
  }

  private toOperation(row: OutboxRow): PendingOperation | null {
    const base = {
      syncId: row.syncId,
      op: row.op,
      version: row.version,
      status: row.status,
      reason: row.reason,
    };
    if (row.op === 'delete') return { ...base, movement: null };
    for (const [id, meta] of this.meta) {
      if (meta.syncId !== row.syncId) continue;
      const m = this.movements.get(id)!;
      return {
        ...base,
        movement: {
          date: m.date,
          category: m.category,
          amountCents: m.amountCents,
          note: m.note,
          ...(m.detail === undefined ? {} : { detail: m.detail }),
          ...(m.tags === undefined ? {} : { tags: [...m.tags] }),
        },
      };
    }
    return null;
  }

  private operations(status: 'pending' | 'attention'): PendingOperation[] {
    return [...this.outbox.values()]
      .filter((r) => r.status === status)
      .sort((a, b) => a.seq - b.seq)
      .map((r) => this.toOperation(r))
      .filter((o): o is PendingOperation => o !== null);
  }

  async listPendingOperations(limit: number): Promise<PendingOperation[]> {
    return this.operations('pending').slice(0, limit);
  }

  async listUnsentNewMovements(): Promise<SyncMovementData[]> {
    const synced = new Set([...this.meta.values()].filter((m) => m.synced).map((m) => m.syncId));
    return this.operations('pending').flatMap((o) =>
      o.op === 'upsert' && o.movement && !synced.has(o.syncId) ? [{ ...o.movement }] : [],
    );
  }

  async requeueTaggedMovements(): Promise<number> {
    let queued = 0;
    for (const [id, m] of this.movements) {
      if (m.tags === undefined) continue;
      this.queue(this.meta.get(id)!.syncId, 'upsert');
      queued++;
    }
    return queued;
  }

  async listAttentionOperations(): Promise<PendingOperation[]> {
    return this.operations('attention');
  }

  async countOperations(): Promise<{ pending: number; attention: number }> {
    const rows = [...this.outbox.values()];
    return {
      pending: rows.filter((r) => r.status === 'pending').length,
      attention: rows.filter((r) => r.status === 'attention').length,
    };
  }

  async markOperationsAttempted(syncIds: string[]): Promise<void> {
    for (const id of syncIds) {
      const row = this.outbox.get(id);
      if (row) row.attempted = true;
    }
  }

  async acknowledgeOperation(syncId: string, version: number): Promise<void> {
    const row = this.outbox.get(syncId);
    if (row?.op === 'upsert') {
      for (const meta of this.meta.values()) if (meta.syncId === syncId) meta.synced = true;
    }
    if (row && row.version === version) this.outbox.delete(syncId);
  }

  async rejectOperation(syncId: string, version: number, reason: string): Promise<void> {
    const row = this.outbox.get(syncId);
    if (row && row.version === version) {
      row.status = 'attention';
      row.reason = reason;
    }
  }

  async listNotes(category: string, limit = 200): Promise<string[]> {
    const newestFirst = [...this.movements.values()]
      .filter((m) => m.category === category && m.note !== null)
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id));
    return [...new Set(newestFirst.map((m) => m.note as string))].slice(0, limit);
  }

  async listTags(limit = 200): Promise<string[]> {
    const newestFirst = [...this.movements.values()]
      .filter((m) => m.tags !== undefined)
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id));
    return [...new Set(newestFirst.flatMap((m) => m.tags as string[]))].slice(0, limit);
  }

  async listRecurring(): Promise<Recurring[]> {
    return [...this.recurring.values()]
      .sort((a, b) => (a.nextDue < b.nextDue ? -1 : a.nextDue > b.nextDue ? 1 : a.id - b.id))
      .map((r) => ({ ...r }));
  }

  async getRecurring(id: number): Promise<Recurring | null> {
    const found = this.recurring.get(id);
    return found ? { ...found } : null;
  }

  async addRecurring(input: NewRecurring): Promise<Recurring> {
    const v = validateRecurring(input);
    const recurring: Recurring = { id: this.nextRecurringId++, ...v, nextDue: v.startDate };
    this.recurring.set(recurring.id, recurring);
    return { ...recurring };
  }

  async updateRecurring(
    id: number,
    input: NewRecurring,
    today: string = localToday(),
  ): Promise<Recurring> {
    const old = this.recurring.get(id);
    if (!old) throw new Error(`recurring movement ${id} not found`);
    const v = validateRecurring(input);
    const sameSchedule = v.frequency === old.frequency && v.startDate === old.startDate;
    // Turned on again after a pause: what was missed meanwhile is not created.
    const resuming = !old.active && v.active;
    const from = resuming && today > old.nextDue ? today : old.nextDue;
    const recurring: Recurring = {
      id,
      ...v,
      nextDue: sameSchedule && !resuming ? old.nextDue : nextDueAfterEdit(old, v, today, from),
    };
    this.recurring.set(id, recurring);
    return { ...recurring };
  }

  async deleteRecurring(id: number): Promise<void> {
    if (!this.recurring.delete(id)) throw new Error(`recurring movement ${id} not found`);
    for (const [pendingId, p] of this.pending)
      if (p.recurringId === id) this.pending.delete(pendingId);
    for (const m of this.movements.values()) if (m.recurringId === id) delete m.recurringId;
  }

  async generateDueRecurring(today: string): Promise<Movement[]> {
    const created: Movement[] = [];
    for (const r of await this.listRecurring()) {
      if (!r.active) continue;
      // Nothing is due after the end date.
      const until = r.endDate !== null && r.endDate < today ? r.endDate : today;
      const due = dueDates(r.frequency, r.startDate, r.nextDue, until);
      for (const date of due.dates) {
        if (!r.auto) {
          const there = [...this.pending.values()].some(
            (p) => p.recurringId === r.id && p.dueDate === date,
          );
          if (!there) {
            const id = this.nextPendingId++;
            this.pending.set(id, { id, recurringId: r.id, dueDate: date });
          }
          continue;
        }
        const movement: Movement = {
          id: this.nextId++,
          date,
          category: r.category,
          amountCents: r.amountCents as number,
          note: r.note,
          recurringId: r.id,
          ...detailPart(detailForCreated(r.category, r.amountCents as number, r.detail)),
          ...(r.tags === undefined ? {} : { tags: [...r.tags] }),
        };
        const syncId = this.newSyncId();
        this.movements.set(movement.id, movement);
        this.meta.set(movement.id, { syncId, synced: false, savedAt: new Date().toISOString() });
        this.queue(syncId, 'upsert');
        created.push({ ...movement });
      }
      this.recurring.get(r.id)!.nextDue = due.nextDue;
    }
    return created;
  }

  async listPending(): Promise<Pending[]> {
    return [...this.pending.values()]
      .sort((a, b) => (a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : a.id - b.id))
      .flatMap((p) => {
        const r = this.recurring.get(p.recurringId);
        return r
          ? [
              {
                id: p.id,
                recurringId: p.recurringId,
                dueDate: p.dueDate,
                category: r.category,
                amountCents: r.amountCents,
                note: r.note,
              },
            ]
          : [];
      });
  }

  async confirmPending(id: number, input: NewMovement): Promise<Movement> {
    const p = this.pending.get(id);
    if (!p) throw new Error(`pending movement ${id} not found`);
    const v = validateMovement(input);
    const recurring = this.recurring.get(p.recurringId);
    const template = recurring?.detail;
    const movement: Movement = {
      id: this.nextId++,
      ...v,
      ...(v.detail === undefined
        ? detailPart(detailForCreated(v.category, v.amountCents, template))
        : {}),
      // The pending form has no tags field, so a movement with none starts with the recurring one's.
      ...(v.tags === undefined && recurring?.tags !== undefined
        ? { tags: [...recurring.tags] }
        : {}),
      recurringId: p.recurringId,
    };
    const syncId = this.newSyncId();
    this.movements.set(movement.id, movement);
    this.meta.set(movement.id, { syncId, synced: false, savedAt: new Date().toISOString() });
    this.queue(syncId, 'upsert');
    this.pending.delete(id);
    return { ...movement };
  }

  async skipPending(id: number): Promise<void> {
    if (!this.pending.delete(id)) throw new Error(`pending movement ${id} not found`);
  }

  async getSetting(key: string): Promise<string | null> {
    return this.settings.get(key) ?? null;
  }

  async setSetting(key: string, value: string): Promise<void> {
    this.settings.set(key, value);
  }
}

/** A detail as a spread for an object literal; nothing when there is none. */
const detailPart = (detail: MovementDetail | undefined): { detail?: MovementDetail } =>
  detail === undefined ? {} : { detail };
