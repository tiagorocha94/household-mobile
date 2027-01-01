import { detailForCreated, parseDetail, type MovementDetail } from '../movement-detail.ts';
import { parseTags, tagsJson } from '../tags.ts';
import { dueDates, nextDueAfterEdit } from '../recurring.ts';
import { today as localToday } from '../date.ts';
import type { Movement, Pending, Recurring } from '../types.ts';
import { MIGRATIONS } from './schema.ts';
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

/** A value that can be bound to a statement. */
export type SqlValue = string | number | null;

/**
 * The small part of a SQLite connection that SqliteStorage needs. The phone
 * implements it with the Capacitor plugin (capacitor-driver.ts); tests
 * implement it with Node's built-in SQLite, so the real SQL is tested.
 */
export interface SqlDriver {
  /** Runs one or more statements atomically: all of them or none. */
  execute(script: string): Promise<void>;
  /** Runs statements with their own parameters atomically: all of them or none. */
  batch(statements: { sql: string; params?: SqlValue[] }[]): Promise<void>;
  /** Runs one statement; `lastId` is the row id of an insert. */
  run(sql: string, params?: SqlValue[]): Promise<{ changes: number; lastId: number | null }>;
  /** Runs a query and returns its rows as objects keyed by column name. */
  all(sql: string, params?: SqlValue[]): Promise<Record<string, unknown>[]>;
}

interface MovementRow {
  id: number;
  date: string;
  category: string;
  amount_cents: number;
  note: string | null;
  recurring_id: number | null;
  detail: string | null;
  tags: string | null;
}

/** The tags kept as JSON, as a spread; nothing when there are none or they cannot be understood. */
const tagsOf = (json: unknown): { tags?: string[] } => {
  const tags = parseTags(json);
  return tags.length === 0 ? {} : { tags };
};

/** The detail as the JSON that is kept; null for none. */
const detailJson = (detail: MovementDetail | undefined): string | null =>
  detail === undefined ? null : JSON.stringify(detail);

/** The detail kept as JSON, as a spread; nothing when there is none or it cannot be understood. */
const detailOf = (json: unknown): { detail?: MovementDetail } => {
  if (typeof json !== 'string') return {};
  try {
    const detail = parseDetail(JSON.parse(json));
    return detail === null ? {} : { detail };
  } catch {
    return {};
  }
};

const toMovement = (row: Record<string, unknown>): Movement => {
  const r = row as unknown as MovementRow;
  return {
    id: Number(r.id),
    date: r.date,
    category: r.category,
    amountCents: Number(r.amount_cents),
    note: r.note,
    ...detailOf(r.detail),
    ...tagsOf(r.tags),
    ...(r.recurring_id === null || r.recurring_id === undefined
      ? {}
      : { recurringId: Number(r.recurring_id) }),
  };
};

const toRecurring = (row: Record<string, unknown>): Recurring => ({
  id: Number(row.id),
  category: String(row.category),
  amountCents: row.amount_cents === null ? null : Number(row.amount_cents),
  note: row.note === null || row.note === undefined ? null : String(row.note),
  frequency: String(row.frequency) as Recurring['frequency'],
  startDate: String(row.start_date),
  nextDue: String(row.next_due),
  endDate: row.end_date === null || row.end_date === undefined ? null : String(row.end_date),
  active: Number(row.active) === 1,
  auto: Number(row.auto) === 1,
  ...detailOf(row.detail),
  ...tagsOf(row.tags),
});

const RECURRING_COLUMNS =
  'id, category, amount_cents, note, frequency, start_date, next_due, end_date, active, auto, detail, tags';

const COLUMNS = 'id, date, category, amount_cents, note, recurring_id, detail, tags';

