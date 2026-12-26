import type {
  Account,
  CalendarEventItem,
  CalendarOverlaySettings,
  Debt,
  DebtItem,
  GroceryReceipt,
  HabitItem,
  HealthLog,
  HealthMeal,
  HealthRecord,
  Item,
  MealLogEntry,
  PantryItem,
  PersonalProject,
  Prefs,
  RecipeItem,
  RecurringExpense,
  SavingsGoal,
  StudyCheckpoint,
  StudyCourse,
  StudyCoursesData,
  StudyItem,
  StudySession,
  StudyTrack,
  TaskItem,
  TaskList,
  Transaction,
  WeeklyMealPlanSlot,
  WorkoutRoutine,
  WorkoutSession,
} from '@/lib/types';
import type { HomeMaintenanceTask, HomeSpace } from '@/lib/homeCare';

export interface BackupModulesData {
  tasksState?: {
    taskLists?: TaskList[];
    tasks?: TaskItem[];
  };
  habits?: HabitItem[];
  groceryState?: {
    pantryItems?: PantryItem[];
    groceryReceipts?: GroceryReceipt[];
  };
  workout?: {
    routines?: WorkoutRoutine[];
    sessions?: WorkoutSession[];
  };
  health?: {
    meals?: HealthMeal[];
    logs?: HealthLog[];
    records?: HealthRecord[];
  };
  notes?: unknown;
  homeCare?: {
    spaces?: HomeSpace[];
    maintenance?: HomeMaintenanceTask[];
  };
  calendarEvents?: CalendarEventItem[];
  calendarOverlays?: CalendarOverlaySettings;
  debtItems?: DebtItem[];
  nutrition?: {
    recipes?: RecipeItem[];
    meals?: MealLogEntry[];
    weeklyPlan?: WeeklyMealPlanSlot[];
  };
  studyCourses?: {
    tracks?: StudyTrack[];
    courses?: StudyCourse[];
    checkpoints?: StudyCheckpoint[];
    sessions?: StudySession[];
  };
}

export interface BackupExportData extends BackupModulesData {
  items: Item[];
  categories: string[];
  prefs: Prefs;
  accounts: Account[];
  transactions: Transaction[];
  savingsGoals: SavingsGoal[];
  recurringExpenses: RecurringExpense[];
  debts: Debt[];
  debtItems: DebtItem[];
  nutrition: {
    recipes: RecipeItem[];
    meals: MealLogEntry[];
    weeklyPlan: WeeklyMealPlanSlot[];
  };
  studyCourses: StudyCoursesData;
  studies: StudyItem[];
  personalProjects: PersonalProject[];
  projectCategories: string[];
  version: number;
}

export interface BackupImportData extends BackupModulesData {
  items?: unknown[];
  categories?: unknown;
  prefs?: unknown;
  accounts?: unknown[];
  transactions?: unknown[];
  savingsGoals?: unknown[];
  recurringExpenses?: unknown[];
  debts?: unknown[];
  studies?: unknown[];
  personalProjects?: unknown[];
  projectCategories?: unknown[];
}
