import Database from '@tauri-apps/plugin-sql';
import { appLocalDataDir, join } from '@tauri-apps/api/path';

export type SqlBindValue = string | number | boolean | null | Uint8Array;

const isTauri = () =>
  typeof window !== 'undefined' &&
  ('__TAURI_INTERNALS__' in window || '__TAURI__' in window);

let dbPromise: Promise<Database> | null = null;
let writeQueue: Promise<unknown> = Promise.resolve();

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
    window.setTimeout(resolve, ms);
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
    return {
      select: async <T>(): Promise<T> => [] as unknown as T,
      execute: async () => ({
        rowsAffected: 0,
        lastInsertId: 0,
      }),
    } as unknown as Database;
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
