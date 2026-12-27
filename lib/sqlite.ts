import Database from '@tauri-apps/plugin-sql';
import { appLocalDataDir, join } from '@tauri-apps/api/path';

export type SqlBindValue = string | number | boolean | null | Uint8Array;

const isTauri = () =>
  typeof window !== 'undefined' &&
  ('__TAURI_INTERNALS__' in window || '__TAURI__' in window);

let dbPromise: Promise<Database> | null = null;
let writeQueue: Promise<unknown> = Promise.resolve();

export class SqliteUnavailableError extends Error {
  readonly code = 'SQLITE_UNAVAILABLE';

  constructor(message = 'SQLite solo está disponible en la aplicación de escritorio.') {
    super(message);
    this.name = 'SqliteUnavailableError';
  }
}

export function isSqliteRuntimeAvailable(): boolean {
  return isTauri();
}

export function isSqliteUnavailableError(error: unknown): boolean {
  return (
    error instanceof Error &&
    ((error as { code?: unknown }).code === 'SQLITE_UNAVAILABLE' ||
      error.name === 'SqliteUnavailableError')
  );
}

export function isSqliteRetryableError(err: unknown): boolean {
  const message =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message)
          : String(err ?? '');
  const normalized = message.toLowerCase();
  return (
    normalized.includes('database is locked') ||
    normalized.includes('sqlite_busy') ||
    normalized.includes('code: 5') ||
    normalized.includes('locked') ||
    normalized.includes('busy')
  );
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export async function withSqliteRetry<T>(
  operation: () => Promise<T>,
  maxRetries = 5,
): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await operation();
    } catch (err) {
      if (!isSqliteRetryableError(err) || attempt >= maxRetries) {
        throw err;
      }
      const delayMs = Math.min(800, 75 * Math.pow(1.6, attempt));
      attempt += 1;
      await sleepMs(delayMs);
    }
  }
}

export function enqueueSqliteWrite<T>(task: () => Promise<T>): Promise<T> {
  const runTask = () => withSqliteRetry(task);
  const next = writeQueue.then(runTask, runTask);
  writeQueue = next.catch(() => undefined);
  return next;
}

export type SqliteSaveResult = { success: boolean; error?: unknown };

/**
 * Encola una escritura compuesta de varias sentencias (sin transacciones manuales).
 * `@tauri-apps/plugin-sql` usa un pool de conexiones: `BEGIN`/`COMMIT` en llamadas
 * separadas pueden caer en conexiones distintas y romper (`no transaction is active`).
 * La serialización de la cola + auto-commit por sentencia mantienen la integridad.
 *
 * Los errores de lock/busy se relanzan para que `withSqliteRetry` reintente la tarea
 * completa; cualquier otro error se reporta como fallo sin romper la cola.
 */
export function enqueueSqliteSave(task: () => Promise<void>): Promise<SqliteSaveResult> {
  return enqueueSqliteWrite(async () => {
    try {
      await task();
      return { success: true };
    } catch (error) {
      if (isSqliteRetryableError(error)) throw error;
      return { success: false, error };
    }
  });
}

const SQLITE_ID_CHUNK = 400;

/**
 * Borra las filas que ya no existen en memoria sin usar `NOT IN (...)` con miles de
 * parámetros (SQLite limita las variables por sentencia). Se ejecuta al final de cada
 * escritura para conservar la integridad sin transacciones manuales.
 */
export async function deleteSqliteOrphans(
  db: Database,
  table: string,
  column: string,
  keepValues: string[],
): Promise<void> {
  const keep = new Set(keepValues);
  const rows = await db.select<Record<string, unknown>[]>(
    `SELECT ${column} AS value FROM ${table}`,
  );
  const orphans = rows
    .map((row) => row.value)
    .filter((value): value is string => typeof value === 'string' && !keep.has(value));

  for (let index = 0; index < orphans.length; index += SQLITE_ID_CHUNK) {
    const chunk = orphans.slice(index, index + SQLITE_ID_CHUNK);
    const placeholders = chunk.map((_, position) => `$${position + 1}`).join(', ');
    await db.execute(`DELETE FROM ${table} WHERE ${column} IN (${placeholders})`, chunk);
  }
}

export async function getDb(): Promise<Database> {
  if (!isTauri()) {
    // Antes se devolvía una base "no-op" que hacía creer que las lecturas
    // eran vacías y que las escrituras se guardaban. Ahora el modo web debe
    // usar explícitamente su respaldo local o reportar que no puede persistir.
    throw new SqliteUnavailableError();
  }

  if (dbPromise) return dbPromise;

  dbPromise = (async () => {
    const rawPath = await join(await appLocalDataDir(), 'depa_data.db');
    const safePath = rawPath.replace(/\\/g, '/');
    const dbUrl = `sqlite:${safePath}`;

    // El esquema lo gestionan las migraciones de `src-tauri/src/lib.rs` (v1..v17)
    // al cargar la base; las tablas de entrenamiento las asegura `lib/workoutStorage.ts`.
    // No duplicar `CREATE TABLE` aquí para evitar divergencias con esas migraciones.
    const db = await Database.load(dbUrl);

    // Configuración de rendimiento y concurrencia
    try {
      await db.execute('PRAGMA journal_mode = WAL;');
    } catch {
      // Ignorar si no puede modificarse en este estado de conexión
    }
    try {
      await db.execute('PRAGMA synchronous = NORMAL;');
    } catch {
      // Ignorar si no aplica
    }
    try {
      await db.execute('PRAGMA busy_timeout = 5000;');
    } catch {
      // Ignorar si no aplica
    }

    return db;
  })().catch((error) => {
    dbPromise = null;
    console.error('❌ Error crítico al inicializar SQLite:', error);
    throw error;
  });

  return dbPromise;
}

