import { describe, expect, it } from 'vitest';
import { describeStorage } from './contract.ts';
import { openNodeDatabase } from './node-sqlite.ts';
import { MIGRATIONS, SCHEMA_VERSION } from './schema.ts';
import { SqliteStorage } from './sqlite.ts';

const SYNC_ID = '3f2b8c1e-5d4a-4e7b-9a10-6c2d8e4f1a07';

describeStorage('SQLite', async () => {
  const { driver } = await openNodeDatabase();
  return SqliteStorage.open(driver);
});

describe('SQLite schema and migrations', () => {
  it('has consecutive migration versions starting at 1', () => {
    expect(MIGRATIONS.map((m) => m.version)).toEqual(MIGRATIONS.map((_, i) => i + 1));
  });

  it('records the schema version and does not apply migrations twice', async () => {
    const { driver } = await openNodeDatabase();
    const first = await SqliteStorage.open(driver);
    await first.addMovement({
      date: '2026-03-10',
      category: 'dining',
      amountCents: 100,
      note: null,
    });
    // Opening again, as happens on every app start, must keep the data.
    const second = await SqliteStorage.open(driver);
    expect(await second.listMovements('2026-03')).toHaveLength(1);
    const rows = await driver.all('SELECT version FROM schema_version ORDER BY version');
    expect(rows.map((r) => r.version)).toEqual(MIGRATIONS.map((m) => m.version));
    expect(SCHEMA_VERSION).toBe(MIGRATIONS.length);
  });

  it('keeps data across a reopen of the same database file', async () => {
    const path = `${process.env.TMPDIR ?? '/tmp'}/cashflow-test-${Date.now()}-${Math.random()}.db`;
    const a = await openNodeDatabase(path);
    const storage = await SqliteStorage.open(a.driver);
    await storage.addMovement({ date: '2026-03-10', category: 'rent', amountCents: 5, note: 'x' });
    await storage.setSetting('person', 'alice');
    a.db.close();
    const b = await openNodeDatabase(path);
    const reopened = await SqliteStorage.open(b.driver);
    expect(await reopened.listMovements('2026-03')).toHaveLength(1);
    expect(await reopened.getSetting('person')).toBe('alice');
    b.db.close();
  });

  it('enforces the constraints in the database itself', async () => {
    const { driver } = await openNodeDatabase();
    await SqliteStorage.open(driver);
    const insert = (date: string, category: string, cents: number, syncId = SYNC_ID) =>
      driver.run(
        'INSERT INTO movements (sync_id, date, category, amount_cents, note, created_at, updated_at) VALUES (?, ?, ?, ?, NULL, ?, ?)',
        [syncId, date, category, cents, 'now', 'now'],
      );
    await expect(insert('2026-3-1', 'a', 1)).rejects.toThrow();
    await expect(insert('2026-03-01', '', 1)).rejects.toThrow();
    await expect(insert('2026-03-01', 'a', 0)).rejects.toThrow();
    await expect(insert('2026-03-01', 'a', -5)).rejects.toThrow();
    await expect(insert('2026-03-01', 'a', 1, 'not-a-uuid')).rejects.toThrow();
    await expect(insert('2026-03-01', 'a', 1)).resolves.toBeTruthy();
    // A sync id belongs to one movement.
    await expect(insert('2026-03-02', 'b', 2)).rejects.toThrow();
  });

  it('rolls a failed migration back completely', async () => {
    const { driver } = await openNodeDatabase();
    await driver.execute('CREATE TABLE schema_version (version INTEGER PRIMARY KEY);');
    await expect(
      driver.execute('CREATE TABLE half (a INTEGER); INSERT INTO nope VALUES (1);'),
    ).rejects.toThrow();
    const tables = await driver.all("SELECT name FROM sqlite_master WHERE name = 'half'");
    expect(tables).toEqual([]);
  });

  it('stores timestamps from the injected clock', async () => {
    const { driver } = await openNodeDatabase();
    let tick = 0;
    const storage = await SqliteStorage.open(driver, () => `t${++tick}`);
    const m = await storage.addMovement({
      date: '2026-03-10',
      category: 'dining',
      amountCents: 100,
      note: null,
    });
    await storage.updateMovement(m.id, {
      date: '2026-03-10',
      category: 'dining',
      amountCents: 200,
      note: null,
    });
    const rows = await driver.all('SELECT created_at, updated_at FROM movements');
    expect(rows).toEqual([{ created_at: 't1', updated_at: 't2' }]);
  });

  it('adds nothing when the outbox row cannot be added', async () => {
    const { driver } = await openNodeDatabase();
    // The same sync id twice: the second movement is refused, and the whole
    // step, the movement and its outbox row, is undone.
    const storage = await SqliteStorage.open(driver, undefined, () => SYNC_ID);
    await storage.addMovement({ date: '2026-03-10', category: 'a', amountCents: 1, note: null });
    await expect(
      storage.addMovement({ date: '2026-03-11', category: 'b', amountCents: 2, note: null }),
    ).rejects.toThrow();
    expect(await driver.all('SELECT COUNT(*) AS n FROM movements')).toEqual([{ n: 1 }]);
    expect(await driver.all('SELECT COUNT(*) AS n FROM sync_outbox')).toEqual([{ n: 1 }]);
  });
});

