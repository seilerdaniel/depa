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
import type { BackupExportData, BackupImportData } from '@/lib/backupTypes';
import type { InitPayload } from './coreStore';
import { LIFESTYLE_RESTORE_EVENT } from '@/lib/events';
import { CATEGORY_MAX_LENGTH, DEFAULT_CATEGORIES } from '@/lib/config';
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
} from '@/lib/utils';
import { mergeItemCategories } from '@/lib/storage';
import { DEFAULT_TASK_LISTS, EXTRA_KEYS, readJson, writeJson } from './storageHelpers';
import { loadNotes, normalizeNote, saveNotes } from '@/lib/notesStorage';
import {
  loadMealLogs,
  loadRecipes,
  loadWeeklyMealPlan,
  saveMealLogs,
  saveRecipes,
  saveWeeklyMealPlan,
} from '@/lib/nutrition';
import {
  loadDebts as loadDebtItems,
  normalizeDebtItem,
  saveDebts as saveDebtItems,
} from '@/lib/debts';
import {
  loadHomeMaintenance,
  loadHomeSpaces,
  normalizeHomeSpace,
  normalizeMaintenanceTask,
  saveHomeMaintenance,
  saveHomeSpaces,
} from '@/lib/homeCare';
import {
  loadCalendarEvents,
  loadCalendarOverlays,
  normalizeCalendarEventsList,
  normalizeOverlaySettings,
  saveCalendarEvents,
  saveCalendarOverlays,
} from '@/lib/calendarAgenda';
import {
  loadStudyCoursesDataSync,
  migrateLegacyStudiesToCourses,
  normalizeStudyCoursesData,
  saveStudyCoursesData,
} from '@/lib/studyCourses';
import { normalizeHabits } from '@/lib/habits';
import { normalizeProjectList } from '@/lib/projectsStorage';
import {
  loadProjectCategories,
  normalizeProjectCategories,
  saveProjectCategories,
} from '@/lib/projectCategories';
import {
  deleteDiskImage,
  isLocalImageRef,
  isTauri,
  persistImageToDisk,
  readDiskImageAsDataUrl,
} from '@/lib/nativeImages';