const toOperation = (row: Record<string, unknown>): PendingOperation | null => {
  const op = String(row.op) as PendingOperation['op'];
  const status = String(row.status) as PendingOperation['status'];
  const base = {
    syncId: String(row.sync_id),
    op,
    version: Number(row.version),
    status,
    reason: row.reason === null || row.reason === undefined ? null : String(row.reason),
  };
  if (op === 'delete') return { ...base, movement: null };
  // An upsert whose movement is gone cannot be sent; deleting a movement
  // replaces its upsert, so this is not expected.
  if (row.date === null || row.date === undefined) return null;
  return {
    ...base,
    movement: {
      date: String(row.date),
      category: String(row.category),
      amountCents: Number(row.amount_cents),
      note: row.note === null || row.note === undefined ? null : String(row.note),
      ...detailOf(row.detail),
      ...tagsOf(row.tags),
    },
  };
};

const OPERATIONS = `SELECT o.sync_id, o.op, o.version, o.status, o.reason,
  m.date, m.category, m.amount_cents, m.note, m.detail, m.tags
  FROM sync_outbox o LEFT JOIN movements m ON m.sync_id = o.sync_id`;

/** Makes a random UUID; the phone's WebView and Node both have crypto.randomUUID. */
const randomSyncId = (): string => crypto.randomUUID();

/** Stores everything in SQLite through a SqlDriver. Call `open` before use. */
export class SqliteStorage implements Storage {
  private constructor(
    private readonly db: SqlDriver,
    private readonly now: () => string,
    private readonly newSyncId: () => string,
  ) {}

  /** Applies any missing migrations and returns the storage. */
  static async open(
    db: SqlDriver,
    now: () => string = () => new Date().toISOString(),
    newSyncId: () => string = randomSyncId,
  ): Promise<SqliteStorage> {
    await db.execute('CREATE TABLE IF NOT EXISTS schema_version (version INTEGER PRIMARY KEY);');
    const rows = await db.all('SELECT COALESCE(MAX(version), 0) AS version FROM schema_version');
    const current = Number(rows[0]?.version ?? 0);
    for (const migration of MIGRATIONS) {
      if (migration.version <= current) continue;
      await db.execute(
        `${migration.sql}\nINSERT INTO schema_version (version) VALUES (${migration.version});`,
      );
    }
    return new SqliteStorage(db, now, newSyncId);
  }

  async listMovements(month: string): Promise<Movement[]> {
    requireMonth(month);
    const rows = await this.db.all(
      `SELECT ${COLUMNS} FROM movements WHERE SUBSTR(date, 1, 7) = ? ORDER BY date DESC, id DESC`,
      [month],
    );
    return rows.map(toMovement);
  }

  async movementMonthRange(): Promise<{ first: string; last: string } | null> {
    const rows = await this.db.all(
      `SELECT MIN(SUBSTR(date, 1, 7)) AS first, MAX(SUBSTR(date, 1, 7)) AS last FROM movements`,
    );
    const first = rows[0]?.first;
    const last = rows[0]?.last;
    return typeof first === 'string' && typeof last === 'string' ? { first, last } : null;
  }

  async listMovementsBetween(fromMonth: string, toMonth: string): Promise<Movement[]> {
    requireMonthRange(fromMonth, toMonth);
    const rows = await this.db.all(
      `SELECT ${COLUMNS} FROM movements WHERE SUBSTR(date, 1, 7) BETWEEN ? AND ? ORDER BY date DESC, id DESC`,
      [fromMonth, toMonth],
    );
    return rows.map(toMovement);
  }

  async listSavedSince(since: string): Promise<SavedMovement[]> {
    const rows = await this.db.all(
      `SELECT ${COLUMNS}, created_at FROM movements WHERE created_at >= ? ORDER BY created_at, id`,
      [since],
    );
    return rows.map((row) => ({ movement: toMovement(row), savedAt: String(row.created_at) }));
  }

  async getMovement(id: number): Promise<Movement | null> {
    const rows = await this.db.all(`SELECT ${COLUMNS} FROM movements WHERE id = ?`, [id]);
    return rows.length > 0 ? toMovement(rows[0]) : null;
  }