describe('migration 2: sync ids and the outbox', () => {
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

  /** A database as version 1 of the app left it, with movements and other data. */
  async function versionOne() {
    const { driver } = await openNodeDatabase();
    const first = MIGRATIONS[0];
    await driver.execute(
      `CREATE TABLE schema_version (version INTEGER PRIMARY KEY);\n${first.sql}\nINSERT INTO schema_version (version) VALUES (1);`,
    );
    const insert = (date: string, category: string, cents: number, note: string | null) =>
      driver.run(
        'INSERT INTO movements (date, category, amount_cents, note, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
        [date, category, cents, note, 'created', 'updated'],
      );
    await insert('2026-03-10', 'dining', 1250, 'Lunch');
    await insert('2026-03-11', 'rent', 80000, null);
    const gone = await insert('2026-03-12', 'dining', 5, null);
    await driver.run('DELETE FROM movements WHERE id = ?', [gone.lastId]);
    await insert('2026-04-01', 'salary', 300000, null);
    await driver.run("INSERT INTO settings (key, value) VALUES ('person', 'alice')");
    await driver.run(
      "INSERT INTO exports (month, exported_at, row_count, checksum) VALUES ('2026-03', 'x', 2, 'abc')",
    );
    return driver;
  }

  it('keeps ids, data and settings, drops the export records, and gives every movement its own sync id', async () => {
    const driver = await versionOne();
    const storage = await SqliteStorage.open(driver);

    const march = await storage.listMovements('2026-03');
    expect(march.map((m) => [m.id, m.category, m.amountCents, m.note])).toEqual([
      [2, 'rent', 80000, null],
      [1, 'dining', 1250, 'Lunch'],
    ]);
    expect((await storage.listMovements('2026-04')).map((m) => m.id)).toEqual([4]);
    expect(await storage.getSetting('person')).toBe('alice');
    const tables = await driver.all("SELECT name FROM sqlite_master WHERE name = 'exports'");
    expect(tables).toEqual([]);

    const rows = await driver.all('SELECT id, sync_id, created_at, updated_at FROM movements');
    const syncIds = rows.map((r) => String(r.sync_id));
    expect(syncIds.every((id) => UUID.test(id))).toBe(true);
    expect(new Set(syncIds).size).toBe(3);
    expect(rows.every((r) => r.created_at === 'created' && r.updated_at === 'updated')).toBe(true);
  });

  it('queues every existing movement as an upsert, oldest first', async () => {
    const storage = await SqliteStorage.open(await versionOne());
    const ops = await storage.listPendingOperations(100);
    expect(ops.map((o) => [o.op, o.version, o.movement?.category])).toEqual([
      ['upsert', 1, 'dining'],
      ['upsert', 1, 'rent'],
      ['upsert', 1, 'salary'],
    ]);
    expect(await storage.countOperations()).toEqual({ pending: 3, attention: 0 });
  });

  it('keeps counting ids upward, and runs only once', async () => {
    const driver = await versionOne();
    const storage = await SqliteStorage.open(driver);
    const added = await storage.addMovement({
      date: '2026-05-01',
      category: 'dining',
      amountCents: 1,
      note: null,
    });
    expect(added.id).toBeGreaterThan(4);

    const before = await driver.all('SELECT id, sync_id FROM movements ORDER BY id');
    const again = await SqliteStorage.open(driver);
    expect(await driver.all('SELECT id, sync_id FROM movements ORDER BY id')).toEqual(before);
    expect(await again.countOperations()).toEqual({ pending: 4, attention: 0 });
  });

  it('keeps the date index', async () => {
    const driver = await versionOne();
    await SqliteStorage.open(driver);
    const rows = await driver.all(
      "SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'idx_movements_date'",
    );
    expect(rows).toHaveLength(1);
  });
});

describe('migration 5: pause, end date, ask first and pending movements', () => {
  /** A database as version 4 of the app left it, with a recurring movement that has made a movement. */
  async function versionFour() {
    const { driver } = await openNodeDatabase();
    const sql = MIGRATIONS.filter((m) => m.version <= 4)
      .map((m) => m.sql)
      .join('\n');
    await driver.execute(
      `CREATE TABLE schema_version (version INTEGER PRIMARY KEY);\n${sql}\nINSERT INTO schema_version (version) VALUES (1), (2), (3), (4);`,
    );
    await driver.run(
      `INSERT INTO recurring (category, amount_cents, note, frequency, start_date, next_due, created_at, updated_at)
       VALUES ('Mortgage', 75000, 'Casa', 'monthly', '2026-09-01', '2026-12-01', 'c', 'u')`,
    );
    await driver.run(
      `INSERT INTO movements (sync_id, date, category, amount_cents, note, recurring_id, created_at, updated_at)
       VALUES ('${SYNC_ID}', '2026-11-01', 'Mortgage', 75000, 'Casa', 1, 'c', 'u')`,
    );
    return driver;
  }

  it('keeps existing recurring movements, active, automatic and without an end', async () => {
    const storage = await SqliteStorage.open(await versionFour());
    expect(await storage.listRecurring()).toEqual([
      {
        id: 1,
        category: 'Mortgage',
        amountCents: 75000,
        note: 'Casa',
        frequency: 'monthly',
        startDate: '2026-09-01',
        nextDue: '2026-12-01',
        endDate: null,
        active: true,
        auto: true,
      },
    ]);
    // The movement it made is still linked to it.
    expect((await storage.getMovement(1))?.recurringId).toBe(1);
    expect(await storage.listPending()).toEqual([]);
  });

  it('now allows a recurring movement without an amount, and ids continue', async () => {
    const storage = await SqliteStorage.open(await versionFour());
    const added = await storage.addRecurring({
      category: 'Electricity',
      amountCents: null,
      note: null,
      frequency: 'monthly',
      startDate: '2026-11-05',
      endDate: null,
      active: true,
      auto: false,
    });
    expect(added.id).toBe(2);
    expect(added.amountCents).toBeNull();
  });
});