export interface BackupSnapshot {
  items: Item[];
  categories: string[];
  prefs: Prefs;
  accounts: Account[];
  transactions: Transaction[];
  savingsGoals: SavingsGoal[];
  recurringExpenses: RecurringExpense[];
  debts: Debt[];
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
  savePrefs: (prefs: Prefs) => Promise<void> | void;
  showToast: (message: string) => void;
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

export async function importBackupPayload(
  raw: unknown,
  deps: BackupTransferDeps,
): Promise<boolean> {
  try {
    const parsed = (raw ?? {}) as BackupImportData;

    if (!Array.isArray(parsed.items)) {
      throw new Error('Formato de archivo inválido');
    }

    const validItems: Item[] = parsed.items
      .map((entry: unknown) => normalizeItem(entry))
      .filter((i: Item | null): i is Item => i !== null);

    if (validItems.length === 0 && parsed.items.length > 0) {
      throw new Error('El archivo no contiene artículos válidos.');
    }

    const previousItems = deps.getSnapshot().items;

    const importedItems = await Promise.all(
      validItems.map(async (item) => {
        if (!item.imageData?.startsWith('data:image/')) return item;
        const stored = await persistImageToDisk(item.imageData, item.id);
        return stored === item.imageData ? item : { ...item, imageData: stored };
      }),
    );

    const rawAccounts = Array.isArray(parsed.accounts) ? parsed.accounts : [];
    const validAccounts = rawAccounts
      .map((entry: unknown) => normalizeAccount(entry))
      .filter((a: Account | null): a is Account => a !== null);

    const rawTransactions = Array.isArray(parsed.transactions) ? parsed.transactions : [];
    const validTransactions = pruneTransactions(
      rawTransactions
        .map((entry: unknown) => normalizeTransaction(entry))
        .filter((t: Transaction | null): t is Transaction => t !== null),
      validAccounts,
    );

    const rawGoals = Array.isArray(parsed.savingsGoals) ? parsed.savingsGoals : [];
    const validGoals = rawGoals
      .map((entry: unknown) => normalizeSavingsGoal(entry))
      .filter((g: SavingsGoal | null): g is SavingsGoal => g !== null);

    const rawRecurring = Array.isArray(parsed.recurringExpenses)
      ? parsed.recurringExpenses
      : [];
    const validRecurring = rawRecurring
      .map((entry: unknown) => normalizeRecurringExpense(entry))
      .filter((e: RecurringExpense | null): e is RecurringExpense => e !== null);

    const rawDebts = Array.isArray(parsed.debts) ? parsed.debts : [];
    const validDebts = rawDebts
      .map((entry: unknown) => normalizeDebt(entry))
      .filter((d: Debt | null): d is Debt => d !== null);

    const nextPrefs = normalizePrefs(parsed.prefs);

    const parsedCategories = normalizeCategoryNames(
      parsed.categories,
      CATEGORY_MAX_LENGTH,
    );
    const safeCategories =
      parsedCategories.length > 0 ? parsedCategories : [...DEFAULT_CATEGORIES];
    mergeItemCategories(importedItems, safeCategories);

    let restoredLifestyle = false;
    if (
      parsed.tasksState &&
      typeof parsed.tasksState === 'object' &&
      (Array.isArray(parsed.tasksState.taskLists) || Array.isArray(parsed.tasksState.tasks))
    ) {
      const nextTaskLists =
        Array.isArray(parsed.tasksState.taskLists) && parsed.tasksState.taskLists.length > 0
          ? parsed.tasksState.taskLists
          : DEFAULT_TASK_LISTS;
      const nextTasks = Array.isArray(parsed.tasksState.tasks) ? parsed.tasksState.tasks : [];
      writeJson(EXTRA_KEYS.TASKS, { taskLists: nextTaskLists, tasks: nextTasks });
      restoredLifestyle = true;
    }

    if (Array.isArray(parsed.habits)) {
      const importedHabits = normalizeHabits(parsed.habits);
      writeJson(EXTRA_KEYS.HABITS, importedHabits);
      restoredLifestyle = true;
    }

    if (
      parsed.groceryState &&
      typeof parsed.groceryState === 'object' &&
      (Array.isArray(parsed.groceryState.pantryItems) ||
        Array.isArray(parsed.groceryState.groceryReceipts))
    ) {
      writeJson(EXTRA_KEYS.GROCERY, {
        pantryItems: Array.isArray(parsed.groceryState.pantryItems)
          ? parsed.groceryState.pantryItems
          : [],
        groceryReceipts: Array.isArray(parsed.groceryState.groceryReceipts)
          ? parsed.groceryState.groceryReceipts
          : [],
      });
      restoredLifestyle = true;
    }

    if (Array.isArray(parsed.studies)) {
      writeJson(EXTRA_KEYS.STUDIES, parsed.studies);
      restoredLifestyle = true;
    }

    if (
      parsed.studyCourses !== undefined &&
      parsed.studyCourses !== null &&
      typeof parsed.studyCourses === 'object'
    ) {
      await saveStudyCoursesData(normalizeStudyCoursesData(parsed.studyCourses));
      restoredLifestyle = true;
    } else if (Array.isArray(parsed.studies)) {
      const currentStudyCourses = loadStudyCoursesDataSync();
      if (
        currentStudyCourses.tracks.length === 0 &&
        currentStudyCourses.courses.length === 0 &&
        currentStudyCourses.checkpoints.length === 0 &&
        currentStudyCourses.sessions.length === 0
      ) {
        const migrated = migrateLegacyStudiesToCourses(parsed.studies as StudyItem[]);
        if (migrated.courses.length > 0) {
          await saveStudyCoursesData(migrated);
          restoredLifestyle = true;
        }
      }
    }

    if (Array.isArray(parsed.personalProjects) || Array.isArray(parsed.projectCategories)) {
      const currentProjects = normalizeProjectList(readJson<unknown>(EXTRA_KEYS.PROJECTS, []));
      const nextProjects = Array.isArray(parsed.personalProjects)
        ? normalizeProjectList(parsed.personalProjects)
        : currentProjects;
      const nextProjectCategories = normalizeProjectCategories(
        parsed.projectCategories,
        nextProjects,
      );
      if (Array.isArray(parsed.personalProjects)) {
        writeJson(EXTRA_KEYS.PROJECTS, nextProjects);
      }
      saveProjectCategories(nextProjectCategories);
      restoredLifestyle = true;
    }

    if (parsed.health && typeof parsed.health === 'object') {
      const health = parsed.health as { meals?: unknown; logs?: unknown; records?: unknown };
      writeJson(EXTRA_KEYS.HEALTH, {
        meals: Array.isArray(health.meals) ? health.meals : [],
        logs: Array.isArray(health.logs) ? health.logs : [],
        records: Array.isArray(health.records) ? health.records : [],
      });
      restoredLifestyle = true;
    }

    if (parsed.homeCare && typeof parsed.homeCare === 'object') {
      const homeCare = parsed.homeCare as { spaces?: unknown; maintenance?: unknown };
      if (Array.isArray(homeCare.spaces)) {
        const spaces = homeCare.spaces
          .map((entry: unknown) => normalizeHomeSpace(entry))
          .filter((space): space is HomeSpace => space !== null);
        saveHomeSpaces(spaces);
        restoredLifestyle = true;
      }
      if (Array.isArray(homeCare.maintenance)) {
        const maintenance = homeCare.maintenance
          .map((entry: unknown) => normalizeMaintenanceTask(entry))
          .filter((task): task is HomeMaintenanceTask => task !== null);
        saveHomeMaintenance(maintenance);
        restoredLifestyle = true;
      }
    }

    if (Array.isArray(parsed.debtItems)) {
      const validDebtItems = parsed.debtItems
        .map((entry: unknown) => normalizeDebtItem(entry))
        .filter((debt): debt is DebtItem => debt !== null);
      saveDebtItems(validDebtItems);
      restoredLifestyle = true;
    }

    if (parsed.nutrition && typeof parsed.nutrition === 'object') {
      const nutrition = parsed.nutrition as {
        recipes?: unknown;
        meals?: unknown;
        weeklyPlan?: unknown;
      };
      let restoredNutrition = false;
      if (Array.isArray(nutrition.recipes)) {
        saveRecipes(nutrition.recipes as RecipeItem[]);
        restoredNutrition = true;
      }
      if (Array.isArray(nutrition.meals)) {
        saveMealLogs(nutrition.meals as MealLogEntry[]);
        restoredNutrition = true;
      }
      if (Array.isArray(nutrition.weeklyPlan)) {
        saveWeeklyMealPlan(nutrition.weeklyPlan as WeeklyMealPlanSlot[]);
        restoredNutrition = true;
      }
      if (restoredNutrition) restoredLifestyle = true;
    }

    const nextCalendarEvents =
      parsed.calendarEvents !== undefined
        ? normalizeCalendarEventsList(parsed.calendarEvents)
        : loadCalendarEvents();
    const nextCalendarOverlays =
      parsed.calendarOverlays !== undefined
        ? normalizeOverlaySettings(parsed.calendarOverlays)
        : loadCalendarOverlays();

    if (parsed.calendarEvents !== undefined) {
      saveCalendarEvents(nextCalendarEvents);
    }
    if (parsed.calendarOverlays !== undefined) {
      saveCalendarOverlays(nextCalendarOverlays);
    }

    if (parsed.workout && typeof parsed.workout === 'object') {
      if (Array.isArray(parsed.workout.routines)) {
        deps.setRoutines(parsed.workout.routines);
      }
      if (Array.isArray(parsed.workout.sessions)) {
        deps.setSessions(parsed.workout.sessions);
      }
    }

    if (parsed.notes !== undefined) {
      const importedNotes = (Array.isArray(parsed.notes) ? parsed.notes : [])
        .map((entry: unknown) => normalizeNote(entry))
        .filter(
          (note): note is NonNullable<ReturnType<typeof normalizeNote>> => note !== null,
        );
      await saveNotes(importedNotes);
    }

    if (restoredLifestyle && typeof window !== 'undefined') {
      window.dispatchEvent(new Event(LIFESTYLE_RESTORE_EVENT));
    }

    deps.init({
      items: importedItems,
      categories: safeCategories,
      prefs: nextPrefs,
      accounts: validAccounts,
      transactions: validTransactions,
      savingsGoals: validGoals,
      recurringExpenses: validRecurring,
      debts: validDebts,
      calendarEvents: nextCalendarEvents,
      calendarOverlays: nextCalendarOverlays,
      view: 'list',
    });

    void deps.savePrefs(nextPrefs);

    if (isTauri()) {
      const nextRefs = new Set(
        importedItems.map((i) => i.imageData).filter((ref): ref is string => Boolean(ref)),
      );
      for (const oldItem of previousItems) {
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
      `Datos importados correctamente (${importedItems.length} artículos, ${validAccounts.length} cuentas, ${validGoals.length} metas)`,
    );
    return true;
  } catch (err: unknown) {
    const message =
      err instanceof Error
        ? err.message
        : 'Error al leer el archivo. Asegúrate de que sea un backup válido.';
    deps.showToast(message);
    return false;
  }
}