export interface SqliteTableSnapshot {
  table: string;
  columns: string[];
  rows: Record<string, unknown>[];
}

export interface SqliteStateSnapshot {
  tables: SqliteTableSnapshot[];
  prefs: {
    keys: string[];
    rows: Array<{ key: string; value: string }>;
  } | null;
}

export interface SqliteSnapshotOptions {
  tables: readonly string[];
  prefKeys?: readonly string[];
}

function quoteIdentifier(identifier: string): string {
  return `"${identifier.replace(/"/g, '""')}"`;
}

/**
 * Toma una foto de las tablas indicadas para poder restaurarlas si una
 * escritura compuesta falla a mitad de camino. Es la base de la estrategia de
 * rollback por compensación, necesaria porque el pool de plugin-sql no permite
 * garantizar que BEGIN/COMMIT viajen por la misma conexión.
 */
export async function snapshotSqliteState(
  db: Database,
  options: SqliteSnapshotOptions,
): Promise<SqliteStateSnapshot> {
  const tables: SqliteTableSnapshot[] = [];

  for (const table of options.tables) {
    const info = await db.select<Array<{ name?: unknown }>>(
      `PRAGMA table_info(${quoteIdentifier(table)})`,
    );
    const columns = Array.isArray(info)
      ? info
          .map((entry) => (typeof entry?.name === 'string' ? entry.name : ''))
          .filter((name): name is string => Boolean(name))
      : [];
    if (columns.length === 0) {
      tables.push({ table, columns: [], rows: [] });
      continue;
    }
    const rows = await db.select<Record<string, unknown>[]>(
      `SELECT * FROM ${quoteIdentifier(table)}`,
    );
    tables.push({
      table,
      columns,
      rows: Array.isArray(rows) ? rows.map((row) => ({ ...row })) : [],
    });
  }

  let prefs: SqliteStateSnapshot['prefs'] = null;
  if (options.prefKeys && options.prefKeys.length > 0) {
    const keys = Array.from(new Set(options.prefKeys));
    const placeholders = keys.map((_, index) => `$${index + 1}`).join(', ');
    let rows: Array<{ key: string; value: string }> = [];
    try {
      const raw = await db.select<Array<{ key?: unknown; value?: unknown }>>(
        `SELECT key, value FROM app_prefs WHERE key IN (${placeholders})`,
        keys,
      );
      rows = (Array.isArray(raw) ? raw : [])
        .filter(
          (row): row is { key: string; value: string } =>
            typeof row?.key === 'string' && typeof row?.value === 'string',
        )
        .map((row) => ({ key: row.key, value: row.value }));
    } catch {
      // La tabla app_prefs puede no existir todavía en una instalación nueva.
      rows = [];
    }
    prefs = { keys, rows };
  }

  return { tables, prefs };
}

/** Restaura una foto previa de SQLite (rollback por compensación). */
export async function restoreSqliteState(
  db: Database,
  snapshot: SqliteStateSnapshot,
): Promise<void> {
  for (const tableSnapshot of snapshot.tables) {
    if (!tableSnapshot.table || tableSnapshot.columns.length === 0) continue;
    const table = quoteIdentifier(tableSnapshot.table);
    await db.execute(`DELETE FROM ${table}`);
    if (tableSnapshot.rows.length === 0) continue;

    const columns = tableSnapshot.columns.map(quoteIdentifier);
    const placeholders = tableSnapshot.columns
      .map((_, index) => `$${index + 1}`)
      .join(', ');
    const insertSql = `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})`;

    for (const row of tableSnapshot.rows) {
      const values = tableSnapshot.columns.map((column) => {
        const value = row[column];
        return value === undefined ? null : value;
      });
      await db.execute(insertSql, values);
    }
  }

  if (snapshot.prefs && snapshot.prefs.keys.length > 0) {
    const keys = snapshot.prefs.keys;
    const placeholders = keys.map((_, index) => `$${index + 1}`).join(', ');
    await db.execute(`DELETE FROM app_prefs WHERE key IN (${placeholders})`, keys);
    for (const row of snapshot.prefs.rows) {
      await db.execute(
        'INSERT INTO app_prefs (key, value) VALUES ($1, $2)',
        [row.key, row.value],
      );
    }
  }
}
