import { deleteSqliteOrphans, enqueueSqliteSave, getDb, withSqliteRetry } from './sqlite';
import {
  assertStorageLoadSucceeded,
  clearStorageLoadFailure,
  recordStorageLoadFailure,
} from './storageHealth';
import type {
  HealthLog,
  HealthMeal,
  HealthMealType,
  HealthRecord,
  HealthRecordKind,
  HealthRecordStatus,
} from './types';

export const LS_HEALTH_KEY = 'depa.health.v1';

const VALID_MEAL_TYPES: ReadonlySet<HealthMealType> = new Set([
  'desayuno',
  'almuerzo',
  'merienda',
  'cena',
  'snack',
]);

const VALID_RECORD_KINDS: ReadonlySet<HealthRecordKind> = new Set([
  'turno',
  'control',
  'medicacion',
]);

const VALID_RECORD_STATUSES: ReadonlySet<HealthRecordStatus> = new Set([
  'pendiente',
  'activo',
  'realizado',
  'cancelado',
]);

export interface HealthData {
  meals: HealthMeal[];
  logs: HealthLog[];
  records: HealthRecord[];
}

export interface StorageWriteResult {
  success: boolean;
  error?: unknown;
}

function isTauriEnv(): boolean {
  return (
    typeof window !== 'undefined' &&
    ('__TAURI_INTERNALS__' in window || '__TAURI__' in window)
  );
}

const emptyHealthData = (): HealthData => ({ meals: [], logs: [], records: [] });

function isValidDateKey(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function parseIngredients(raw: unknown): string[] {
  let values: unknown[] = [];
  if (Array.isArray(raw)) {
    values = raw;
  } else if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) values = parsed;
    } catch {
      values = raw.split(',');
    }
  }

  return Array.from(
    new Set(
      values
        .map((value) => (typeof value === 'string' ? value.trim().slice(0, 80) : ''))
        .filter(Boolean),
    ),
  ).slice(0, 40);
}

export function normalizeHealthMeal(raw: unknown): HealthMeal | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;

  const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim() : '';
  if (!id) return null;

  const title = typeof r.title === 'string' ? r.title.trim().slice(0, 160) : '';
  if (!title) return null;

  const mealType: HealthMealType = VALID_MEAL_TYPES.has(r.mealType as HealthMealType)
    ? (r.mealType as HealthMealType)
    : 'almuerzo';

  const now = Date.now();
  const createdAt =
    typeof r.createdAt === 'number' && Number.isFinite(r.createdAt) && r.createdAt > 0
      ? r.createdAt
      : now;

  return {
    id,
    title,
    mealType,
    isFavoriteRecipe: r.isFavoriteRecipe === true || r.isFavoriteRecipe === 1,
    isHealthy: r.isHealthy === undefined ? true : r.isHealthy === true || r.isHealthy === 1,
    ingredients: parseIngredients(r.ingredients ?? r.ingredientsJson),
    prepMinutes: clampInt(r.prepMinutes, 0, 1440, 0),
    date: isValidDateKey(r.date) ? r.date : new Date(now).toISOString().slice(0, 10),
    notes: typeof r.notes === 'string' ? r.notes.slice(0, 2000) : '',
    createdAt,
  };
}

export function normalizeHealthLog(raw: unknown): HealthLog | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;

  const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim() : '';
  if (!id) return null;

  const now = Date.now();
  const createdAt =
    typeof r.createdAt === 'number' && Number.isFinite(r.createdAt) && r.createdAt > 0
      ? r.createdAt
      : now;

  const rawSleep = Number(r.sleepHours);
  const rawWeight = Number(r.weightKg);

  return {
    id,
    date: isValidDateKey(r.date) ? r.date : new Date(now).toISOString().slice(0, 10),
    waterGlasses: clampInt(r.waterGlasses, 0, 30, 0),
    sleepHours: Number.isFinite(rawSleep) ? Math.max(0, Math.min(24, rawSleep)) : 0,
    energyLevel: clampInt(r.energyLevel, 1, 5, 3),
    weightKg:
      r.weightKg !== null && r.weightKg !== undefined && Number.isFinite(rawWeight) && rawWeight > 0
        ? rawWeight
        : null,
    notes: typeof r.notes === 'string' ? r.notes.slice(0, 2000) : '',
    createdAt,
  };
}

