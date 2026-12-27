import type {
  Account,
  CalendarEventItem,
  CalendarOverlaySettings,
  CardAccentColor,
  Debt,
  DebtItem,
  GroceryReceipt,
  HabitItem,
  Item,
  MealLogEntry,
  Note,
  PantryItem,
  PersonalProject,
  Prefs,
  RecipeItem,
  RecurringExpense,
  SavingsGoal,
  StudyCoursesData,
  StudyItem,
  TaskItem,
  TaskList,
  TaskSubtask,
  Transaction,
  WeeklyMealPlanSlot,
  WorkoutRoutine,
  WorkoutSession,
} from './types';
import type { HealthData } from './healthStorage';
import type { HomeMaintenanceTask, HomeSpace } from './homeCare';
import { CATEGORY_MAX_LENGTH, DEFAULT_CATEGORIES, DEFAULT_PREFS, DEFAULT_ITEM_FIELDS } from './config';
import {
  normalizeAccount,
  normalizeCategoryNames,
  normalizeDebt,
  normalizeItem,
  normalizePrefs,
  normalizeRecurringExpense,
  normalizeSavingsGoal,
  normalizeTransaction,
  pruneTransactions,
} from './utils';
import { normalizeHabits } from './habits';
import { normalizeGroceryReceipt, normalizePantryItem } from './pantry';
import { normalizeStudy } from './studiesStorage';
import { normalizeStudyCoursesData } from './studyCourses';
import { normalizeProjectList } from './projectsStorage';
import { normalizeProjectCategories } from './projectCategories';
import { normalizeHealthData } from './healthStorage';
import { normalizeHomeSpace, normalizeMaintenanceTask } from './homeCare';
import { normalizeDebtItem } from './debts';
import { normalizeNote } from './notesStorage';
import {
  normalizeMealLogList,
  normalizeRecipeList,
  normalizeWeeklyMealPlanList,
} from './nutrition';
import { normalizeCalendarEventsList, normalizeOverlaySettings } from './calendarAgenda';
import { normalizeRoutine, normalizeSession } from './workoutStorage';

/** Versión que produce `buildBackupPayload`. */
export const BACKUP_VERSION = 9;
/** Primera versión con formato compatible que este importador acepta. */
export const MIN_SUPPORTED_BACKUP_VERSION = 1;

export type BackupValidationErrorCode =
  | 'INVALID_FORMAT'
  | 'MISSING_VERSION'
  | 'INVALID_VERSION'
  | 'UNSUPPORTED_VERSION'
  | 'INVALID_ITEMS';

export class BackupValidationError extends Error {
  readonly code: BackupValidationErrorCode;

  constructor(code: BackupValidationErrorCode, message: string) {
    super(message);
    this.name = 'BackupValidationError';
    this.code = code;
  }
}

/**
 * Política explícita de versiones:
 * - Se acepta la versión actual (v9) y versiones anteriores compatibles (1..8).
 * - Se rechaza un backup sin versión, con versión inválida o de una versión
 *   futura que este importador todavía no conoce. La validación ocurre antes
 *   de tocar cualquier estado o almacenamiento.
 */
