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
      select: async <T>(_query: string, _bindValues?: unknown[]): Promise<T> =>
        [] as unknown as T,
      execute: async (_query: string, _bindValues?: unknown[]) => ({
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

    await db.execute(`
      CREATE TABLE IF NOT EXISTS app_prefs (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `);

    await db.execute(`
      CREATE TABLE IF NOT EXISTS items (
        id TEXT PRIMARY KEY, name TEXT, category TEXT, subcategory TEXT, price REAL,
        currency TEXT DEFAULT 'ARS', priority TEXT, bought INTEGER, wishlist INTEGER,
        createdAt INTEGER, purchaseUrl TEXT, imageUrl TEXT, imageData TEXT, storeName TEXT,
        storeLocation TEXT, dimensions TEXT, installments TEXT, purchaseMonth TEXT,
        notes TEXT, brand TEXT, model TEXT, color TEXT, warranty TEXT, orderNumber TEXT,
        options TEXT, person TEXT, environment TEXT
      );
    `);

    await db.execute(`CREATE TABLE IF NOT EXISTS categories (name TEXT PRIMARY KEY);`);

    await db.execute(`
      CREATE TABLE IF NOT EXISTS accounts (
        id TEXT PRIMARY KEY, name TEXT, type TEXT, balance REAL, currency TEXT DEFAULT 'ARS',
        color TEXT, closingDay INTEGER, dueDay INTEGER, createdAt INTEGER
      );
    `);

    await db.execute(`
      CREATE TABLE IF NOT EXISTS transactions (
        id TEXT PRIMARY KEY, accountId TEXT, destinationAccountId TEXT, type TEXT,
        amount REAL, date INTEGER, category TEXT, notes TEXT, linkedItemId TEXT
      );
    `);

    await db.execute(`
      CREATE TABLE IF NOT EXISTS savings_goals (
        id TEXT PRIMARY KEY, name TEXT, targetAmount REAL, currentAmount REAL,
        deadline TEXT, color TEXT, createdAt INTEGER
      );
    `);

    await db.execute(`
      CREATE TABLE IF NOT EXISTS debts (
        id TEXT PRIMARY KEY, title TEXT, creditor TEXT, totalAmount REAL, paidAmount REAL,
        currency TEXT DEFAULT 'ARS', dueDate TEXT, priority TEXT, notes TEXT, createdAt INTEGER
      );
    `);

    await db.execute(`
      CREATE TABLE IF NOT EXISTS recurring_expenses (
        id TEXT PRIMARY KEY, name TEXT, category TEXT, amount REAL, currency TEXT DEFAULT 'ARS',
        taxPercent REAL DEFAULT 0, dueDay INTEGER, frequency TEXT, accountId TEXT,
        active INTEGER DEFAULT 1, lastPaidMonth TEXT, notes TEXT, createdAt INTEGER
      );
    `);

    await db.execute(`
      CREATE TABLE IF NOT EXISTS notes (
        id TEXT PRIMARY KEY, title TEXT, content TEXT, checklist TEXT, isChecklist INTEGER,
        color TEXT, pinned INTEGER, archived INTEGER, tags TEXT, createdAt INTEGER, updatedAt INTEGER
      );
    `);

    await db.execute(`
      CREATE TABLE IF NOT EXISTS study_items (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL DEFAULT 'course',
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'pendiente',
        platform TEXT NOT NULL DEFAULT '',
        instructor TEXT NOT NULL DEFAULT '',
        url TEXT NOT NULL DEFAULT '',
        progress INTEGER NOT NULL DEFAULT 0,
        institution TEXT NOT NULL DEFAULT '',
        period TEXT NOT NULL DEFAULT '',
        grade REAL,
        content TEXT NOT NULL DEFAULT '',
        tagsJson TEXT NOT NULL DEFAULT '[]',
        createdAt INTEGER NOT NULL,
        updatedAt INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_study_items_kind ON study_items(kind);
    `);

    await db.execute(`
      CREATE TABLE IF NOT EXISTS personal_projects (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        stackJson TEXT NOT NULL DEFAULT '[]',
        status TEXT NOT NULL DEFAULT 'activo',
        priority TEXT NOT NULL DEFAULT 'media',
        localPath TEXT NOT NULL DEFAULT '',
        repoUrl TEXT NOT NULL DEFAULT '',
        liveUrl TEXT NOT NULL DEFAULT '',
        nextAction TEXT NOT NULL DEFAULT '',
        checklistJson TEXT NOT NULL DEFAULT '[]',
        notes TEXT NOT NULL DEFAULT '',
        createdAt INTEGER NOT NULL,
        updatedAt INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_personal_projects_status ON personal_projects(status);
    `);

    await db.execute(`
      CREATE TABLE IF NOT EXISTS health_meals (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        mealType TEXT NOT NULL DEFAULT 'almuerzo',
        isFavoriteRecipe INTEGER NOT NULL DEFAULT 0,
        isHealthy INTEGER NOT NULL DEFAULT 1,
        ingredientsJson TEXT NOT NULL DEFAULT '[]',
        prepMinutes INTEGER NOT NULL DEFAULT 0,
        date TEXT NOT NULL,
        notes TEXT NOT NULL DEFAULT '',
        createdAt INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_health_meals_date ON health_meals(date);

      CREATE TABLE IF NOT EXISTS health_logs (
        id TEXT PRIMARY KEY,
        date TEXT NOT NULL,
        waterGlasses INTEGER NOT NULL DEFAULT 0,
        sleepHours REAL NOT NULL DEFAULT 0,
        energyLevel INTEGER NOT NULL DEFAULT 3,
        weightKg REAL,
        notes TEXT NOT NULL DEFAULT '',
        createdAt INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_health_logs_date ON health_logs(date);

      CREATE TABLE IF NOT EXISTS health_records (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL DEFAULT 'turno',
        title TEXT NOT NULL,
        specialtyOrSchedule TEXT NOT NULL DEFAULT '',
        date TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pendiente',
        notes TEXT NOT NULL DEFAULT '',
        createdAt INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_health_records_status ON health_records(status);
    `);

    await db.execute(`
      CREATE TABLE IF NOT EXISTS pantry_items (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        aisle TEXT NOT NULL DEFAULT 'almacen',
        status TEXT NOT NULL DEFAULT 'falta',
        quantity REAL NOT NULL DEFAULT 1,
        unit TEXT NOT NULL DEFAULT 'un',
        netContent REAL,
        healthProfile TEXT NOT NULL DEFAULT 'basico',
        dealType TEXT NOT NULL DEFAULT 'normal',
        regularPrice REAL NOT NULL DEFAULT 0,
        unitPrice REAL NOT NULL DEFAULT 0,
        lastPaidPrice REAL,
        bestPrice REAL,
        bestPriceStore TEXT NOT NULL DEFAULT '',
        preferredStore TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        updatedAt INTEGER NOT NULL,
        createdAt INTEGER NOT NULL
      );
    `);

    await db.execute(`
      CREATE TABLE IF NOT EXISTS grocery_receipts (
        id TEXT PRIMARY KEY,
        store TEXT NOT NULL,
        date INTEGER NOT NULL,
        accountId TEXT,
        transactionId TEXT,
        subtotalRegular REAL NOT NULL DEFAULT 0,
        subtotalAfterItemDeals REAL NOT NULL DEFAULT 0,
        extraDiscount REAL NOT NULL DEFAULT 0,
        totalPaid REAL NOT NULL DEFAULT 0,
        totalSaved REAL NOT NULL DEFAULT 0,
        healthySpend REAL NOT NULL DEFAULT 0,
        basicSpend REAL NOT NULL DEFAULT 0,
        treatSpend REAL NOT NULL DEFAULT 0,
        itemsJson TEXT NOT NULL DEFAULT '[]',
        notes TEXT NOT NULL DEFAULT '',
        createdAt INTEGER NOT NULL
      );
    `);

    await db.execute(`
      CREATE TABLE IF NOT EXISTS workout_routines (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        focus TEXT NOT NULL,
        estimatedMinutes INTEGER NOT NULL,
        equipmentJson TEXT NOT NULL,
        exercisesJson TEXT NOT NULL,
        archived INTEGER NOT NULL DEFAULT 0,
        createdAt INTEGER NOT NULL,
        updatedAt INTEGER NOT NULL
      );
    `);

    await db.execute(`
      CREATE TABLE IF NOT EXISTS workout_sessions (
        id TEXT PRIMARY KEY,
        routineId TEXT,
        title TEXT NOT NULL,
        date TEXT NOT NULL,
        durationMinutes INTEGER NOT NULL,
        effort TEXT NOT NULL,
        notes TEXT NOT NULL,
        exercisesJson TEXT NOT NULL,
        createdAt INTEGER NOT NULL
      );
    `);

    return db;
  })().catch((error) => {
    dbPromise = null;
    console.error('❌ Error crítico al inicializar SQLite:', error);
    throw error;
  });

  return dbPromise;
}