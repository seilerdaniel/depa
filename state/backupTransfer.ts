import type {
  Account,
  CalendarEventItem,
  CalendarOverlaySettings,
  Debt,
  DebtItem,
  GroceryReceipt,
  HabitItem,
  Item,
  MealLogEntry,
  PantryItem,
  PersonalProject,
  Prefs,
  RecipeItem,
  RecurringExpense,
  SavingsGoal,
  StudyItem,
  TaskItem,
  TaskList,
  Transaction,
  WeeklyMealPlanSlot,
  WorkoutRoutine,
  WorkoutSession,
} from '@/lib/types';
import type { HomeMaintenanceTask, HomeSpace } from '@/lib/homeCare';
import type { HealthData } from '@/lib/healthStorage';
import type { BackupExportData } from '@/lib/backupTypes';
import type { InitPayload } from './coreStore';
import { LIFESTYLE_RESTORE_EVENT } from '@/lib/events';
import { DEFAULT_CATEGORIES, STORAGE_KEYS } from '@/lib/config';
import {
  normalizeCategoryNames,
  normalizePrefs,
} from '@/lib/utils';
import { mergeItemCategories } from '@/lib/storage';
import { DEFAULT_TASK_LISTS, EXTRA_KEYS, readJson, writeJson } from './storageHelpers';
import { LS_NOTES_KEY, loadNotes, saveNotes } from '@/lib/notesStorage';
import {
  NUTRITION_STORAGE_KEYS,
  loadMealLogs,
  loadRecipes,
  loadWeeklyMealPlan,
} from '@/lib/nutrition';
import {
  DEBTS_STORAGE_KEY,
  loadDebts as loadDebtItems,
} from '@/lib/debts';
import {
  HOME_MAINTENANCE_KEY,
  HOME_SPACES_KEY,
  loadHomeMaintenance,
  loadHomeSpaces,
} from '@/lib/homeCare';
import {
  CALENDAR_OVERLAY_STORAGE_KEY,
  CALENDAR_STORAGE_KEY,
  loadCalendarEvents,
  loadCalendarOverlays,
} from '@/lib/calendarAgenda';
import {
  STUDY_COURSES_SQLITE_KEY,
  STUDY_COURSES_STORAGE_KEY,
  loadStudyCoursesDataSync,
  migrateLegacyStudiesToCourses,
  saveStudyCoursesData,
} from '@/lib/studyCourses';
import { normalizeHabits } from '@/lib/habits';
import { normalizeProjectList } from '@/lib/projectsStorage';
import {
  LS_PROJECT_CATEGORIES_KEY,
  loadProjectCategories,
  normalizeProjectCategories,
} from '@/lib/projectCategories';
import { saveHealth, type StorageWriteResult } from '@/lib/healthStorage';
import { saveStudies } from '@/lib/studiesStorage';
import { saveProjects } from '@/lib/projectsStorage';
import {
  deleteDiskImage,
  isLocalImageRef,
  isTauri,
  persistImageToDisk,
  readDiskImageAsDataUrl,
} from '@/lib/nativeImages';
import {
  getDb,
  isSqliteRuntimeAvailable,
  restoreSqliteState,
  snapshotSqliteState,
  type SqliteStateSnapshot,
} from '@/lib/sqlite';
import {
  BackupValidationError,
  normalizeBackupPayload,
  type NormalizedBackupPayload,
} from '@/lib/backupValidation';
import {
  captureStorageLoadFailures,
  resetStorageLoadFailures,
  restoreStorageLoadFailures,
} from '@/lib/storageHealth';
import {
  WORKOUT_ROUTINES_STORAGE_KEY,
  WORKOUT_SESSIONS_STORAGE_KEY,
} from '@/lib/workoutStorage';

export interface BackupSnapshot {
  items: Item[];
  categories: string[];
  prefs: Prefs;
  accounts: Account[];
  transactions: Transaction[];
  savingsGoals: SavingsGoal[];
  recurringExpenses: RecurringExpense[];
  debts: Debt[];
  calendarEvents?: CalendarEventItem[];
  calendarOverlays?: CalendarOverlaySettings;
  view?: string;
}

export interface BackupWorkoutData {
  routines: WorkoutRoutine[];
  sessions: WorkoutSession[];
}