export function validateBackupVersion(rawVersion: unknown): number {
  if (rawVersion === undefined || rawVersion === null || rawVersion === '') {
    throw new BackupValidationError(
      'MISSING_VERSION',
      'El archivo no indica su versión de backup. No se importó nada.',
    );
  }
  if (typeof rawVersion !== 'number' || !Number.isInteger(rawVersion)) {
    throw new BackupValidationError(
      'INVALID_VERSION',
      'La versión del backup no es válida. No se importó nada.',
    );
  }
  if (rawVersion < MIN_SUPPORTED_BACKUP_VERSION) {
    throw new BackupValidationError(
      'UNSUPPORTED_VERSION',
      `La versión del backup (v${rawVersion}) no es compatible con esta aplicación. No se importó nada.`,
    );
  }
  if (rawVersion > BACKUP_VERSION) {
    throw new BackupValidationError(
      'UNSUPPORTED_VERSION',
      `El backup fue creado con una versión más nueva (v${rawVersion}) que esta aplicación todavía no puede importar. Actualizá Depa e intentá de nuevo.`,
    );
  }
  return rawVersion;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

const TASK_COLORS = new Set<CardAccentColor>([
  'accent',
  'high',
  'medium',
  'low',
  'urgent',
  'neutral',
  'indigo',
  'emerald',
  'amber',
  'rose',
  'sky',
  'violet',
  'slate',
]);

const DATE_KEY_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

export const DEFAULT_BACKUP_TASK_LISTS: readonly TaskList[] = [
  { id: 'list-general', name: 'General', color: 'accent', createdAt: 1 },
  { id: 'list-tramites', name: 'Trámites', color: 'high', createdAt: 2 },
  { id: 'list-hogar', name: 'Departamento', color: 'low', createdAt: 3 },
];

function cleanText(value: unknown, maxLength: number): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function positiveTimestamp(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;
}

export function normalizeTaskList(raw: unknown, fallbackNow = Date.now()): TaskList | null {
  if (!isRecord(raw)) return null;
  const id = cleanText(raw.id, 120);
  const name = cleanText(raw.name, 60);
  if (!id || !name) return null;
  const color =
    typeof raw.color === 'string' && TASK_COLORS.has(raw.color as CardAccentColor)
      ? (raw.color as CardAccentColor)
      : 'accent';
  return {
    id,
    name,
    color,
    createdAt: positiveTimestamp(raw.createdAt, fallbackNow),
  };
}

export function normalizeTaskListCollection(
  raw: unknown,
  fallbackNow = Date.now(),
): TaskList[] {
  if (!Array.isArray(raw)) return DEFAULT_BACKUP_TASK_LISTS.map((list) => ({ ...list }));
  const seen = new Set<string>();
  const out: TaskList[] = [];
  for (const entry of raw) {
    const list = normalizeTaskList(entry, fallbackNow);
    if (!list || seen.has(list.id)) continue;
    seen.add(list.id);
    out.push(list);
  }
  if (out.length === 0) {
    return DEFAULT_BACKUP_TASK_LISTS.map((list) => ({ ...list }));
  }
  return out;
}

function normalizeTaskSubtask(raw: unknown, fallbackId: string): TaskSubtask | null {
  if (!isRecord(raw)) return null;
  const title = cleanText(raw.title, 200);
  if (!title) return null;
  return {
    id: cleanText(raw.id, 120) || fallbackId,
    title,
    done: typeof raw.done === 'boolean' ? raw.done : Boolean(raw.done),
  };
}

export function normalizeTaskItem(raw: unknown, fallbackNow = Date.now()): TaskItem | null {
  if (!isRecord(raw)) return null;
  const id = cleanText(raw.id, 120);
  const title = cleanText(raw.title, 160);
  if (!id || !title) return null;

  const subtasks = Array.isArray(raw.subtasks)
    ? raw.subtasks
        .map((entry, index) => normalizeTaskSubtask(entry, `${id}-sub-${index}`))
        .filter((entry): entry is TaskSubtask => entry !== null)
        .slice(0, 80)
    : [];

  const rawDueDate = cleanText(raw.dueDate, 10);
  const dueDate = DATE_KEY_RE.test(rawDueDate) ? rawDueDate : null;
  const completed = typeof raw.completed === 'boolean' ? raw.completed : Boolean(raw.completed);
  const completedAt =
    typeof raw.completedAt === 'number' && Number.isFinite(raw.completedAt) && raw.completedAt > 0
      ? raw.completedAt
      : null;

  const createdAt = positiveTimestamp(raw.createdAt, fallbackNow);
  const updatedAt = positiveTimestamp(raw.updatedAt, createdAt);

  return {
    id,
    listId: cleanText(raw.listId, 120) || 'list-general',
    title,
    notes: typeof raw.notes === 'string' ? raw.notes.slice(0, 1000) : '',
    completed,
    completedAt: completed ? completedAt ?? updatedAt : null,
    important: typeof raw.important === 'boolean' ? raw.important : Boolean(raw.important),
    dueDate,
    subtasks,
    createdAt,
    updatedAt,
  };
}

export function normalizeTasksState(
  raw: unknown,
  fallbackNow = Date.now(),
): { taskLists: TaskList[]; tasks: TaskItem[] } {
  const source = isRecord(raw) ? raw : {};
  const taskLists = normalizeTaskListCollection(source.taskLists, fallbackNow);
  const fallbackListId = taskLists[0]?.id ?? 'list-general';
  const seenTasks = new Set<string>();
  const tasks: TaskItem[] = [];
  if (Array.isArray(source.tasks)) {
    for (const entry of source.tasks) {
      const task = normalizeTaskItem(entry, fallbackNow);
      if (!task || seenTasks.has(task.id)) continue;
      seenTasks.add(task.id);
      tasks.push({
        ...task,
        listId: taskLists.some((list) => list.id === task.listId)
          ? task.listId
          : fallbackListId,
      });
    }
  }
  return { taskLists, tasks };
}

function mergeItemCategoriesPure(items: Item[], categories: string[]): void {
  for (const item of items) {
    if (item.category !== 'Otros' && !categories.includes(item.category)) {
      categories.push(item.category);
    }
  }
}

export interface NormalizedBackupPayload {
  version: number;
  items: Item[];
  categories: string[];
  prefs: Prefs;
  accounts: Account[];
  transactions: Transaction[];
  savingsGoals: SavingsGoal[];
  recurringExpenses: RecurringExpense[];
  debts: Debt[];
  hasDebtItems: boolean;
  debtItems: DebtItem[];
  hasTasksState: boolean;
  tasksState: { taskLists: TaskList[]; tasks: TaskItem[] };
  hasHabits: boolean;
  habits: HabitItem[];
  hasGroceryState: boolean;
  groceryState: { pantryItems: PantryItem[]; groceryReceipts: GroceryReceipt[] };
  hasStudies: boolean;
  studies: StudyItem[];
  hasStudyCourses: boolean;
  studyCourses: StudyCoursesData | null;
  hasPersonalProjects: boolean;
  personalProjects: PersonalProject[];
  hasProjectCategories: boolean;
  projectCategories: string[];
  hasHealth: boolean;
  health: HealthData;
  hasHomeSpaces: boolean;
  homeSpaces: HomeSpace[];
  hasHomeMaintenance: boolean;
  homeMaintenance: HomeMaintenanceTask[];
  hasNutrition: boolean;
  nutrition: {
    recipes?: RecipeItem[];
    meals?: MealLogEntry[];
    weeklyPlan?: WeeklyMealPlanSlot[];
  };
  hasCalendarEvents: boolean;
  calendarEvents: CalendarEventItem[];
  hasCalendarOverlays: boolean;
  calendarOverlays: CalendarOverlaySettings | null;
  hasWorkout: boolean;
  workout: {
    routines?: WorkoutRoutine[];
    sessions?: WorkoutSession[];
  };
  hasNotes: boolean;
  notes: Note[];
}

/**
 * Valida y normaliza todo el backup en memoria, sin escribir estado ni
 * almacenamiento. Lanza `BackupValidationError` ante un formato/versión que no
 * se puede importar.
 */
export function normalizeBackupPayload(raw: unknown): NormalizedBackupPayload {
  if (!isRecord(raw)) {
    throw new BackupValidationError(
      'INVALID_FORMAT',
      'Formato de archivo inválido. Se esperaba un objeto JSON de backup.',
    );
  }

  const version = validateBackupVersion(raw.version);

  if (!Array.isArray(raw.items)) {
    throw new BackupValidationError(
      'INVALID_FORMAT',
      'Formato de archivo inválido: falta la lista de artículos.',
    );
  }

  const optionalArrays: Array<[string, string]> = [
    ['categories', 'categorías'],
    ['accounts', 'cuentas'],
    ['transactions', 'transacciones'],
    ['savingsGoals', 'metas de ahorro'],
    ['recurringExpenses', 'gastos recurrentes'],
    ['debts', 'deudas'],
    ['debtItems', 'deudas personales'],
    ['habits', 'hábitos'],
    ['studies', 'estudios'],
    ['personalProjects', 'proyectos personales'],
    ['projectCategories', 'categorías de proyectos'],
    ['calendarEvents', 'eventos del calendario'],
    ['notes', 'notas'],
  ];
  for (const [key, label] of optionalArrays) {
    if (raw[key] !== undefined && !Array.isArray(raw[key])) {
      throw new BackupValidationError(
        'INVALID_FORMAT',
        `Formato de archivo inválido en ${label}: se esperaba una lista.`,
      );
    }
  }

  const optionalObjects: Array<[string, string]> = [
    ['prefs', 'preferencias'],
    ['tasksState', 'tareas'],
    ['groceryState', 'despensa y tickets'],
    ['studyCourses', 'cursos y rutas de estudio'],
    ['health', 'salud'],
    ['homeCare', 'hogar'],
    ['nutrition', 'nutrición'],
    ['workout', 'entrenamiento'],
    ['calendarOverlays', 'preferencias del calendario'],
  ];
  for (const [key, label] of optionalObjects) {
    if (
      raw[key] !== undefined &&
      (!raw[key] || typeof raw[key] !== 'object' || Array.isArray(raw[key]))
    ) {
      throw new BackupValidationError(
        'INVALID_FORMAT',
        `Formato de archivo inválido en ${label}: se esperaba un objeto.`,
      );
    }
  }

  const items = raw.items
    .map((entry) => normalizeItem(entry))
    .filter((item): item is Item => item !== null);

  if (items.length === 0 && raw.items.length > 0) {
    throw new BackupValidationError(
      'INVALID_ITEMS',
      'El archivo no contiene artículos válidos.',
    );
  }

  const categories = normalizeCategoryNames(raw.categories, CATEGORY_MAX_LENGTH);
  const safeCategories = categories.length > 0 ? categories : [...DEFAULT_CATEGORIES];
  mergeItemCategoriesPure(items, safeCategories);

  const accounts = (Array.isArray(raw.accounts) ? raw.accounts : [])
    .map((entry) => normalizeAccount(entry))
    .filter((account): account is Account => account !== null);

  const rawTransactions = Array.isArray(raw.transactions) ? raw.transactions : [];
  const transactions = pruneTransactions(
    rawTransactions
      .map((entry) => normalizeTransaction(entry))
      .filter((transaction): transaction is Transaction => transaction !== null),
    accounts,
  );

  const savingsGoals = (Array.isArray(raw.savingsGoals) ? raw.savingsGoals : [])
    .map((entry) => normalizeSavingsGoal(entry))
    .filter((goal): goal is SavingsGoal => goal !== null);

  const recurringExpenses = (Array.isArray(raw.recurringExpenses)
    ? raw.recurringExpenses
    : []
  )
    .map((entry) => normalizeRecurringExpense(entry))
    .filter((expense): expense is RecurringExpense => expense !== null);

  const debts = (Array.isArray(raw.debts) ? raw.debts : [])
    .map((entry) => normalizeDebt(entry))
    .filter((debt): debt is Debt => debt !== null);

  const prefs = raw.prefs === undefined ? { ...DEFAULT_PREFS, itemFields: { ...DEFAULT_ITEM_FIELDS } } : normalizePrefs(raw.prefs);

  const hasDebtItems = Array.isArray(raw.debtItems);
  const debtItems = hasDebtItems
    ? (raw.debtItems as unknown[])
        .map((entry) => normalizeDebtItem(entry))
        .filter((debt): debt is DebtItem => debt !== null)
    : [];

  const hasTasksState = isRecord(raw.tasksState);
  const tasksState = hasTasksState
    ? normalizeTasksState(raw.tasksState)
    : { taskLists: DEFAULT_BACKUP_TASK_LISTS.map((list) => ({ ...list })), tasks: [] };

  const hasHabits = Array.isArray(raw.habits);
  const habits = hasHabits ? normalizeHabits(raw.habits) : [];

  const grocerySource = isRecord(raw.groceryState) ? raw.groceryState : null;
  const hasGroceryState = grocerySource !== null;
  const groceryState = grocerySource
    ? {
        pantryItems: Array.isArray(grocerySource.pantryItems)
          ? (grocerySource.pantryItems as unknown[])
              .map((entry) => normalizePantryItem(entry))
              .filter((item): item is PantryItem => item !== null)
          : [],
        groceryReceipts: Array.isArray(grocerySource.groceryReceipts)
          ? (grocerySource.groceryReceipts as unknown[])
              .map((entry) => normalizeGroceryReceipt(entry))
              .filter((receipt): receipt is GroceryReceipt => receipt !== null)
          : [],
      }
    : { pantryItems: [], groceryReceipts: [] };

  const hasStudies = Array.isArray(raw.studies);
  const studies = hasStudies
    ? (raw.studies as unknown[])
        .map((entry) => normalizeStudy(entry))
        .filter((study): study is StudyItem => study !== null)
    : [];

  const hasStudyCourses = isRecord(raw.studyCourses);
  const studyCourses = hasStudyCourses
    ? normalizeStudyCoursesData(raw.studyCourses)
    : null;

  const hasPersonalProjects = Array.isArray(raw.personalProjects);
  const personalProjects = hasPersonalProjects
    ? normalizeProjectList(raw.personalProjects)
    : [];

  const hasProjectCategories = Array.isArray(raw.projectCategories);
  const projectCategories = normalizeProjectCategories(
    hasProjectCategories ? raw.projectCategories : undefined,
    hasPersonalProjects ? personalProjects : undefined,
  );

  const hasHealth = isRecord(raw.health);
  const health = hasHealth ? normalizeHealthData(raw.health) : { meals: [], logs: [], records: [] };

  const homeCare = isRecord(raw.homeCare) ? raw.homeCare : {};
  const hasHomeSpaces = Array.isArray(homeCare.spaces);
  const homeSpaces = hasHomeSpaces
    ? (homeCare.spaces as unknown[])
        .map((entry) => normalizeHomeSpace(entry))
        .filter((space): space is HomeSpace => space !== null)
    : [];
  const hasHomeMaintenance = Array.isArray(homeCare.maintenance);
  const homeMaintenance = hasHomeMaintenance
    ? (homeCare.maintenance as unknown[])
        .map((entry) => normalizeMaintenanceTask(entry))
        .filter((task): task is HomeMaintenanceTask => task !== null)
    : [];

  const nutritionSource = isRecord(raw.nutrition) ? raw.nutrition : null;
  const nutrition: NormalizedBackupPayload['nutrition'] = {};
  if (nutritionSource) {
    if (Array.isArray(nutritionSource.recipes)) {
      nutrition.recipes = normalizeRecipeList(nutritionSource.recipes);
    }
    if (Array.isArray(nutritionSource.meals)) {
      nutrition.meals = normalizeMealLogList(nutritionSource.meals);
    }
    if (Array.isArray(nutritionSource.weeklyPlan)) {
      nutrition.weeklyPlan = normalizeWeeklyMealPlanList(nutritionSource.weeklyPlan);
    }
  }
  const hasNutrition =
    Boolean(nutritionSource) &&
    (nutrition.recipes !== undefined ||
      nutrition.meals !== undefined ||
      nutrition.weeklyPlan !== undefined);

  const hasCalendarEvents = raw.calendarEvents !== undefined;
  const calendarEvents = hasCalendarEvents
    ? normalizeCalendarEventsList(raw.calendarEvents)
    : [];

  const hasCalendarOverlays = raw.calendarOverlays !== undefined;
  const calendarOverlays = hasCalendarOverlays
    ? normalizeOverlaySettings(raw.calendarOverlays)
    : null;

  const workoutSource = isRecord(raw.workout) ? raw.workout : null;
  const workout: NormalizedBackupPayload['workout'] = {};
  if (workoutSource) {
    if (Array.isArray(workoutSource.routines)) {
      workout.routines = workoutSource.routines
        .map((entry) => normalizeRoutine(entry))
        .filter((routine): routine is WorkoutRoutine => routine !== null);
    }
    if (Array.isArray(workoutSource.sessions)) {
      workout.sessions = workoutSource.sessions
        .map((entry) => normalizeSession(entry))
        .filter((session): session is WorkoutSession => session !== null);
    }
  }
  const hasWorkout =
    workout.routines !== undefined || workout.sessions !== undefined;

  const hasNotes = raw.notes !== undefined;
  const notes = hasNotes
    ? (Array.isArray(raw.notes) ? raw.notes : [])
        .map((entry) => normalizeNote(entry))
        .filter((note): note is Note => note !== null)
    : [];

  return {
    version,
    items,
    categories: safeCategories,
    prefs,
    accounts,
    transactions,
    savingsGoals,
    recurringExpenses,
    debts,
    hasDebtItems,
    debtItems,
    hasTasksState,
    tasksState,
    hasHabits,
    habits,
    hasGroceryState,
    groceryState,
    hasStudies,
    studies,
    hasStudyCourses,
    studyCourses,
    hasPersonalProjects,
    personalProjects,
    hasProjectCategories,
    projectCategories,
    hasHealth,
    health,
    hasHomeSpaces,
    homeSpaces,
    hasHomeMaintenance,
    homeMaintenance,
    hasNutrition,
    nutrition,
    hasCalendarEvents,
    calendarEvents,
    hasCalendarOverlays,
    calendarOverlays,
    hasWorkout,
    workout,
    hasNotes,
    notes,
  };
}
