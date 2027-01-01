/**
 * The database schema as an ordered list of migrations. Each runs once, in a
 * single transaction together with the row that records it, so a failed
 * migration leaves the database unchanged. Never edit a migration that has
 * shipped: add a new one. The month of a movement is SUBSTR(date, 1, 7) and is
 * never stored twice; the direction comes from the category.
 */
export const MIGRATIONS: readonly { version: number; sql: string }[] = [
  {
    version: 1,
    sql: `
CREATE TABLE movements (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  date         TEXT    NOT NULL CHECK (date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  category     TEXT    NOT NULL CHECK (category <> ''),
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  note         TEXT,
  created_at   TEXT    NOT NULL,
  updated_at   TEXT    NOT NULL
);
CREATE INDEX idx_movements_date ON movements (date);
CREATE TABLE exports (
  month       TEXT    PRIMARY KEY,
  exported_at TEXT    NOT NULL,
  row_count   INTEGER NOT NULL CHECK (row_count >= 0),
  checksum    TEXT    NOT NULL
);
CREATE TABLE settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);`,
  },
  {
    // Sync to household-app (docs/design/sync.md). Every
    // movement gets a permanent sync_id, so the movements table is rebuilt
    // (SQLite cannot add a NOT NULL UNIQUE column in place): ids, order and data
    // are kept, and each existing row gets a random version 4 UUID. The outbox
    // lists what still has to be sent, one row per movement; everything that
    // already exists is queued as an upsert.
    version: 2,
    sql: `
CREATE TABLE movements_new (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  sync_id      TEXT    NOT NULL UNIQUE CHECK (sync_id GLOB '????????-????-????-????-????????????'),
  date         TEXT    NOT NULL CHECK (date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  category     TEXT    NOT NULL CHECK (category <> ''),
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  note         TEXT,
  synced_at    TEXT,
  created_at   TEXT    NOT NULL,
  updated_at   TEXT    NOT NULL
);
INSERT INTO movements_new (id, sync_id, date, category, amount_cents, note, created_at, updated_at)
SELECT id,
  lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' ||
    substr(lower(hex(randomblob(2))), 2) || '-' || substr('89ab', 1 + (abs(random()) % 4), 1) ||
    substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6))),
  date, category, amount_cents, note, created_at, updated_at
FROM movements ORDER BY id;
DROP TABLE movements;
ALTER TABLE movements_new RENAME TO movements;
CREATE INDEX idx_movements_date ON movements (date);
CREATE TABLE sync_outbox (
  seq       INTEGER PRIMARY KEY AUTOINCREMENT,
  sync_id   TEXT    NOT NULL UNIQUE,
  op        TEXT    NOT NULL CHECK (op IN ('upsert', 'delete')),
  version   INTEGER NOT NULL CHECK (version >= 1),
  attempted INTEGER NOT NULL DEFAULT 0 CHECK (attempted IN (0, 1)),
  status    TEXT    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'attention')),
  reason    TEXT,
  queued_at TEXT    NOT NULL
);
INSERT INTO sync_outbox (sync_id, op, version, queued_at)
SELECT sync_id, 'upsert', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now') FROM movements ORDER BY id;`,
  },
  {
    // The CSV export is gone (sync replaced it), so the record of exported
    // months has no use any more.
    version: 3,
    sql: 'DROP TABLE exports;',
  },
  {
    // Recurring movements (docs/design/cashflow.md, "Recurring movements"). Local to the
    // phone, never sent. next_due moves forward in the same transaction that
    // creates a movement, so a date is created once. movements.recurring_id
    // links a created movement to its recurring movement; it is cleared when
    // the recurring movement is deleted.
    version: 4,
    sql: `
CREATE TABLE recurring (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  category     TEXT    NOT NULL CHECK (category <> ''),
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  note         TEXT,
  frequency    TEXT    NOT NULL CHECK (frequency IN ('monthly', 'yearly')),
  start_date   TEXT    NOT NULL CHECK (start_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  next_due     TEXT    NOT NULL CHECK (next_due GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  created_at   TEXT    NOT NULL,
  updated_at   TEXT    NOT NULL
);
ALTER TABLE movements ADD COLUMN recurring_id INTEGER;
CREATE INDEX idx_movements_recurring ON movements (recurring_id);`,
  },
  {
    // Pause, end date and "ask first" for recurring movements, and the pending
    // movements that ask-first ones make. The amount may now be missing, which a
    // CHECK cannot be loosened for in place, so the table is rebuilt (ids and data
    // kept; every existing one is active, automatic and without an end).
    version: 5,
    sql: `
CREATE TABLE recurring_new (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  category     TEXT    NOT NULL CHECK (category <> ''),
  amount_cents INTEGER CHECK (amount_cents IS NULL OR amount_cents > 0),
  note         TEXT,
  frequency    TEXT    NOT NULL CHECK (frequency IN ('monthly', 'yearly')),
  start_date   TEXT    NOT NULL CHECK (start_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  next_due     TEXT    NOT NULL CHECK (next_due GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  end_date     TEXT    CHECK (end_date IS NULL OR end_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  active       INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  auto         INTEGER NOT NULL DEFAULT 1 CHECK (auto IN (0, 1)),
  created_at   TEXT    NOT NULL,
  updated_at   TEXT    NOT NULL
);
INSERT INTO recurring_new (id, category, amount_cents, note, frequency, start_date, next_due, created_at, updated_at)
SELECT id, category, amount_cents, note, frequency, start_date, next_due, created_at, updated_at
FROM recurring ORDER BY id;
DROP TABLE recurring;
ALTER TABLE recurring_new RENAME TO recurring;
CREATE TABLE pending_recurring (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  recurring_id INTEGER NOT NULL,
  due_date     TEXT    NOT NULL CHECK (due_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  created_at   TEXT    NOT NULL,
  UNIQUE (recurring_id, due_date)
);`,
  },
  {
    // Where an expense's money went (savings account, instruments, credit payment), as JSON.
    // Empty for every movement that exists: nothing was said about it.
    version: 6,
    sql: 'ALTER TABLE movements ADD COLUMN detail TEXT;',
  },
  {
    // What a recurring movement knows beforehand about where its money goes, as JSON.
    version: 7,
    sql: 'ALTER TABLE recurring ADD COLUMN detail TEXT;',
  },
  {
    // Tags on a movement (up to 3, see tags.ts), as a JSON list. Empty for every movement that
    // exists: nothing was tagged.
    version: 8,
    sql: 'ALTER TABLE movements ADD COLUMN tags TEXT;',
  },
  {
    // The tags a recurring movement gives to each movement it creates (same JSON as above).
    version: 9,
    sql: 'ALTER TABLE recurring ADD COLUMN tags TEXT;',
  },
];

/** The schema version a fully migrated database has. */
export const SCHEMA_VERSION = MIGRATIONS[MIGRATIONS.length - 1].version;