export interface BackupTransferDeps {
  getSnapshot: () => BackupSnapshot;
  getWorkout: () => BackupWorkoutData;
  setRoutines: (routines: WorkoutRoutine[]) => void;
  setSessions: (sessions: WorkoutSession[]) => void;
  init: (payload: InitPayload) => void;
  savePrefs: (prefs: Prefs) => Promise<unknown> | unknown;
  showToast: (message: string) => void;
}

export class BackupPersistenceError extends Error {
  readonly stage: string;

  constructor(stage: string, cause: unknown) {
    const reason =
      cause instanceof Error ? cause.message : String(cause ?? 'error desconocido');
    super(`No se pudo guardar ${stage}: ${reason}`);
    this.name = 'BackupPersistenceError';
    this.stage = stage;
  }
}

export async function buildBackupPayload(
  deps: BackupTransferDeps,
): Promise<BackupExportData> {
  const snapshot = deps.getSnapshot();
  const items = await Promise.all(
    snapshot.items.map(async (item) => {
      if (!item.imageData || !isLocalImageRef(item.imageData)) return item;
      const dataUrl = await readDiskImageAsDataUrl(item.imageData);
      return dataUrl ? { ...item, imageData: dataUrl } : item;
    }),
  );

  const tasksState = readJson<{ taskLists?: TaskList[]; tasks?: TaskItem[] }>(
    EXTRA_KEYS.TASKS,
    {},
  );
  const habits = normalizeHabits(readJson<HabitItem[]>(EXTRA_KEYS.HABITS, []));
  const groceryState = readJson<{
    pantryItems?: PantryItem[];
    groceryReceipts?: GroceryReceipt[];
  }>(EXTRA_KEYS.GROCERY, {});
  const studies = readJson<StudyItem[]>(EXTRA_KEYS.STUDIES, []);
  const personalProjects = normalizeProjectList(
    readJson<unknown>(EXTRA_KEYS.PROJECTS, []),
  );
  const healthData = readJson<HealthData>(EXTRA_KEYS.HEALTH, {
    meals: [],
    logs: [],
    records: [],
  });

  const notesData = await loadNotes();

  return {
    items,
    categories: snapshot.categories,
    prefs: snapshot.prefs,
    accounts: snapshot.accounts,
    transactions: snapshot.transactions,
    savingsGoals: snapshot.savingsGoals,
    recurringExpenses: snapshot.recurringExpenses,
    debts: snapshot.debts,
    debtItems: loadDebtItems(),
    tasksState: {
      taskLists: Array.isArray(tasksState.taskLists) ? tasksState.taskLists : [],
      tasks: Array.isArray(tasksState.tasks) ? tasksState.tasks : [],
    },
    habits: Array.isArray(habits) ? habits : [],
    groceryState: {
      pantryItems: Array.isArray(groceryState.pantryItems) ? groceryState.pantryItems : [],
      groceryReceipts: Array.isArray(groceryState.groceryReceipts)
        ? groceryState.groceryReceipts
        : [],
    },
    workout: deps.getWorkout(),
    homeCare: {
      spaces: loadHomeSpaces(),
      maintenance: loadHomeMaintenance(),
    },
    nutrition: {
      recipes: loadRecipes(),
      meals: loadMealLogs(),
      weeklyPlan: loadWeeklyMealPlan(),
    },
    calendarEvents: loadCalendarEvents(),
    calendarOverlays: loadCalendarOverlays(),
    ...(notesData.length > 0 ? { notes: notesData } : {}),
    studyCourses: loadStudyCoursesDataSync(),
    studies: Array.isArray(studies) ? studies : [],
    personalProjects: Array.isArray(personalProjects) ? personalProjects : [],
    projectCategories: normalizeProjectCategories(loadProjectCategories(), personalProjects),
    health: {
      meals: Array.isArray(healthData.meals) ? healthData.meals : [],
      logs: Array.isArray(healthData.logs) ? healthData.logs : [],
      records: Array.isArray(healthData.records) ? healthData.records : [],
    },
    version: 9,
  };
}

interface LocalStorageEntrySnapshot {
  key: string;
  value: string | null;
}

interface LocalStorageSnapshot {
  available: boolean;
  entries: LocalStorageEntrySnapshot[];
}

