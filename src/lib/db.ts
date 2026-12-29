import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { SCHEMA_SQL } from './schema';

export type SqlParam = string | number | bigint | null | Uint8Array | boolean | undefined;

interface DbState {
  db: DatabaseSync;
  path: string;
  txDepth: number;
  savepoint: number;
}

const globalStore = globalThis as unknown as { __twDbs?: Map<string, DbState> };
if (!globalStore.__twDbs) globalStore.__twDbs = new Map<string, DbState>();

export function getDataDir(): string {
  const dir = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(process.cwd(), 'data');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function getDbPath(): string {
  if (process.env.DB_PATH) return path.resolve(process.env.DB_PATH);
  return path.join(getDataDir(), 'timewrest.db');
}

function cleanParams(params: SqlParam[]): Array<string | number | bigint | null | Uint8Array> {
  return params.map((p) => {
    if (p === undefined) return null;
    if (typeof p === 'boolean') return p ? 1 : 0;
    return p;
  });
}

export function getDb(): DatabaseSync {
  const dbPath = getDbPath();
  const existing = globalStore.__twDbs!.get(dbPath);
  if (existing) return existing.db;
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  db.exec(SCHEMA_SQL);
  globalStore.__twDbs!.set(dbPath, { db, path: dbPath, txDepth: 0, savepoint: 0 });
  return db;
}

function state(): DbState {
  getDb();
  return globalStore.__twDbs!.get(getDbPath())!;
}

export function all<T = Record<string, unknown>>(sql: string, ...params: SqlParam[]): T[] {
  return getDb().prepare(sql).all(...cleanParams(params)) as T[];
}

export function get<T = Record<string, unknown>>(sql: string, ...params: SqlParam[]): T | undefined {
  return getDb().prepare(sql).get(...cleanParams(params)) as T | undefined;
}

export function run(
  sql: string,
  ...params: SqlParam[]
): { changes: number; lastInsertRowid: number } {
  const r = getDb().prepare(sql).run(...cleanParams(params));
  return { changes: Number(r.changes), lastInsertRowid: Number(r.lastInsertRowid) };
}

export function exec(sql: string): void {
  getDb().exec(sql);
}

/**
 * Транзакция. Вложенные вызовы используют SAVEPOINT, поэтому функции пересчёта
 * рейтинга можно безопасно вызывать как внутри внешней транзакции, так и отдельно.
 */
export function withTx<T>(fn: () => T): T {
  const s = state();
  if (s.txDepth === 0) {
    s.db.exec('BEGIN IMMEDIATE');
    s.txDepth = 1;
    try {
      const result = fn();
      s.db.exec('COMMIT');
      return result;
    } catch (err) {
      try {
        s.db.exec('ROLLBACK');
      } catch {
        /* ignore */
      }
      throw err;
    } finally {
      s.txDepth = 0;
    }
  }
  const name = `tw_sp_${++s.savepoint}`;
  s.db.exec(`SAVEPOINT ${name}`);
  s.txDepth++;
  try {
    const result = fn();
    s.db.exec(`RELEASE ${name}`);
    return result;
  } catch (err) {
    try {
      s.db.exec(`ROLLBACK TO ${name}`);
      s.db.exec(`RELEASE ${name}`);
    } catch {
      /* ignore */
    }
    throw err;
  } finally {
    s.txDepth--;
  }
}

/** Полностью снести схему (используется seed-скриптом и тестами). */
export function dropAllTables(): void {
  const db = getDb();
  db.exec('PRAGMA foreign_keys = OFF;');
  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
    .all() as Array<{ name: string }>;
  for (const t of tables) {
    db.exec(`DROP TABLE IF EXISTS "${t.name.replace(/"/g, '""')}"`);
  }
  db.exec('PRAGMA foreign_keys = ON;');
}

/** Закрыть соединение (для тестов/скриптов). */
export function closeDb(): void {
  const s = globalStore.__twDbs!.get(getDbPath());
  if (s) {
    try {
      s.db.close();
    } catch {
      /* ignore */
    }
    globalStore.__twDbs!.delete(getDbPath());
  }
}

export function parseJson<T>(text: string | null | undefined, fallback: T): T {
  if (!text) return fallback;
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}