export function normalizeHealthRecord(raw: unknown): HealthRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;

  const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim() : '';
  if (!id) return null;

  const title = typeof r.title === 'string' ? r.title.trim().slice(0, 160) : '';
  if (!title) return null;

  const kind: HealthRecordKind = VALID_RECORD_KINDS.has(r.kind as HealthRecordKind)
    ? (r.kind as HealthRecordKind)
    : 'turno';
  const status: HealthRecordStatus = VALID_RECORD_STATUSES.has(r.status as HealthRecordStatus)
    ? (r.status as HealthRecordStatus)
    : 'pendiente';

  const now = Date.now();
  const createdAt =
    typeof r.createdAt === 'number' && Number.isFinite(r.createdAt) && r.createdAt > 0
      ? r.createdAt
      : now;

  return {
    id,
    kind,
    title,
    specialtyOrSchedule: typeof r.specialtyOrSchedule === 'string'
      ? r.specialtyOrSchedule.trim().slice(0, 160)
      : '',
    date: isValidDateKey(r.date) ? r.date : new Date(now).toISOString().slice(0, 10),
    status,
    notes: typeof r.notes === 'string' ? r.notes.slice(0, 2000) : '',
    createdAt,
  };
}

function normalizeList<T>(raw: unknown, normalize: (entry: unknown) => T | null): T[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(normalize).filter((entry): entry is T => entry !== null);
}

export function normalizeHealthData(raw: unknown): HealthData {
  if (!raw || typeof raw !== 'object') return emptyHealthData();
  const r = raw as Record<string, unknown>;
  return {
    meals: normalizeList(r.meals, normalizeHealthMeal),
    logs: normalizeList(r.logs, normalizeHealthLog),
    records: normalizeList(r.records, normalizeHealthRecord),
  };
}

function readMirror(): HealthData | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LS_HEALTH_KEY);
    if (!raw) return null;
    return normalizeHealthData(JSON.parse(raw));
  } catch (error) {
    recordStorageLoadFailure('health', error);
    return null;
  }
}

export async function loadHealth(): Promise<HealthData> {
  if (!isTauriEnv()) {
    if (typeof window === 'undefined') {
      clearStorageLoadFailure('health');
      return emptyHealthData();
    }
    try {
      const raw = window.localStorage.getItem(LS_HEALTH_KEY);
      if (!raw) {
        clearStorageLoadFailure('health');
        return emptyHealthData();
      }
      const parsed = normalizeHealthData(JSON.parse(raw));
      clearStorageLoadFailure('health');
      return parsed;
    } catch (error) {
      recordStorageLoadFailure('health', error);
      return emptyHealthData();
    }
  }

  try {
    const db = await getDb();
    const [mealRows, logRows, recordRows] = await withSqliteRetry(() =>
      Promise.all([
        db.select<Record<string, unknown>[]>('SELECT * FROM health_meals ORDER BY date DESC, createdAt DESC'),
        db.select<Record<string, unknown>[]>('SELECT * FROM health_logs ORDER BY date DESC'),
        db.select<Record<string, unknown>[]>('SELECT * FROM health_records ORDER BY date ASC, createdAt DESC'),
      ]),
    );

    if (mealRows.length > 0 || logRows.length > 0 || recordRows.length > 0) {
      clearStorageLoadFailure('health');
      return {
        meals: normalizeList(mealRows, normalizeHealthMeal),
        logs: normalizeList(logRows, normalizeHealthLog),
        records: normalizeList(recordRows, normalizeHealthRecord),
      };
    }

    // Primera ejecución en Tauri: migra el espejo de localStorage si existe.
    const mirror = readMirror();
    clearStorageLoadFailure('health');
    return mirror ?? emptyHealthData();
  } catch (error) {
    console.error('Error cargando salud desde SQLite:', error);
    recordStorageLoadFailure('health', error);
    return emptyHealthData();
  }
}

