import { CapacitorSQLite, SQLiteConnection } from '@capacitor-community/sqlite';
import type { SqlDriver, SqlValue } from './sqlite.ts';

const DATABASE = 'cashflow';

/**
 * Opens the app's database through the Capacitor SQLite plugin and adapts it to
 * SqlDriver. Only runs on the phone, so it is verified by installing the APK,
 * not by unit tests. Schema versioning is done by SqliteStorage, so the
 * plugin's own version is fixed at 1 and its upgrade mechanism is not used.
 */
export async function openCapacitorDriver(): Promise<SqlDriver> {
  const sqlite = new SQLiteConnection(CapacitorSQLite);
  const consistent = (await sqlite.checkConnectionsConsistency()).result;
  const exists = (await sqlite.isConnection(DATABASE, false)).result;
  const db =
    consistent && exists
      ? await sqlite.retrieveConnection(DATABASE, false)
      : await sqlite.createConnection(DATABASE, false, 'no-encryption', 1, false);
  await db.open();

  return {
    async execute(script: string): Promise<void> {
      await db.execute(script, true);
    },
    async batch(statements: { sql: string; params?: SqlValue[] }[]): Promise<void> {
      await db.executeSet(
        statements.map(({ sql, params = [] }) => ({ statement: sql, values: params })),
        true,
      );
    },
    async run(sql: string, params: SqlValue[] = []) {
      const result = await db.run(sql, params, true);
      return {
        changes: result.changes?.changes ?? 0,
        lastId: result.changes?.lastId ?? null,
      };
    },
    async all(sql: string, params: SqlValue[] = []) {
      const result = await db.query(sql, params);
      return (result.values ?? []) as Record<string, unknown>[];
    },
  };
}