const SNAPSHOT_LOCAL_KEYS = Array.from(
  new Set([
    EXTRA_KEYS.TASKS,
    EXTRA_KEYS.HABITS,
    EXTRA_KEYS.GROCERY,
    EXTRA_KEYS.STUDIES,
    EXTRA_KEYS.PROJECTS,
    EXTRA_KEYS.HEALTH,
    NUTRITION_STORAGE_KEYS.recipes,
    NUTRITION_STORAGE_KEYS.meals,
    NUTRITION_STORAGE_KEYS.weeklyPlan,
    CALENDAR_STORAGE_KEY,
    CALENDAR_OVERLAY_STORAGE_KEY,
    LS_NOTES_KEY,
    DEBTS_STORAGE_KEY,
    HOME_SPACES_KEY,
    HOME_MAINTENANCE_KEY,
    STUDY_COURSES_STORAGE_KEY,
    LS_PROJECT_CATEGORIES_KEY,
    WORKOUT_ROUTINES_STORAGE_KEY,
    WORKOUT_SESSIONS_STORAGE_KEY,
    STORAGE_KEYS.PREFS,
    STORAGE_KEYS.STATE,
    STORAGE_KEYS.ACCOUNT_FAVORITES,
  ]),
);

const SQLITE_SNAPSHOT_TABLES = [
  'notes',
  'study_items',
  'personal_projects',
  'health_meals',
  'health_logs',
  'health_records',
] as const;

const SQLITE_SNAPSHOT_PREF_KEYS = ['main', STUDY_COURSES_SQLITE_KEY] as const;

function getBrowserStorage(): Storage | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

function snapshotLocalStorage(): LocalStorageSnapshot {
  const storage = getBrowserStorage();
  if (!storage) return { available: false, entries: [] };
  const entries: LocalStorageEntrySnapshot[] = [];
  try {
    for (const key of SNAPSHOT_LOCAL_KEYS) {
      entries.push({ key, value: storage.getItem(key) });
    }
    return { available: true, entries };
  } catch {
    return { available: false, entries: [] };
  }
}

function writeLocalStorageJson(key: string, value: unknown, stage: string): void {
  const storage = getBrowserStorage();
  if (!storage) {
    throw new BackupPersistenceError(
      stage,
      new Error('el almacenamiento local del navegador no está disponible'),
    );
  }
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch (error) {
    throw new BackupPersistenceError(stage, error);
  }
}

function restoreLocalStorageSnapshot(snapshot: LocalStorageSnapshot): unknown[] {
  if (!snapshot.available) return [];
  const storage = getBrowserStorage();
  if (!storage) return [new Error('No se pudo acceder al almacenamiento local para restaurar.')];
  const errors: unknown[] = [];
  for (const entry of snapshot.entries) {
    try {
      if (entry.value === null) storage.removeItem(entry.key);
      else storage.setItem(entry.key, entry.value);
    } catch (error) {
      errors.push(error);
    }
  }
  return errors;
}

function resultFailure(result: unknown): unknown | null {
  if (
    result &&
    typeof result === 'object' &&
    'success' in result &&
    (result as { success?: unknown }).success === false
  ) {
    return (result as { error?: unknown }).error ?? new Error('La escritura devolvió success=false.');
  }
  return null;
}

function dispatchLifestyleRestore(): void {
  try {
    if (typeof window !== 'undefined' && typeof Event === 'function') {
      window.dispatchEvent(new Event(LIFESTYLE_RESTORE_EVENT));
    }
  } catch {
    // El evento es sólo para refrescar la UI; no invalida la operación.
  }
}

async function snapshotSqliteIfNeeded(): Promise<{
  db: Awaited<ReturnType<typeof getDb>> | null;
  snapshot: SqliteStateSnapshot | null;
}> {
  if (!isSqliteRuntimeAvailable()) return { db: null, snapshot: null };
  const db = await getDb();
  const snapshot = await snapshotSqliteState(db, {
    tables: [...SQLITE_SNAPSHOT_TABLES],
    prefKeys: [...SQLITE_SNAPSHOT_PREF_KEYS],
  });
  return { db, snapshot };
}