async function replaceTable(
  db: Awaited<ReturnType<typeof getDb>>,
  table: string,
  ids: string[],
): Promise<void> {
  await deleteSqliteOrphans(db, table, 'id', ids);
}

export async function saveHealth(data: HealthData): Promise<StorageWriteResult> {
  try {
    assertStorageLoadSucceeded('health');
  } catch (error) {
    return { success: false, error };
  }
  // Mirror to localStorage even in Tauri: the automatic backup reads localStorage.
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LS_HEALTH_KEY, JSON.stringify(data));
    } catch (error) {
      if (!isTauriEnv()) return { success: false, error };
    }
  }

  if (!isTauriEnv()) return { success: true };

  try {
    const result = await enqueueSqliteSave(async () => {
      const db = await getDb();

      for (const meal of data.meals) {
        await db.execute(
          `INSERT INTO health_meals (
             id, title, mealType, isFavoriteRecipe, isHealthy, ingredientsJson, prepMinutes,
             date, notes, createdAt
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
           ON CONFLICT(id) DO UPDATE SET
             title = excluded.title,
             mealType = excluded.mealType,
             isFavoriteRecipe = excluded.isFavoriteRecipe,
             isHealthy = excluded.isHealthy,
             ingredientsJson = excluded.ingredientsJson,
             prepMinutes = excluded.prepMinutes,
             date = excluded.date,
             notes = excluded.notes`,
          [
            meal.id,
            meal.title,
            meal.mealType,
            meal.isFavoriteRecipe ? 1 : 0,
            meal.isHealthy ? 1 : 0,
            JSON.stringify(meal.ingredients),
            meal.prepMinutes,
            meal.date,
            meal.notes,
            meal.createdAt,
          ],
        );
      }

      for (const log of data.logs) {
        await db.execute(
          `INSERT INTO health_logs (
             id, date, waterGlasses, sleepHours, energyLevel, weightKg, notes, createdAt
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           ON CONFLICT(id) DO UPDATE SET
             date = excluded.date,
             waterGlasses = excluded.waterGlasses,
             sleepHours = excluded.sleepHours,
             energyLevel = excluded.energyLevel,
             weightKg = excluded.weightKg,
             notes = excluded.notes`,
          [
            log.id,
            log.date,
            log.waterGlasses,
            log.sleepHours,
            log.energyLevel,
            log.weightKg,
            log.notes,
            log.createdAt,
          ],
        );
      }

      for (const record of data.records) {
        await db.execute(
          `INSERT INTO health_records (
             id, kind, title, specialtyOrSchedule, date, status, notes, createdAt
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           ON CONFLICT(id) DO UPDATE SET
             kind = excluded.kind,
             title = excluded.title,
             specialtyOrSchedule = excluded.specialtyOrSchedule,
             date = excluded.date,
             status = excluded.status,
             notes = excluded.notes`,
          [
            record.id,
            record.kind,
            record.title,
            record.specialtyOrSchedule,
            record.date,
            record.status,
            record.notes,
            record.createdAt,
          ],
        );
      }

      // La purga de huérfanos va al final: si algo falla antes, no se pierden filas.
      await replaceTable(db, 'health_meals', data.meals.map((meal) => meal.id));
      await replaceTable(db, 'health_logs', data.logs.map((log) => log.id));
      await replaceTable(db, 'health_records', data.records.map((record) => record.id));
    });
    if (!result.success) console.error('Error guardando salud en SQLite:', result.error);
    return result;
  } catch (error) {
    console.error('Error guardando salud en SQLite:', error);
    return { success: false, error };
  }
}
