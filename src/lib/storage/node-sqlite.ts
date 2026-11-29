import type { SqlDriver, SqlValue } from './sqlite.ts';

// Node's built-in SQLite (node:sqlite), described by the few members used here
// so the project needs no Node type package. For tests only.
interface NodeStatement {
  run(...params: SqlValue[]): { changes: number | bigint; lastInsertRowid: number | bigint };
  all(...params: SqlValue[]): Record<string, unknown>[];
}
export interface NodeDatabase {
  exec(sql: string): void;
  prepare(sql: string): NodeStatement;
  close(): void;
}

/** Opens a Node SQLite database (in memory by default) as a SqlDriver. */
export async function openNodeDatabase(path = ':memory:'): Promise<{
  driver: SqlDriver;
  db: NodeDatabase;
}> {
  const specifier = 'node:sqlite';
  const { DatabaseSync } = (await import(/* @vite-ignore */ specifier)) as {
    DatabaseSync: new (path: string) => NodeDatabase;
  };
  const db = new DatabaseSync(path);
  const driver: SqlDriver = {
    async execute(script) {
      // The phone's plugin runs a script in one transaction; do the same.
      db.exec('BEGIN');
      try {
        db.exec(script);
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    async batch(statements) {
      db.exec('BEGIN');
      try {
        for (const { sql, params = [] } of statements) db.prepare(sql).run(...params);
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    async run(sql, params = []) {
      const result = db.prepare(sql).run(...params);
      return { changes: Number(result.changes), lastId: Number(result.lastInsertRowid) };
    },
    async all(sql, params = []) {
      return db.prepare(sql).all(...params);
    },
  };
  return { driver, db };
}