export async function importBackupPayload(
  raw: unknown,
  deps: BackupTransferDeps,
): Promise<boolean> {
  // Fase 1: validar y normalizar completamente en memoria. Nada se escribe
  // hasta que todo el payload (incluida la versión) sea aceptado.
  let normalized: NormalizedBackupPayload;
  try {
    normalized = normalizeBackupPayload(raw);
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'Error al leer el archivo. Asegurate de que sea un backup válido.';
    try {
      deps.showToast(message);
    } catch {
      // La notificación no debe tapar el error de validación.
    }
    return false;
  }

  // Fase 2: snapshot de estado y almacenamiento antes de cualquier escritura.
  const previousSnapshot = deps.getSnapshot();
  const previousWorkout = deps.getWorkout();
  const localStorageSnapshot = snapshotLocalStorage();
  const previousLoadFailures = captureStorageLoadFailures();

  let previousCalendarEvents: CalendarEventItem[];
  let previousCalendarOverlays: CalendarOverlaySettings;
  try {
    previousCalendarEvents =
      previousSnapshot.calendarEvents !== undefined
        ? previousSnapshot.calendarEvents
        : loadCalendarEvents();
    previousCalendarOverlays =
      previousSnapshot.calendarOverlays !== undefined
        ? previousSnapshot.calendarOverlays
        : loadCalendarOverlays();
  } catch {
    previousCalendarEvents = loadCalendarEvents();
    previousCalendarOverlays = loadCalendarOverlays();
  }

  let sqliteDb: Awaited<ReturnType<typeof getDb>> | null = null;
  let sqliteSnapshot: SqliteStateSnapshot | null = null;
  let storageTouched = false;
  let stateTouched = false;
  let stage = 'preparar el guardado seguro';

  try {
    const sqliteState = await snapshotSqliteIfNeeded();
    sqliteDb = sqliteState.db;
    sqliteSnapshot = sqliteState.snapshot;

    // Imágenes: persistir recién después de validar, registrando las nuevas
    // referencias para poder borrarlas si la importación falla.
    const previousImageRefs = new Set(
      previousSnapshot.items
        .map((item) => item.imageData)
        .filter((ref): ref is string => Boolean(ref)),
    );
    const createdImageRefs: string[] = [];

    const result: { restoredLifestyle: boolean } = { restoredLifestyle: false };
    const failOnResult = (value: unknown, step: string) => {
      const failure = resultFailure(value);
      if (failure) throw new BackupPersistenceError(step, failure);
    };

    let nextCalendarEvents = previousCalendarEvents;
    let nextCalendarOverlays = previousCalendarOverlays;

    try {
      // La importación explícita reemplaza datos corruptos por un payload ya
      // validado: se limpian las fallas de carga para permitir la persistencia.
      // Si algo falla, el registro original se restaura en el rollback.
      resetStorageLoadFailures();

      stage = 'las imágenes';
      const importedItems = await Promise.all(
        normalized.items.map(async (item) => {
          if (!item.imageData?.startsWith('data:image/')) return item;
          const stored = await persistImageToDisk(item.imageData, item.id);
          if (stored === item.imageData) return item;
          if (isLocalImageRef(stored) && !previousImageRefs.has(stored)) {
            createdImageRefs.push(stored);
          }
          return { ...item, imageData: stored };
        }),
      );

      // Copia defensiva: mutar categorías no debe tocar el snapshot previo.
      const safeCategories = [...normalized.categories];
      mergeItemCategories(importedItems, safeCategories);

      if (normalized.hasTasksState) {
        stage = 'las tareas';
        writeLocalStorageJson(EXTRA_KEYS.TASKS, normalized.tasksState, stage);
        storageTouched = true;
        result.restoredLifestyle = true;
      }

      if (normalized.hasHabits) {
        stage = 'los hábitos';
        writeLocalStorageJson(EXTRA_KEYS.HABITS, normalized.habits, stage);
        storageTouched = true;
        result.restoredLifestyle = true;
      }

      if (normalized.hasGroceryState) {
        stage = 'la despensa y tickets';
        writeLocalStorageJson(EXTRA_KEYS.GROCERY, normalized.groceryState, stage);
        storageTouched = true;
        result.restoredLifestyle = true;
      }

      if (normalized.hasStudies) {
        stage = 'los estudios';
        failOnResult(await saveStudies(normalized.studies), stage);
        storageTouched = true;
        result.restoredLifestyle = true;
      }

      if (normalized.hasStudyCourses && normalized.studyCourses) {
        stage = 'cursos y rutas de estudio';
        failOnResult(await saveStudyCoursesData(normalized.studyCourses), stage);
        storageTouched = true;
        result.restoredLifestyle = true;
      } else if (normalized.hasStudies && normalized.studies.length > 0) {
        const currentStudyCourses = loadStudyCoursesDataSync();
        if (
          currentStudyCourses.tracks.length === 0 &&
          currentStudyCourses.courses.length === 0 &&
          currentStudyCourses.checkpoints.length === 0 &&
          currentStudyCourses.sessions.length === 0
        ) {
          const migrated = migrateLegacyStudiesToCourses(normalized.studies);
          if (migrated.courses.length > 0) {
            stage = 'cursos y rutas de estudio';
            failOnResult(await saveStudyCoursesData(migrated), stage);
            storageTouched = true;
            result.restoredLifestyle = true;
          }
        }
      }

      if (normalized.hasPersonalProjects) {
        stage = 'los proyectos personales';
        failOnResult(await saveProjects(normalized.personalProjects), stage);
        storageTouched = true;
        result.restoredLifestyle = true;
      }

      if (normalized.hasPersonalProjects || normalized.hasProjectCategories) {
        stage = 'las categorías de proyectos';
        writeLocalStorageJson(
          LS_PROJECT_CATEGORIES_KEY,
          normalized.projectCategories,
          stage,
        );
        storageTouched = true;
        result.restoredLifestyle = true;
      }

      if (normalized.hasHealth) {
        stage = 'los datos de salud';
        failOnResult(await saveHealth(normalized.health), stage);
        storageTouched = true;
        result.restoredLifestyle = true;
      }

      if (normalized.hasHomeSpaces) {
        stage = 'los espacios del hogar';
        writeLocalStorageJson(HOME_SPACES_KEY, normalized.homeSpaces, stage);
        storageTouched = true;
        result.restoredLifestyle = true;
      }

      if (normalized.hasHomeMaintenance) {
        stage = 'el mantenimiento del hogar';
        writeLocalStorageJson(HOME_MAINTENANCE_KEY, normalized.homeMaintenance, stage);
        storageTouched = true;
        result.restoredLifestyle = true;
      }

      if (normalized.hasDebtItems) {
        stage = 'las deudas personales';
        writeLocalStorageJson(DEBTS_STORAGE_KEY, normalized.debtItems, stage);
        storageTouched = true;
        result.restoredLifestyle = true;
      }

      if (normalized.hasNutrition) {
        if (normalized.nutrition.recipes !== undefined) {
          stage = 'las recetas';
          writeLocalStorageJson(
            NUTRITION_STORAGE_KEYS.recipes,
            normalized.nutrition.recipes,
            stage,
          );
          storageTouched = true;
          result.restoredLifestyle = true;
        }
        if (normalized.nutrition.meals !== undefined) {
          stage = 'los registros de comidas';
          writeLocalStorageJson(
            NUTRITION_STORAGE_KEYS.meals,
            normalized.nutrition.meals,
            stage,
          );
          storageTouched = true;
          result.restoredLifestyle = true;
        }
        if (normalized.nutrition.weeklyPlan !== undefined) {
          stage = 'el plan semanal de comidas';
          writeLocalStorageJson(
            NUTRITION_STORAGE_KEYS.weeklyPlan,
            normalized.nutrition.weeklyPlan,
            stage,
          );
          storageTouched = true;
          result.restoredLifestyle = true;
        }
      }

      if (normalized.hasCalendarEvents) {
        stage = 'los eventos del calendario';
        nextCalendarEvents = normalized.calendarEvents;
        writeLocalStorageJson(CALENDAR_STORAGE_KEY, nextCalendarEvents, stage);
        storageTouched = true;
        result.restoredLifestyle = true;
      }

      if (normalized.hasCalendarOverlays && normalized.calendarOverlays) {
        stage = 'las preferencias del calendario';
        nextCalendarOverlays = normalized.calendarOverlays;
        writeLocalStorageJson(CALENDAR_OVERLAY_STORAGE_KEY, nextCalendarOverlays, stage);
        storageTouched = true;
        result.restoredLifestyle = true;
      }

      if (normalized.hasWorkout) {
        stage = 'las rutinas y sesiones de entrenamiento';
        stateTouched = true;
        if (normalized.workout.routines !== undefined) {
          deps.setRoutines(normalized.workout.routines);
        }
        if (normalized.workout.sessions !== undefined) {
          deps.setSessions(normalized.workout.sessions);
        }
      }

      if (normalized.hasNotes) {
        stage = 'las notas';
        failOnResult(await saveNotes(normalized.notes), stage);
        storageTouched = true;
        result.restoredLifestyle = true;
      }

      stage = 'el estado principal';
      stateTouched = true;
      deps.init({
        items: previousSnapshot.items,
        categories: previousSnapshot.categories,
        prefs: previousSnapshot.prefs,
        accounts: previousSnapshot.accounts,
        transactions: previousSnapshot.transactions,
        savingsGoals: previousSnapshot.savingsGoals,
        recurringExpenses: previousSnapshot.recurringExpenses,
        debts: previousSnapshot.debts,
        calendarEvents: previousCalendarEvents,
        calendarOverlays: previousCalendarOverlays,
        view: (previousSnapshot.view as InitPayload['view']) ?? 'home',
      });

      stage = 'las preferencias';
      failOnResult(await deps.savePrefs(normalized.prefs), stage);

      if (result.restoredLifestyle) dispatchLifestyleRestore();

      if (isTauri()) {
        const nextRefs = new Set(
          importedItems
            .map((item) => item.imageData)
            .filter((ref): ref is string => Boolean(ref)),
        );
        for (const oldItem of previousSnapshot.items) {
          if (
            oldItem.imageData &&
            isLocalImageRef(oldItem.imageData) &&
            !nextRefs.has(oldItem.imageData)
          ) {
            void deleteDiskImage(oldItem.imageData).catch(console.warn);
          }
        }
      }

      deps.showToast(
        `Datos importados correctamente (${importedItems.length} artículos, ${normalized.accounts.length} cuentas, ${normalized.savingsGoals.length} metas)`,
      );
      return true;
    } catch (error) {
      // Rollback: almacenamiento local, SQLite, imágenes nuevas y estado en memoria.
      const rollbackErrors: unknown[] = [];

      rollbackErrors.push(...restoreLocalStorageSnapshot(localStorageSnapshot));
      if (sqliteDb && sqliteSnapshot) {
        try {
          await restoreSqliteState(sqliteDb, sqliteSnapshot);
        } catch (rollbackError) {
          rollbackErrors.push(rollbackError);
        }
      }
      if (storageTouched) dispatchLifestyleRestore();

      if (stateTouched) {
        try {
          deps.setRoutines(previousWorkout.routines);
          deps.setSessions(previousWorkout.sessions);
        } catch (rollbackError) {
          rollbackErrors.push(rollbackError);
        }
        try {
          deps.init({
            items: previousSnapshot.items,
            categories: previousSnapshot.categories,
            prefs: previousSnapshot.prefs,
            accounts: previousSnapshot.accounts,
            transactions: previousSnapshot.transactions,
            savingsGoals: previousSnapshot.savingsGoals,
            recurringExpenses: previousSnapshot.recurringExpenses,
            debts: previousSnapshot.debts,
            calendarEvents: previousCalendarEvents,
            calendarOverlays: previousCalendarOverlays,
            view: (previousSnapshot.view as InitPayload['view']) ?? 'home',
          });
        } catch (rollbackError) {
          rollbackErrors.push(rollbackError);
        }
      }

      if (createdImageRefs.length > 0) {
        await Promise.all(
          createdImageRefs.map(async (ref) => {
            try {
              await deleteDiskImage(ref);
            } catch (rollbackError) {
              rollbackErrors.push(rollbackError);
            }
          }),
        );
      }

      restoreStorageLoadFailures(previousLoadFailures);

      const reason =
        error instanceof Error ? error.message : String(error ?? 'error desconocido');
      const rollbackStatus =
        rollbackErrors.length > 0
          ? ' Además, no se pudo restaurar todo el estado anterior; revisá los datos antes de continuar.'
          : ' Se restauró el estado anterior.';
      const message = `No se pudo importar el backup al guardar ${stage}: ${reason}.${rollbackStatus}`;
      try {
        deps.showToast(message);
      } catch {
        // La notificación no debe tapar el error original.
      }
      return false;
    }
  } catch (error) {
    const reason =
      error instanceof Error ? error.message : String(error ?? 'error desconocido');
    const message = `No se pudo importar el backup al preparar ${stage}: ${reason}. No se modificaron tus datos.`;
    try {
      deps.showToast(message);
    } catch {
      // La notificación no debe tapar el error original.
    }
    return false;
  }
}

export { BackupValidationError };