  async addMovement(input: NewMovement): Promise<Movement> {
    const m = validateMovement(input);
    const at = this.now();
    const syncId = this.newSyncId();
    await this.db.batch([
      {
        sql: 'INSERT INTO movements (sync_id, date, category, amount_cents, note, detail, tags, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        params: [
          syncId,
          m.date,
          m.category,
          m.amountCents,
          m.note,
          detailJson(m.detail),
          tagsJson(m.tags),
          at,
          at,
        ],
      },
      {
        sql: "INSERT INTO sync_outbox (sync_id, op, version, queued_at) VALUES (?, 'upsert', 1, ?)",
        params: [syncId, at],
      },
    ]);
    const rows = await this.db.all('SELECT id FROM movements WHERE sync_id = ?', [syncId]);
    if (rows.length === 0) throw new Error('insert did not return an id');
    return { id: Number(rows[0].id), ...m };
  }

  async updateMovement(id: number, input: NewMovement): Promise<Movement> {
    const m = validateMovement(input);
    if ((await this.getMovement(id)) === null) throw new Error(`movement ${id} not found`);
    const at = this.now();
    await this.db.batch([
      {
        sql: 'UPDATE movements SET date = ?, category = ?, amount_cents = ?, note = ?, detail = ?, tags = ?, updated_at = ? WHERE id = ?',
        params: [
          m.date,
          m.category,
          m.amountCents,
          m.note,
          detailJson(m.detail),
          tagsJson(m.tags),
          at,
          id,
        ],
      },
      {
        // One outbox row per movement: a repeated edit raises its version and
        // makes a refused one pending again.
        sql: `INSERT INTO sync_outbox (sync_id, op, version, queued_at)
              SELECT sync_id, 'upsert', 1, ? FROM movements WHERE id = ?
              ON CONFLICT(sync_id) DO UPDATE SET
                op = 'upsert', version = version + 1, status = 'pending', reason = NULL`,
        params: [at, id],
      },
    ]);
    return (await this.getMovement(id)) ?? { id, ...m };
  }

  async deleteMovement(id: number): Promise<void> {
    if ((await this.getMovement(id)) === null) throw new Error(`movement ${id} not found`);
    // Nothing needs saying when the server cannot know the movement: it was
    // never acknowledged and its upsert was never sent. Otherwise queue a delete.
    const neverSent = `m.synced_at IS NULL AND (o.sync_id IS NULL OR (o.op = 'upsert' AND o.attempted = 0))`;
    await this.db.batch([
      {
        sql: `INSERT INTO sync_outbox (sync_id, op, version, queued_at)
              SELECT m.sync_id, 'delete', COALESCE(o.version, 0) + 1, ?
              FROM movements m LEFT JOIN sync_outbox o ON o.sync_id = m.sync_id
              WHERE m.id = ? AND NOT (${neverSent})
              ON CONFLICT(sync_id) DO UPDATE SET
                op = 'delete', version = excluded.version, attempted = 0,
                status = 'pending', reason = NULL`,
        params: [this.now(), id],
      },
      {
        sql: `DELETE FROM sync_outbox WHERE op = 'upsert' AND attempted = 0
              AND sync_id = (SELECT sync_id FROM movements WHERE id = ? AND synced_at IS NULL)`,
        params: [id],
      },
      { sql: 'DELETE FROM movements WHERE id = ?', params: [id] },
    ]);
  }

  async listNotes(category: string, limit = 200): Promise<string[]> {
    const rows = await this.db.all(
      `SELECT note FROM movements WHERE category = ? AND note IS NOT NULL
       GROUP BY note ORDER BY MAX(date) DESC, MAX(id) DESC LIMIT ?`,
      [category, limit],
    );
    return rows.map((r) => String(r.note));
  }

  async listTags(limit = 200): Promise<string[]> {
    const rows = await this.db.all(
      'SELECT tags FROM movements WHERE tags IS NOT NULL ORDER BY date DESC, id DESC',
    );
    const used = new Set<string>();
    for (const row of rows) {
      for (const tag of parseTags(row.tags)) used.add(tag);
      if (used.size >= limit) break;
    }
    return [...used].slice(0, limit);
  }

  async listRecurring(): Promise<Recurring[]> {
    const rows = await this.db.all(
      `SELECT ${RECURRING_COLUMNS} FROM recurring ORDER BY next_due, id`,
    );
    return rows.map(toRecurring);
  }

  async getRecurring(id: number): Promise<Recurring | null> {
    const rows = await this.db.all(`SELECT ${RECURRING_COLUMNS} FROM recurring WHERE id = ?`, [id]);
    return rows.length > 0 ? toRecurring(rows[0]) : null;
  }

  async addRecurring(input: NewRecurring): Promise<Recurring> {
    const v = validateRecurring(input);
    const at = this.now();
    const result = await this.db.run(
      `INSERT INTO recurring (category, amount_cents, note, frequency, start_date, next_due,
         end_date, active, auto, detail, tags, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        v.category,
        v.amountCents,
        v.note,
        v.frequency,
        v.startDate,
        v.startDate,
        v.endDate,
        v.active ? 1 : 0,
        v.auto ? 1 : 0,
        detailJson(v.detail),
        tagsJson(v.tags),
        at,
        at,
      ],
    );
    if (result.lastId === null) throw new Error('insert did not return an id');
    return { id: result.lastId, ...v, nextDue: v.startDate };
  }

  async updateRecurring(
    id: number,
    input: NewRecurring,
    today: string = localToday(),
  ): Promise<Recurring> {
    const old = await this.getRecurring(id);
    if (old === null) throw new Error(`recurring movement ${id} not found`);
    const v = validateRecurring(input);
    const sameSchedule = v.frequency === old.frequency && v.startDate === old.startDate;
    // Turned on again after a pause: what was missed meanwhile is not created.
    const resuming = !old.active && v.active;
    const from = resuming && today > old.nextDue ? today : old.nextDue;
    const nextDue = sameSchedule && !resuming ? old.nextDue : nextDueAfterEdit(old, v, today, from);
    await this.db.run(
      `UPDATE recurring SET category = ?, amount_cents = ?, note = ?, frequency = ?,
         start_date = ?, next_due = ?, end_date = ?, active = ?, auto = ?, detail = ?, tags = ?, updated_at = ?
       WHERE id = ?`,
      [
        v.category,
        v.amountCents,
        v.note,
        v.frequency,
        v.startDate,
        nextDue,
        v.endDate,
        v.active ? 1 : 0,
        v.auto ? 1 : 0,
        detailJson(v.detail),
        tagsJson(v.tags),
        this.now(),
        id,
      ],
    );
    return { id, ...v, nextDue };
  }

  async deleteRecurring(id: number): Promise<void> {
    if ((await this.getRecurring(id)) === null) {
      throw new Error(`recurring movement ${id} not found`);
    }
    await this.db.batch([
      { sql: 'UPDATE movements SET recurring_id = NULL WHERE recurring_id = ?', params: [id] },
      { sql: 'DELETE FROM pending_recurring WHERE recurring_id = ?', params: [id] },
      { sql: 'DELETE FROM recurring WHERE id = ?', params: [id] },
    ]);
  }

  async generateDueRecurring(today: string): Promise<Movement[]> {
    const created: Movement[] = [];
    for (const r of await this.listRecurring()) {
      if (!r.active) continue;
      // Nothing is due after the end date.
      const until = r.endDate !== null && r.endDate < today ? r.endDate : today;
      const due = dueDates(r.frequency, r.startDate, r.nextDue, until);
      if (due.dates.length === 0) continue;
      const at = this.now();
      // Everything is only written while next_due is still the value read above,
      // so a second run that read the same value creates nothing.
      const stillDue = 'EXISTS (SELECT 1 FROM recurring WHERE id = ? AND next_due = ?)';
      if (!r.auto) {
        const statements = due.dates.map((date) => ({
          sql: `INSERT OR IGNORE INTO pending_recurring (recurring_id, due_date, created_at)
                SELECT ?, ?, ? WHERE ${stillDue}`,
          params: [r.id, date, at, r.id, r.nextDue],
        }));
        statements.push({
          sql: 'UPDATE recurring SET next_due = ?, updated_at = ? WHERE id = ? AND next_due = ?',
          params: [due.nextDue, at, r.id, r.nextDue],
        });
        await this.db.batch(statements);
        continue;
      }
      const syncIds = due.dates.map(() => this.newSyncId());
      const statements = due.dates.flatMap((date, i) => [
        {
          sql: `INSERT INTO movements (sync_id, date, category, amount_cents, note, recurring_id, detail, tags, created_at, updated_at)
                SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
                WHERE ${stillDue}`,
          params: [
            syncIds[i],
            date,
            r.category,
            r.amountCents,
            r.note,
            r.id,
            detailJson(detailForCreated(r.category, r.amountCents ?? 0, r.detail)),
            tagsJson(r.tags),
            at,
            at,
            r.id,
            r.nextDue,
          ],
        },
        {
          sql: `INSERT INTO sync_outbox (sync_id, op, version, queued_at)
                SELECT sync_id, 'upsert', 1, ? FROM movements WHERE sync_id = ?`,
          params: [at, syncIds[i]],
        },
      ]);
      statements.push({
        sql: 'UPDATE recurring SET next_due = ?, updated_at = ? WHERE id = ? AND next_due = ?',
        params: [due.nextDue, at, r.id, r.nextDue],
      });
      await this.db.batch(statements);
      const marks = syncIds.map(() => '?').join(', ');
      const rows = await this.db.all(
        `SELECT ${COLUMNS} FROM movements WHERE sync_id IN (${marks}) ORDER BY date, id`,
        syncIds,
      );
      created.push(...rows.map(toMovement));
    }
    return created;
  }

  async listPending(): Promise<Pending[]> {
    const rows = await this.db.all(
      `SELECT p.id, p.recurring_id, p.due_date, r.category, r.amount_cents, r.note
       FROM pending_recurring p JOIN recurring r ON r.id = p.recurring_id
       ORDER BY p.due_date, p.id`,
    );
    return rows.map((r) => ({
      id: Number(r.id),
      recurringId: Number(r.recurring_id),
      dueDate: String(r.due_date),
      category: String(r.category),
      amountCents: r.amount_cents === null ? null : Number(r.amount_cents),
      note: r.note === null || r.note === undefined ? null : String(r.note),
    }));
  }

  async confirmPending(id: number, input: NewMovement): Promise<Movement> {
    const rows = await this.db.all(
      `SELECT p.recurring_id, r.detail, r.tags FROM pending_recurring p
       JOIN recurring r ON r.id = p.recurring_id WHERE p.id = ?`,
      [id],
    );
    if (rows.length === 0) throw new Error(`pending movement ${id} not found`);
    const v = validateMovement(input);
    const recurringId = Number(rows[0].recurring_id);
    // What the person did not say is what the recurring movement knew, when it fits.
    const detail =
      v.detail ?? detailForCreated(v.category, v.amountCents, detailOf(rows[0].detail).detail);
    // Likewise the tags: the pending form has no tags field, so a movement with none starts with
    // the recurring movement's (they can be changed when the movement is edited).
    const tags = v.tags ?? tagsOf(rows[0].tags).tags;
    const at = this.now();
    const syncId = this.newSyncId();
    // The movement is only made while the pending one is still there.
    await this.db.batch([
      {
        sql: `INSERT INTO movements (sync_id, date, category, amount_cents, note, recurring_id, detail, tags, created_at, updated_at)
              SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
              WHERE EXISTS (SELECT 1 FROM pending_recurring WHERE id = ?)`,
        params: [
          syncId,
          v.date,
          v.category,
          v.amountCents,
          v.note,
          recurringId,
          detailJson(detail),
          tagsJson(tags),
          at,
          at,
          id,
        ],
      },
      {
        sql: `INSERT INTO sync_outbox (sync_id, op, version, queued_at)
              SELECT sync_id, 'upsert', 1, ? FROM movements WHERE sync_id = ?`,
        params: [at, syncId],
      },
      { sql: 'DELETE FROM pending_recurring WHERE id = ?', params: [id] },
    ]);
    const made = await this.db.all(`SELECT ${COLUMNS} FROM movements WHERE sync_id = ?`, [syncId]);
    if (made.length === 0) throw new Error(`pending movement ${id} not found`);
    return toMovement(made[0]);
  }

  async skipPending(id: number): Promise<void> {
    const rows = await this.db.all('SELECT id FROM pending_recurring WHERE id = ?', [id]);
    if (rows.length === 0) throw new Error(`pending movement ${id} not found`);
    await this.db.run('DELETE FROM pending_recurring WHERE id = ?', [id]);
  }

  async getSetting(key: string): Promise<string | null> {
    const rows = await this.db.all('SELECT value FROM settings WHERE key = ?', [key]);
    return rows.length > 0 ? String(rows[0].value) : null;
  }

  async setSetting(key: string, value: string): Promise<void> {
    await this.db.run(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      [key, value],
    );
  }

  async listPendingOperations(limit: number): Promise<PendingOperation[]> {
    const rows = await this.db.all(
      `${OPERATIONS} WHERE o.status = 'pending' ORDER BY o.seq LIMIT ?`,
      [limit],
    );
    return rows.map(toOperation).filter((o): o is PendingOperation => o !== null);
  }

  async listUnsentNewMovements(): Promise<SyncMovementData[]> {
    const rows = await this.db.all(
      `${OPERATIONS} WHERE o.status = 'pending' AND o.op = 'upsert' AND m.synced_at IS NULL ORDER BY o.seq`,
    );
    return rows.flatMap((row) => {
      const op = toOperation(row);
      return op?.movement ? [op.movement] : [];
    });
  }

  async requeueTaggedMovements(): Promise<number> {
    const rows = await this.db.all('SELECT id FROM movements WHERE tags IS NOT NULL');
    await this.db.run(
      `INSERT INTO sync_outbox (sync_id, op, version, queued_at)
       SELECT sync_id, 'upsert', 1, ? FROM movements WHERE tags IS NOT NULL
       ON CONFLICT(sync_id) DO UPDATE SET
         op = 'upsert', version = version + 1, status = 'pending', reason = NULL`,
      [this.now()],
    );
    return rows.length;
  }

  async listAttentionOperations(): Promise<PendingOperation[]> {
    const rows = await this.db.all(`${OPERATIONS} WHERE o.status = 'attention' ORDER BY o.seq`);
    return rows.map(toOperation).filter((o): o is PendingOperation => o !== null);
  }

  async countOperations(): Promise<{ pending: number; attention: number }> {
    const rows = await this.db.all(
      `SELECT COALESCE(SUM(status = 'pending'), 0) AS pending,
              COALESCE(SUM(status = 'attention'), 0) AS attention FROM sync_outbox`,
    );
    return { pending: Number(rows[0]?.pending ?? 0), attention: Number(rows[0]?.attention ?? 0) };
  }

  async markOperationsAttempted(syncIds: string[]): Promise<void> {
    if (syncIds.length === 0) return;
    await this.db.batch(
      syncIds.map((id) => ({
        sql: 'UPDATE sync_outbox SET attempted = 1 WHERE sync_id = ?',
        params: [id],
      })),
    );
  }

  async acknowledgeOperation(syncId: string, version: number): Promise<void> {
    await this.db.batch([
      {
        sql: `UPDATE movements SET synced_at = ?
              WHERE sync_id = ? AND EXISTS (SELECT 1 FROM sync_outbox WHERE sync_id = ? AND op = 'upsert')`,
        params: [this.now(), syncId, syncId],
      },
      {
        sql: 'DELETE FROM sync_outbox WHERE sync_id = ? AND version = ?',
        params: [syncId, version],
      },
    ]);
  }

  async rejectOperation(syncId: string, version: number, reason: string): Promise<void> {
    await this.db.run(
      "UPDATE sync_outbox SET status = 'attention', reason = ? WHERE sync_id = ? AND version = ?",
      [reason, syncId, version],
    );
  }
}
