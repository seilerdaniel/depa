'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { arrayMove } from '@dnd-kit/sortable';
import {
  loadItems,
  loadCategories,
  loadPrefs,
  saveItems,
  savePrefs,
  saveCategories,
  mergeItemCategories,
  loadAccounts,
  loadTransactions,
  loadSavingsGoals,
  loadRecurringExpenses,
  loadDebts,
  saveAllState,
} from '@/lib/storage';
import {
  loadWorkoutRoutines,
  loadWorkoutSessions,
  saveWorkoutRoutines,
  saveWorkoutSessions,
} from '@/lib/workoutStorage';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_PREFS,
  CATEGORY_MAX_LENGTH,
  STORAGE_KEYS,
} from '@/lib/config';
import {
  createId,
  normalizeLabel,
  normalizeItem,
  normalizeAccount,
  normalizeTransaction,
  normalizeSavingsGoal,
  pruneTransactions,
  roundMoney,
  sameText,
  normalizeMonth,
  currentMonthKey,
  currentDateKey,
  normalizePrefs,
  normalizeBillingDay,
  normalizeRecurringExpense,
  convertCurrency,
  normalizeUsdRate,
  normalizeDebt,
  normalizeCategoryNames,
  readLastBackupAt,
  writeLastBackupAt,
} from '@/lib/utils';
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
  type HomeMaintenanceTask,
  type HomeSpace,
} from '@/lib/homeCare';
import type {
  Account,
  CalendarEventItem,
  CalendarOverlaySettings,
  Currency,
  Debt,
  DebtItem,
  EffortLevel,
  GroceryReceipt,
  HabitCompletionMode,
  HabitItem,
  HabitSkipReason,
  HealthLog,
  HealthMeal,
  HealthMealType,
  HealthRecord,
  HealthRecordKind,
  HealthRecordStatus,
  Installments,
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
  StudyCourseModality,
  StudyCourseProvider,
  StudyCourseStatus,
  StudyCoursesData,
  StudyItem,
  StudyKind,
  StudySession,
  StudyTrack,
  StudyTrackStatus,
  TaskItem,
  TaskList,
  Transaction,
  View,
  WeeklyMealPlanSlot,
  WorkoutFocus,
  WorkoutRoutine,
  WorkoutRoutineTemplateExercise,
  WorkoutSession,
} from '@/lib/types';
import {
  isTauri,
  isLocalImageRef,
  persistImageToDisk,
  readDiskImageAsDataUrl,
  deleteDiskImage,
} from '@/lib/nativeImages';
import {
  listAutoBackups,
  readAutoBackupContent,
  runAutoBackup,
  MIN_BACKUP_INTERVAL_MS,
} from '@/lib/autoBackup';
import {
  DEFAULT_CALENDAR_OVERLAYS,
  loadCalendarEvents,
  loadCalendarOverlays,
  normalizeCalendarEventsList,
  normalizeOverlaySettings,
  saveCalendarEvents,
  saveCalendarOverlays,
} from '@/lib/calendarAgenda';
import { loadStudies, saveStudies, LS_STUDIES_KEY } from '@/lib/studiesStorage';
import {
  STUDY_COURSE_MODALITIES,
  STUDY_COURSE_PROVIDERS,
  STUDY_COURSE_STATUSES,
  STUDY_TRACK_STATUSES,
  isStudyDateKey,
  loadStudyCoursesData,
  loadStudyCoursesDataSync,
  migrateLegacyStudiesToCourses,
  normalizeStudyCoursesData,
  saveStudyCoursesData,
} from '@/lib/studyCourses';
import { loadProjects, saveProjects, LS_PROJECTS_KEY } from '@/lib/projectsStorage';
import { loadHealth, saveHealth, LS_HEALTH_KEY, type HealthData } from '@/lib/healthStorage';
import {
  applyHabitCompletion,
  createHabitItem,
  createStarterHabits,
  isValidHabitDateKey,
  normalizeHabitItem,
  normalizeHabits,
  readHabitStarterStatus,
  toHabitDateKey,
  toggleHabitDay,
  writeHabitStarterStatus,
  type HabitStarterStatus,
} from '@/lib/habits';

export type Theme = 'light' | 'dark' | 'system';

const THEME_STORAGE_KEY = STORAGE_KEYS.THEME;
const LIFESTYLE_RESTORE_EVENT = 'depa:restore-lifestyle-modules';

// ==========================================
// HELPERS DE TIPOS Y NARROWING
// ==========================================
const isInstallmentsObject = (
  inst: Item['installments'],
): inst is Installments => typeof inst === 'object' && inst !== null;

const adjustBalance = (accounts: Account[], id: string, delta: number): Account[] =>
  accounts.map((acc) =>
    acc.id === id ? { ...acc, balance: roundMoney(acc.balance + delta) } : acc,
  );

const applyToBalances = (accounts: Account[], t: Transaction): Account[] => {
  if (t.type === 'ingreso') return adjustBalance(accounts, t.accountId, t.amount);
  if (t.type === 'gasto') return adjustBalance(accounts, t.accountId, -t.amount);

  let next = adjustBalance(accounts, t.accountId, -t.amount);
  if (t.destinationAccountId) next = adjustBalance(next, t.destinationAccountId, t.amount);
  return next;
};

const revertFromBalances = (accounts: Account[], t: Transaction): Account[] => {
  if (t.type === 'ingreso') return adjustBalance(accounts, t.accountId, -t.amount);
  if (t.type === 'gasto') return adjustBalance(accounts, t.accountId, t.amount);

  let next = adjustBalance(accounts, t.accountId, t.amount);
  if (t.destinationAccountId) next = adjustBalance(next, t.destinationAccountId, -t.amount);
  return next;
};

const normalizeDeadline = (value: string | null | undefined): string | null =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;

const todayIsoDate = (): string => new Date().toISOString().slice(0, 10);

// ==========================================
// ESTADO Y ACCIONES DEL REDUCER PRINCIPAL
// ==========================================
interface AppState {
  items: Item[];
  categories: string[];
  prefs: Prefs;
  accounts: Account[];
  transactions: Transaction[];
  savingsGoals: SavingsGoal[];
  recurringExpenses: RecurringExpense[];
  debts: Debt[];
  calendarEvents: CalendarEventItem[];
  calendarOverlays: CalendarOverlaySettings;
  view: View;
  ready: boolean;
  editingItem: Item | null;
  selectedItem: Item | null;
  buyPromptItemId: string | null;
}

type InitPayload = Omit<
  AppState,
  'ready' | 'editingItem' | 'selectedItem' | 'buyPromptItemId'
> & {
  selectedItem?: Item | null;
};

type Action =
  | { type: 'init'; payload: InitPayload }
  | { type: 'add'; item: Item }
  | { type: 'update'; item: Item }
  | { type: 'remove'; id: string }
  | { type: 'restore'; item: Item; index: number }
  | { type: 'toggle-bought'; id: string; bought: boolean; accountId?: string | null }
  | { type: 'restore-purchases'; itemId: string; transactions: Transaction[] }
  | { type: 'set-wishlist'; id: string; wishlist: boolean }
  | { type: 'set-prefs'; patch: Partial<Prefs> }
  | { type: 'add-category'; name: string }
  | { type: 'update-category'; oldName: string; newName: string }
  | { type: 'delete-category'; name: string }
  | { type: 'set-view'; view: View }
  | { type: 'set-editing'; item: Item | null }
  | { type: 'set-selected'; item: Item | null }
  | { type: 'set-buy-prompt'; id: string | null }
  | { type: 'reorder-items'; items: Item[] }
  | { type: 'add-account'; account: Account }
  | { type: 'update-account'; account: Account }
  | { type: 'delete-account'; id: string }
  | { type: 'add-transaction'; transaction: Transaction }
  | { type: 'add-transactions-batch'; transactions: Transaction[] }
  | { type: 'update-transaction'; transaction: Transaction }
  | { type: 'delete-transaction'; id: string }
  | { type: 'add-savings-goal'; goal: SavingsGoal }
  | { type: 'update-savings-goal'; goal: SavingsGoal }
  | { type: 'delete-savings-goal'; id: string }
  | { type: 'contribute-goal'; goalId: string; delta: number; transaction: Transaction | null }
  | { type: 'add-recurring'; expense: RecurringExpense }
  | { type: 'update-recurring'; expense: RecurringExpense }
  | { type: 'delete-recurring'; id: string }
  | { type: 'pay-recurring'; id: string; paidMonth: string; transaction: Transaction | null }
  | { type: 'add-debt'; debt: Debt }
  | { type: 'update-debt'; debt: Debt }
  | { type: 'delete-debt'; id: string }
  | { type: 'pay-debt'; id: string; amount: number; transaction: Transaction | null };

const detachLinkedPurchases = (s: AppState, itemId: string) => {
  const linked = s.transactions.filter(
    (t) => t.linkedItemId === itemId && t.type === 'gasto',
  );

  let accounts = s.accounts;
  for (const transaction of linked) accounts = revertFromBalances(accounts, transaction);

  return {
    accounts,
    transactions: s.transactions.filter(
      (t) => !(t.linkedItemId === itemId && t.type === 'gasto'),
    ),
  };
};

const withInstallmentStart = (item: Item): Item => {
  const inst = item.installments;
  if (!isInstallmentsObject(inst) || inst.count < 1 || inst.amount <= 0 || inst.startMonth) {
    return item;
  }

  const startMonth = normalizeMonth(item.purchaseMonth) ?? currentMonthKey();
  return { ...item, installments: { ...inst, startMonth } };
};

const reducer = (s: AppState, a: Action): AppState => {
  switch (a.type) {
    case 'init':
      return {
        ...a.payload,
        ready: true,
        editingItem: null,
        selectedItem: a.payload.selectedItem ?? null,
        buyPromptItemId: null,
      };
    case 'add':
      return { ...s, items: [a.item, ...s.items] };
    case 'update':
      return {
        ...s,
        items: s.items.map((i) => (i.id === a.item.id ? a.item : i)),
        editingItem: null,
      };
    case 'remove':
      return { ...s, items: s.items.filter((i) => i.id !== a.id) };
    case 'restore': {
      const items = s.items.slice();
      items.splice(a.index, 0, a.item);
      return { ...s, items };
    }
    case 'toggle-bought': {
      const found = s.items.find((i) => i.id === a.id);
      if (!found) return s;
      if (a.bought && found.bought) return s;

      const item = a.bought ? withInstallmentStart(found) : found;
      const items = s.items.map((i) => (i.id === a.id ? { ...i, bought: a.bought } : i));

      if (!a.bought) {
        return { ...s, ...detachLinkedPurchases(s, a.id), items };
      }

      if (!a.accountId) return { ...s, items };

      const account = s.accounts.find((acc) => acc.id === a.accountId);
      if (!account) return s;

      const inst = item.installments;
      const rawAmount =
        isInstallmentsObject(inst) && inst.count > 0 && inst.amount > 0
          ? roundMoney(inst.count * inst.amount)
          : item.price;

      const amount = convertCurrency(
        rawAmount,
        item.currency ?? 'ARS',
        account.currency ?? 'ARS',
        s.prefs.usdRate ?? undefined,
      );
      if (amount <= 0) return s;

      const transaction: Transaction = {
        id: createId(),
        accountId: a.accountId,
        destinationAccountId: null,
        type: 'gasto',
        amount,
        date: Date.now(),
        category: item.category,
        notes: `Compra: ${item.name}`,
        linkedItemId: item.id,
        createdAt: Date.now(),
      };

      return {
        ...s,
        items,
        accounts: applyToBalances(s.accounts, transaction),
        transactions: [transaction, ...s.transactions],
      };
    }
    case 'restore-purchases': {
      if (!s.items.some((i) => i.id === a.itemId)) return s;

      let accounts = s.accounts;
      for (const transaction of a.transactions) {
        accounts = applyToBalances(accounts, transaction);
      }

      return {
        ...s,
        accounts,
        transactions: [...a.transactions, ...s.transactions],
        items: s.items.map((i) => (i.id === a.itemId ? { ...i, bought: true } : i)),
      };
    }
    case 'set-wishlist': {
      const current = s.items.find((i) => i.id === a.id);
      const reverted = a.wishlist && current?.bought ? detachLinkedPurchases(s, a.id) : null;

      return {
        ...s,
        accounts: reverted ? reverted.accounts : s.accounts,
        transactions: reverted ? reverted.transactions : s.transactions,
        items: s.items.map((i) =>
          i.id === a.id
            ? { ...i, wishlist: a.wishlist, bought: a.wishlist ? false : i.bought }
            : i,
        ),
      };
    }
    case 'set-prefs':
      return { ...s, prefs: { ...s.prefs, ...a.patch } };
    case 'add-category':
      return { ...s, categories: [...s.categories, a.name] };
    case 'update-category':
      return {
        ...s,
        categories: s.categories.map((c) => (c === a.oldName ? a.newName : c)),
        items: s.items.map((i) => (i.category === a.oldName ? { ...i, category: a.newName } : i)),
      };
    case 'delete-category':
      return {
        ...s,
        categories: s.categories.filter((c) => c !== a.name),
        items: s.items.map((i) => (i.category === a.name ? { ...i, category: 'Otros' } : i)),
      };
    case 'set-view':
      return { ...s, view: a.view };
    case 'set-editing':
      return { ...s, editingItem: a.item };
    case 'set-selected':
      return { ...s, selectedItem: a.item };
    case 'set-buy-prompt':
      return { ...s, buyPromptItemId: a.id };
    case 'reorder-items':
      return { ...s, items: a.items };

    // ---------- FINANZAS ----------
    case 'add-account':
      return { ...s, accounts: [...s.accounts, a.account] };
    case 'update-account':
      return {
        ...s,
        accounts: s.accounts.map((acc) => (acc.id === a.account.id ? a.account : acc)),
      };
    case 'delete-account': {
      const affected = s.transactions.filter(
        (t) => t.accountId === a.id || t.destinationAccountId === a.id,
      );
      const affectedIds = new Set(affected.map((t) => t.id));

      let accounts = s.accounts.filter((acc) => acc.id !== a.id);
      for (const t of affected) accounts = revertFromBalances(accounts, t);

      return {
        ...s,
        accounts,
        transactions: s.transactions.filter((t) => !affectedIds.has(t.id)),
      };
    }
    case 'add-transaction':
      return {
        ...s,
        accounts: applyToBalances(s.accounts, a.transaction),
        transactions: [a.transaction, ...s.transactions],
      };
    case 'add-transactions-batch': {
      if (a.transactions.length === 0) return s;
      const deltas = new Map<string, number>();
      const bump = (id: string, delta: number) =>
        deltas.set(id, roundMoney((deltas.get(id) ?? 0) + delta));

      for (const transaction of a.transactions) {
        if (transaction.type === 'ingreso') {
          bump(transaction.accountId, transaction.amount);
        } else if (transaction.type === 'gasto') {
          bump(transaction.accountId, -transaction.amount);
        } else if (transaction.destinationAccountId) {
          bump(transaction.accountId, -transaction.amount);
          bump(transaction.destinationAccountId, transaction.amount);
        }
      }
      return {
        ...s,
        accounts: s.accounts.map((account) => {
          const delta = deltas.get(account.id);
          return delta ? { ...account, balance: roundMoney(account.balance + delta) } : account;
        }),
        transactions: [...a.transactions, ...s.transactions],
      };
    }
    case 'update-transaction':
      return {
        ...s,
        transactions: s.transactions.map((t) =>
          t.id === a.transaction.id
            ? {
              ...t,
              category: a.transaction.category,
              notes: a.transaction.notes,
              date: a.transaction.date,
            }
            : t,
        ),
      };
    case 'delete-transaction': {
      const transaction = s.transactions.find((t) => t.id === a.id);
      if (!transaction) return s;
      return {
        ...s,
        accounts: revertFromBalances(s.accounts, transaction),
        transactions: s.transactions.filter((t) => t.id !== a.id),
      };
    }

    // ---------- METAS DE AHORRO ----------
    case 'add-savings-goal':
      return { ...s, savingsGoals: [a.goal, ...s.savingsGoals] };
    case 'update-savings-goal':
      return {
        ...s,
        savingsGoals: s.savingsGoals.map((g) => (g.id === a.goal.id ? a.goal : g)),
      };
    case 'delete-savings-goal':
      return { ...s, savingsGoals: s.savingsGoals.filter((g) => g.id !== a.id) };
    case 'contribute-goal': {
      const goal = s.savingsGoals.find((g) => g.id === a.goalId);
      if (!goal || a.delta === 0) return s;

      const next: AppState = {
        ...s,
        savingsGoals: s.savingsGoals.map((g) =>
          g.id === a.goalId
            ? { ...g, currentAmount: Math.max(0, roundMoney(g.currentAmount + a.delta)) }
            : g,
        ),
      };
      if (!a.transaction) return next;
      return {
        ...next,
        accounts: applyToBalances(next.accounts, a.transaction),
        transactions: [a.transaction, ...next.transactions],
      };
    }

    // ---------- GASTOS FIJOS ----------
    case 'add-recurring':
      return { ...s, recurringExpenses: [a.expense, ...s.recurringExpenses] };
    case 'update-recurring':
      return {
        ...s,
        recurringExpenses: s.recurringExpenses.map((e) =>
          e.id === a.expense.id ? a.expense : e,
        ),
      };
    case 'delete-recurring':
      return {
        ...s,
        recurringExpenses: s.recurringExpenses.filter((e) => e.id !== a.id),
      };
    case 'pay-recurring': {
      const next: AppState = {
        ...s,
        recurringExpenses: s.recurringExpenses.map((e) =>
          e.id === a.id ? { ...e, lastPaidMonth: a.paidMonth } : e,
        ),
      };
      if (!a.transaction) return next;
      return {
        ...next,
        accounts: applyToBalances(next.accounts, a.transaction),
        transactions: [a.transaction, ...next.transactions],
      };
    }

    // ---------- DEUDAS ----------
    case 'add-debt':
      return { ...s, debts: [a.debt, ...s.debts] };
    case 'update-debt':
      return {
        ...s,
        debts: s.debts.map((d) => (d.id === a.debt.id ? a.debt : d)),
      };
    case 'delete-debt':
      return { ...s, debts: s.debts.filter((d) => d.id !== a.id) };
    case 'pay-debt': {
      const debt = s.debts.find((d) => d.id === a.id);
      if (!debt || a.amount <= 0) return s;

      const paidSoFar = debt.paidAmount ?? 0;
      const next: AppState = {
        ...s,
        debts: s.debts.map((d) => {
          if (d.id !== a.id) return d;
          const paidAmount = Math.min(
            d.totalAmount,
            roundMoney((d.paidAmount ?? 0) + a.amount),
          );
          return {
            ...d,
            paidAmount,
            remainingAmount: roundMoney(Math.max(0, d.totalAmount - paidAmount)),
          };
        }),
      };
      if (!a.transaction || paidSoFar < 0) return next;
      return {
        ...next,
        accounts: applyToBalances(next.accounts, a.transaction),
        transactions: [a.transaction, ...next.transactions],
      };
    }

    default:
      return s;
  }
};

const initialState: AppState = {
  items: [],
  categories: [...DEFAULT_CATEGORIES],
  prefs: DEFAULT_PREFS,
  accounts: [],
  transactions: [],
  savingsGoals: [],
  recurringExpenses: [],
  debts: [],
  calendarEvents: [],
  calendarOverlays: { ...DEFAULT_CALENDAR_OVERLAYS },
  view: 'home',
  ready: false,
  editingItem: null,
  selectedItem: null,
  buyPromptItemId: null,
};

// ==========================================
// CONTRATOS DE CONTEXTOS
// ==========================================
export interface ToastState {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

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
}

export interface DataValue {
  items: Item[];
  categories: string[];
  ready: boolean;
  lastBackupAt: number | null;
  addItem: (draft: Omit<Item, 'id' | 'createdAt' | 'bought'>) => boolean;
  updateItem: (item: Item) => void;
  removeItem: (id: string) => void;
  toggleBought: (id: string, bought: boolean, accountId?: string | null) => void;
  setWishlist: (id: string, wishlist: boolean) => boolean;
  reorderItems: (activeId: string, overId: string) => void;
  addCategory: (name: string) => boolean;
  updateCategory: (oldName: string, newName: string) => boolean;
  deleteCategory: (name: string) => void;
  exportData: () => void;
  importData: (file: File) => void;
  triggerManualLocalBackup: () => Promise<boolean>;
  restoreLocalBackup: (fileName: string) => Promise<boolean>;
  tasks: TaskItem[];
  taskLists: TaskList[];
  habits: HabitItem[];
}

export interface PrefsValue {
  prefs: Prefs;
  setPrefs: (patch: Partial<Prefs>) => void;
}

export interface TransactionSource {
  currency?: Currency;
  taxPercent?: number;
}

export interface FinanceValue {
  accounts: Account[];
  transactions: Transaction[];
  savingsGoals: SavingsGoal[];
  recurringExpenses: RecurringExpense[];
  debts: Debt[];
  addAccount: (draft: Omit<Account, 'id' | 'createdAt'>) => boolean;
  updateAccount: (account: Account) => boolean;
  deleteAccount: (id: string) => void;
  addTransaction: (draft: Omit<Transaction, 'id'>, source?: TransactionSource) => boolean;
  addTransactionsBatch: (
    drafts: Array<Omit<Transaction, 'id'>>,
    source?: TransactionSource,
  ) => number;
  updateTransaction: (
    id: string,
    patch: { category: string; notes: string; date: number },
  ) => boolean;
  deleteTransaction: (id: string) => void;
  addSavingsGoal: (draft: Omit<SavingsGoal, 'id' | 'createdAt'>) => boolean;
  updateSavingsGoal: (goal: SavingsGoal) => boolean;
  deleteSavingsGoal: (id: string) => void;
  contributeToGoal: (goalId: string, amount: number, accountId?: string | null) => boolean;
  addRecurringExpense: (draft: Omit<RecurringExpense, 'id' | 'createdAt'>) => boolean;
  updateRecurringExpense: (expense: RecurringExpense) => boolean;
  deleteRecurringExpense: (id: string) => void;
  payRecurringExpense: (id: string, accountId?: string | null, customAmount?: number) => boolean;
  addDebt: (draft: Omit<Debt, 'id' | 'createdAt'>) => boolean;
  updateDebt: (debt: Debt) => boolean;
  deleteDebt: (id: string) => void;
  payDebtInstallment: (
    debtId: string,
    amount: number,
    accountId?: string | null,
    customNote?: string,
  ) => boolean;
}

export interface UIValue {
  view: View;
  setView: (v: View) => void;
  editingItem: Item | null;
  setEditingItem: (item: Item | null) => void;
  selectedItem: Item | null;
  setSelectedItem: (item: Item | null) => void;
  buyPromptItemId: string | null;
  setBuyPromptItemId: (id: string | null) => void;
  isCategoryManagerOpen: boolean;
  setCategoryManagerOpen: (open: boolean) => void;
  isSettingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
  quickAction: QuickAction | null;
  requestQuickAction: (action: QuickAction) => void;
  clearQuickAction: () => void;
  theme: Theme;
  setTheme: (t: Theme) => void;
}

export type QuickAction = 'expense' | 'purchase';

export interface ToastValue {
  toast: ToastState | null;
  showToast: (message: string, opts?: { actionLabel?: string; onAction?: () => void }) => void;
  hideToast: () => void;
  announce: (msg: string) => void;
}

export interface TasksContextValue {
  taskLists: TaskList[];
  tasks: TaskItem[];
  addTaskList: (input: Partial<TaskList> & { name: string }) => TaskList;
  updateTaskList: (id: string, patch: Partial<TaskList>) => void;
  deleteTaskList: (id: string) => void;
  addTask: (input: Partial<TaskItem> & { title: string }) => TaskItem;
  updateTask: (id: string, patch: Partial<TaskItem>) => void;
  deleteTask: (id: string) => void;
  toggleTaskCompleted: (id: string) => void;
  toggleTaskImportant: (id: string) => void;
  toggleTaskSubtask: (taskId: string, subtaskId: string) => void;
  addTaskSubtask: (taskId: string, title: string) => void;
  deleteTaskSubtask: (taskId: string, subtaskId: string) => void;
}

export interface HabitsContextValue {
  habits: HabitItem[];
  addHabit: (input: Partial<HabitItem> & { name: string }) => HabitItem;
  updateHabit: (id: string, patch: Partial<HabitItem>) => void;
  deleteHabit: (id: string) => void;
  toggleHabitDate: (id: string, dateStr: string) => void;
  setHabitCompletion: (
    id: string,
    dateStr: string,
    mode: HabitCompletionMode,
    skipReason?: HabitSkipReason,
  ) => void;
  clearHabitCompletion: (id: string, dateStr: string) => void;
  toggleHabitArchived: (id: string) => void;
  loadStarterHabits: () => boolean;
  dismissStarterHabits: () => void;
  starterHabitsDismissed: boolean;
}

export interface StudiesContextValue {
  studies: StudyItem[];
  isLoading: boolean;
  addStudy: (input: Partial<StudyItem> & { title: string; kind: StudyKind }) => StudyItem;
  updateStudy: (id: string, patch: Partial<StudyItem>) => void;
  deleteStudy: (id: string) => void;
  tracks: StudyTrack[];
  courses: StudyCourse[];
  checkpoints: StudyCheckpoint[];
  sessions: StudySession[];
  addTrack: (input: Partial<StudyTrack> & { title: string }) => StudyTrack;
  updateTrack: (id: string, patch: Partial<StudyTrack>) => void;
  deleteTrack: (id: string) => void;
  addCourse: (input: Partial<StudyCourse> & { title: string }) => StudyCourse;
  updateCourse: (id: string, patch: Partial<StudyCourse>) => void;
  deleteCourse: (id: string) => void;
  addCheckpoint: (courseId: string, input: Partial<StudyCheckpoint> & { title: string }) => StudyCheckpoint;
  addCheckpoints: (courseId: string, titles: string[]) => StudyCheckpoint[];
  updateCheckpoint: (id: string, patch: Partial<StudyCheckpoint>) => void;
  deleteCheckpoint: (id: string) => void;
  addSession: (input: Partial<StudySession> & { courseId: string; minutes: number }) => StudySession;
  deleteSession: (id: string) => void;
}

export interface ProjectsContextValue {
  projects: PersonalProject[];
  isLoading: boolean;
  addProject: (input: Partial<PersonalProject> & { name: string }) => PersonalProject;
  updateProject: (id: string, patch: Partial<PersonalProject>) => void;
  deleteProject: (id: string) => void;
  addProjectChecklistItem: (projectId: string, title: string) => void;
  toggleProjectChecklistItem: (projectId: string, itemId: string) => void;
  deleteProjectChecklistItem: (projectId: string, itemId: string) => void;
}

export interface HealthContextValue {
  meals: HealthMeal[];
  logs: HealthLog[];
  records: HealthRecord[];
  isLoading: boolean;
  addMeal: (input: Partial<HealthMeal> & { title: string; mealType: HealthMealType }) => HealthMeal;
  updateMeal: (id: string, patch: Partial<HealthMeal>) => void;
  deleteMeal: (id: string) => void;
  upsertLog: (input: Partial<HealthLog> & { date: string }) => HealthLog;
  incrementWater: (date: string, delta: number) => void;
  addRecord: (input: Partial<HealthRecord> & { title: string; kind: HealthRecordKind }) => HealthRecord;
  updateRecord: (id: string, patch: Partial<HealthRecord>) => void;
  deleteRecord: (id: string) => void;
  setRecordStatus: (id: string, status: HealthRecordStatus) => void;
}

export interface GroceryCheckoutInput {
  store: string;
  date?: number;
  accountId?: string | null;
  extraDiscount?: number;
  notes?: string;
  createExpenseTransaction?: boolean;
  onCreateTransaction?: (tx: Omit<Transaction, 'id'>) => string | null | undefined;
}

export interface GroceryContextValue {
  pantryItems: PantryItem[];
  groceryReceipts: GroceryReceipt[];
  addPantryItem: (input: Partial<PantryItem> & { name: string }) => PantryItem;
  updatePantryItem: (id: string, patch: Partial<PantryItem>) => void;
  deletePantryItem: (id: string) => void;
  setPantryItemStatus: (id: string, status: PantryItem['status']) => void;
  checkoutGroceryCart: (input: GroceryCheckoutInput) => GroceryReceipt | null;
  deleteGroceryReceipt: (id: string) => void;
}

const EXTRA_KEYS = {
  TASKS: 'depa.tasks.v1',
  HABITS: 'depa.habits.v1',
  GROCERY: 'depa.grocery.v1',
  STUDIES: LS_STUDIES_KEY,
  PROJECTS: LS_PROJECTS_KEY,
  HEALTH: LS_HEALTH_KEY,
} as const;

const DEFAULT_TASK_LISTS: TaskList[] = [
  { id: 'list-general', name: 'General', color: 'accent', createdAt: 1 },
  { id: 'list-tramites', name: 'Trámites', color: 'high', createdAt: 2 },
  { id: 'list-hogar', name: 'Departamento', color: 'low', createdAt: 3 },
];

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Evita romper en modo privado o cuota llena
  }
}

const TasksContext = createContext<TasksContextValue | null>(null);
const HabitsContext = createContext<HabitsContextValue | null>(null);
const GroceryContext = createContext<GroceryContextValue | null>(null);
const StudiesContext = createContext<StudiesContextValue | null>(null);
const ProjectsContext = createContext<ProjectsContextValue | null>(null);
const HealthContext = createContext<HealthContextValue | null>(null);

export function LifestyleModulesProvider({ children }: { children: ReactNode }) {
  const { addTransaction } = useFinance();

  const [tasksState, setTasksState] = useState<{
    taskLists: TaskList[];
    tasks: TaskItem[];
  }>(() => {
    const saved = readJson<{ taskLists?: TaskList[]; tasks?: TaskItem[] }>(EXTRA_KEYS.TASKS, {});
    return {
      taskLists:
        Array.isArray(saved.taskLists) && saved.taskLists.length > 0
          ? saved.taskLists
          : DEFAULT_TASK_LISTS,
      tasks: Array.isArray(saved.tasks) ? saved.tasks : [],
    };
  });

  useEffect(() => {
    writeJson(EXTRA_KEYS.TASKS, tasksState);
  }, [tasksState]);

  const addTaskList = useCallback(
    (input: Partial<TaskList> & { name: string }): TaskList => {
      const now = Date.now();
      const created: TaskList = {
        id: createId(),
        name: normalizeLabel(input.name, 40) || 'Lista',
        color: input.color ?? 'accent',
        createdAt: now,
      };
      setTasksState((prev) => ({ ...prev, taskLists: [...prev.taskLists, created] }));
      return created;
    },
    [],
  );

  const updateTaskList = useCallback((id: string, patch: Partial<TaskList>) => {
    setTasksState((prev) => ({
      ...prev,
      taskLists: prev.taskLists.map((l) =>
        l.id === id
          ? {
            ...l,
            ...patch,
            name: patch.name !== undefined ? normalizeLabel(patch.name, 40) || l.name : l.name,
          }
          : l,
      ),
    }));
  }, []);

  const deleteTaskList = useCallback((id: string) => {
    setTasksState((prev) => {
      const remainingLists = prev.taskLists.filter((l) => l.id !== id);
      const fallbackId = remainingLists[0]?.id ?? 'list-general';
      return {
        taskLists: remainingLists.length > 0 ? remainingLists : DEFAULT_TASK_LISTS,
        tasks: prev.tasks.map((t) => (t.listId === id ? { ...t, listId: fallbackId } : t)),
      };
    });
  }, []);

  const addTask = useCallback(
    (input: Partial<TaskItem> & { title: string }): TaskItem => {
      const now = Date.now();
      const created: TaskItem = {
        id: createId(),
        listId: input.listId || tasksState.taskLists[0]?.id || 'list-general',
        title: normalizeLabel(input.title, 120) || 'Nueva tarea',
        notes: normalizeLabel(input.notes, 300),
        dueDate: input.dueDate ?? null,
        completed: Boolean(input.completed),
        completedAt: input.completed ? now : null,
        important: Boolean(input.important),
        subtasks: Array.isArray(input.subtasks) ? input.subtasks : [],
        createdAt: now,
        updatedAt: now,
      };
      setTasksState((prev) => ({ ...prev, tasks: [created, ...prev.tasks] }));
      return created;
    },
    [tasksState.taskLists],
  );

  const updateTask = useCallback((id: string, patch: Partial<TaskItem>) => {
    setTasksState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => {
        if (t.id !== id) return t;
        const nextCompleted = patch.completed !== undefined ? patch.completed : t.completed;
        return {
          ...t,
          ...patch,
          completed: nextCompleted,
          completedAt: nextCompleted ? t.completedAt ?? Date.now() : null,
          updatedAt: Date.now(),
        };
      }),
    }));
  }, []);

  const deleteTask = useCallback((id: string) => {
    setTasksState((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.id !== id),
    }));
  }, []);

  const toggleTaskCompleted = useCallback((id: string) => {
    setTasksState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => {
        if (t.id !== id) return t;
        const next = !t.completed;
        return {
          ...t,
          completed: next,
          completedAt: next ? Date.now() : null,
          updatedAt: Date.now(),
        };
      }),
    }));
  }, []);

  const toggleTaskImportant = useCallback((id: string) => {
    setTasksState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === id ? { ...t, important: !t.important, updatedAt: Date.now() } : t,
      ),
    }));
  }, []);

  const toggleTaskSubtask = useCallback((taskId: string, subtaskId: string) => {
    setTasksState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? {
            ...t,
            subtasks: t.subtasks.map((s) => (s.id === subtaskId ? { ...s, done: !s.done } : s)),
            updatedAt: Date.now(),
          }
          : t,
      ),
    }));
  }, []);

  const addTaskSubtask = useCallback((taskId: string, title: string) => {
    const clean = normalizeLabel(title, 100);
    if (!clean) return;
    setTasksState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? {
            ...t,
            subtasks: [...t.subtasks, { id: createId(), title: clean, done: false }],
            updatedAt: Date.now(),
          }
          : t,
      ),
    }));
  }, []);

  const deleteTaskSubtask = useCallback((taskId: string, subtaskId: string) => {
    setTasksState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? {
            ...t,
            subtasks: t.subtasks.filter((s) => s.id !== subtaskId),
            updatedAt: Date.now(),
          }
          : t,
      ),
    }));
  }, []);

  const tasksValue = useMemo<TasksContextValue>(
    () => ({
      taskLists: tasksState.taskLists,
      tasks: tasksState.tasks,
      addTaskList,
      updateTaskList,
      deleteTaskList,
      addTask,
      updateTask,
      deleteTask,
      toggleTaskCompleted,
      toggleTaskImportant,
      toggleTaskSubtask,
      addTaskSubtask,
      deleteTaskSubtask,
    }),
    [
      tasksState,
      addTaskList,
      updateTaskList,
      deleteTaskList,
      addTask,
      updateTask,
      deleteTask,
      toggleTaskCompleted,
      toggleTaskImportant,
      toggleTaskSubtask,
      addTaskSubtask,
      deleteTaskSubtask,
    ],
  );

  const [habits, setHabits] = useState<HabitItem[]>(() => {
    const saved = readJson<HabitItem[]>(EXTRA_KEYS.HABITS, []);
    return normalizeHabits(saved);
  });

  const [habitStarterStatus, setHabitStarterStatus] = useState<HabitStarterStatus | null>(
    () => readHabitStarterStatus(),
  );
  const habitSeedChecked = useRef(false);

  useEffect(() => {
    writeJson(EXTRA_KEYS.HABITS, habits);
  }, [habits]);

  useEffect(() => {
    if (habitSeedChecked.current) return;
    habitSeedChecked.current = true;
    const currentStatus = readHabitStarterStatus();
    if (currentStatus !== null) {
      setHabitStarterStatus(currentStatus);
      return;
    }
    if (habits.length > 0) {
      writeHabitStarterStatus('seeded');
      setHabitStarterStatus('seeded');
      return;
    }
    const seeded = createStarterHabits();
    writeJson(EXTRA_KEYS.HABITS, seeded);
    writeHabitStarterStatus('seeded');
    setHabitStarterStatus('seeded');
    setHabits(seeded);
  }, [habits]);

  const addHabit = useCallback(
    (input: Partial<HabitItem> & { name: string }): HabitItem => {
      const created = createHabitItem(input, Date.now());
      setHabits((prev) => [created, ...prev]);
      return created;
    },
    [],
  );

  const updateHabit = useCallback((id: string, patch: Partial<HabitItem>) => {
    const now = Date.now();
    setHabits((prev) =>
      prev.map((h) => {
        if (h.id !== id) return h;
        const nextPatch: Partial<HabitItem> = { ...patch };
        if ('pausedUntil' in patch) {
          const until = isValidHabitDateKey(patch.pausedUntil) ? patch.pausedUntil : undefined;
          if (!until) {
            nextPatch.pausedUntil = undefined;
            nextPatch.pausedFrom = undefined;
          } else {
            nextPatch.pausedUntil = until;
            if (!('pausedFrom' in patch)) {
              const todayKey = toHabitDateKey(new Date(now));
              const keepExistingPause =
                until === h.pausedUntil && isValidHabitDateKey(h.pausedFrom);
              nextPatch.pausedFrom = keepExistingPause
                ? h.pausedFrom
                : until >= todayKey
                  ? todayKey
                  : until;
            }
          }
        }
        const candidate = { ...h, ...nextPatch, updatedAt: now };
        return normalizeHabitItem(candidate, now) ?? candidate;
      }),
    );
  }, []);

  const deleteHabit = useCallback((id: string) => {
    setHabits((prev) => prev.filter((h) => h.id !== id));
  }, []);

  const toggleHabitDate = useCallback((id: string, dateStr: string) => {
    if (!isValidHabitDateKey(dateStr)) return;
    const now = Date.now();
    setHabits((prev) =>
      prev.map((h) => (h.id === id ? toggleHabitDay(h, dateStr, now) : h)),
    );
  }, []);

  const setHabitCompletion = useCallback(
    (
      id: string,
      dateStr: string,
      mode: HabitCompletionMode,
      skipReason?: HabitSkipReason,
    ) => {
      if (!isValidHabitDateKey(dateStr)) return;
      const now = Date.now();
      setHabits((prev) =>
        prev.map((h) =>
          h.id === id ? applyHabitCompletion(h, dateStr, mode, skipReason, now) : h,
        ),
      );
    },
    [],
  );

  const clearHabitCompletion = useCallback((id: string, dateStr: string) => {
    if (!isValidHabitDateKey(dateStr)) return;
    const now = Date.now();
    setHabits((prev) =>
      prev.map((h) =>
        h.id === id ? applyHabitCompletion(h, dateStr, null, undefined, now) : h,
      ),
    );
  }, []);

  const toggleHabitArchived = useCallback((id: string) => {
    setHabits((prev) =>
      prev.map((h) => (h.id === id ? { ...h, archived: !h.archived, updatedAt: Date.now() } : h)),
    );
  }, []);

  const loadStarterHabits = useCallback((): boolean => {
    if (habits.length > 0 || habitStarterStatus === 'dismissed') return false;
    const seeded = createStarterHabits();
    setHabits(seeded);
    writeJson(EXTRA_KEYS.HABITS, seeded);
    writeHabitStarterStatus('seeded');
    setHabitStarterStatus('seeded');
    return true;
  }, [habits.length, habitStarterStatus]);

  const dismissStarterHabits = useCallback(() => {
    writeHabitStarterStatus('dismissed');
    setHabitStarterStatus('dismissed');
  }, []);

  const habitsValue = useMemo<HabitsContextValue>(
    () => ({
      habits,
      addHabit,
      updateHabit,
      deleteHabit,
      toggleHabitDate,
      setHabitCompletion,
      clearHabitCompletion,
      toggleHabitArchived,
      loadStarterHabits,
      dismissStarterHabits,
      starterHabitsDismissed: habitStarterStatus === 'dismissed',
    }),
    [
      habits,
      addHabit,
      updateHabit,
      deleteHabit,
      toggleHabitDate,
      setHabitCompletion,
      clearHabitCompletion,
      toggleHabitArchived,
      loadStarterHabits,
      dismissStarterHabits,
      habitStarterStatus,
    ],
  );

  // Fuente única de verdad de despensa/tickets: localStorage `depa.grocery.v1`
  // (el backup/import lee y escribe esta misma clave). No se espeja en SQLite.
  const [groceryState, setGroceryState] = useState<{
    pantryItems: PantryItem[];
    groceryReceipts: GroceryReceipt[];
  }>(() => {
    const saved = readJson<{
      pantryItems?: PantryItem[];
      groceryReceipts?: GroceryReceipt[];
    }>(EXTRA_KEYS.GROCERY, {});
    return {
      pantryItems: Array.isArray(saved.pantryItems) ? saved.pantryItems : [],
      groceryReceipts: Array.isArray(saved.groceryReceipts) ? saved.groceryReceipts : [],
    };
  });

  useEffect(() => {
    writeJson(EXTRA_KEYS.GROCERY, groceryState);
  }, [groceryState]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onRestore = () => {
      const savedTasks = readJson<{ taskLists?: TaskList[]; tasks?: TaskItem[] }>(
        EXTRA_KEYS.TASKS,
        {},
      );
      setTasksState({
        taskLists:
          Array.isArray(savedTasks.taskLists) && savedTasks.taskLists.length > 0
            ? savedTasks.taskLists
            : DEFAULT_TASK_LISTS,
        tasks: Array.isArray(savedTasks.tasks) ? savedTasks.tasks : [],
      });

      const savedHabits = readJson<HabitItem[]>(EXTRA_KEYS.HABITS, []);
      setHabits(normalizeHabits(savedHabits));

      const savedGrocery = readJson<{
        pantryItems?: PantryItem[];
        groceryReceipts?: GroceryReceipt[];
      }>(EXTRA_KEYS.GROCERY, {});
      setGroceryState({
        pantryItems: Array.isArray(savedGrocery.pantryItems) ? savedGrocery.pantryItems : [],
        groceryReceipts: Array.isArray(savedGrocery.groceryReceipts)
          ? savedGrocery.groceryReceipts
          : [],
      });

      const savedStudies = readJson<StudyItem[]>(EXTRA_KEYS.STUDIES, []);
      setStudies(Array.isArray(savedStudies) ? savedStudies : []);
      studiesHydrated.current = true;

      const savedStudyCourses = loadStudyCoursesDataSync();
      setStudyCoursesData(savedStudyCourses);
      studyCoursesSavedSnapshot.current = JSON.stringify(savedStudyCourses);
      studyCoursesHydrated.current = true;
      studyCoursesMigrationChecked.current = true;
      setIsStudyCoursesLoading(false);

      const savedProjects = readJson<PersonalProject[]>(EXTRA_KEYS.PROJECTS, []);
      setProjects(Array.isArray(savedProjects) ? savedProjects : []);
      projectsHydrated.current = true;

      const savedHealth = readJson<HealthData>(EXTRA_KEYS.HEALTH, {
        meals: [],
        logs: [],
        records: [],
      });
      setHealthData({
        meals: Array.isArray(savedHealth.meals) ? savedHealth.meals : [],
        logs: Array.isArray(savedHealth.logs) ? savedHealth.logs : [],
        records: Array.isArray(savedHealth.records) ? savedHealth.records : [],
      });
      healthHydrated.current = true;
    };

    window.addEventListener(LIFESTYLE_RESTORE_EVENT, onRestore);
    return () => window.removeEventListener(LIFESTYLE_RESTORE_EVENT, onRestore);
  }, []);

  const addPantryItem = useCallback(
    (input: Partial<PantryItem> & { name: string }): PantryItem => {
      const now = Date.now();
      const unitPrice = roundMoney(Number(input.unitPrice ?? input.regularPrice) || 0);
      const regularPrice = roundMoney(Number(input.regularPrice ?? unitPrice) || unitPrice);
      const created: PantryItem = {
        id: createId(),
        name: normalizeLabel(input.name, 80) || 'Producto',
        aisle: input.aisle ?? 'almacen',
        status: input.status ?? 'falta',
        quantity: Math.max(0, Number(input.quantity) || 0),
        minStock: Math.max(0, Number(input.minStock) || 1),
        unit: input.unit ?? 'un',
        netContent: input.netContent ?? null,
        healthProfile: input.healthProfile ?? 'basico',
        dealType: input.dealType ?? 'normal',
        regularPrice,
        unitPrice,
        lastPaidPrice: input.lastPaidPrice ?? null,
        bestPrice: input.bestPrice ?? (unitPrice > 0 ? unitPrice : null),
        bestPriceStore: normalizeLabel(input.bestPriceStore, 60),
        preferredStore: normalizeLabel(input.preferredStore, 60),
        notes: normalizeLabel(input.notes, 200),
        createdAt: now,
        updatedAt: now,
      };
      setGroceryState((prev) => ({ ...prev, pantryItems: [created, ...prev.pantryItems] }));
      return created;
    },
    [],
  );

  const updatePantryItem = useCallback((id: string, patch: Partial<PantryItem>) => {
    setGroceryState((prev) => ({
      ...prev,
      pantryItems: prev.pantryItems.map((item) =>
        item.id === id ? { ...item, ...patch, updatedAt: Date.now() } : item,
      ),
    }));
  }, []);

  const deletePantryItem = useCallback((id: string) => {
    setGroceryState((prev) => ({
      ...prev,
      pantryItems: prev.pantryItems.filter((item) => item.id !== id),
    }));
  }, []);

  const setPantryItemStatus = useCallback((id: string, status: PantryItem['status']) => {
    setGroceryState((prev) => ({
      ...prev,
      pantryItems: prev.pantryItems.map((item) =>
        item.id === id ? { ...item, status, updatedAt: Date.now() } : item,
      ),
    }));
  }, []);

  const checkoutGroceryCart = useCallback(
    (input: GroceryCheckoutInput): GroceryReceipt | null => {
      const cartItems = groceryState.pantryItems.filter((i) => i.status === 'en_carrito');
      if (cartItems.length === 0) return null;

      const now = Date.now();
      const store = normalizeLabel(input.store, 80) || 'Supermercado';
      const extraDiscount = roundMoney(Math.max(0, Number(input.extraDiscount) || 0));

      let subtotalRegular = 0;
      let subtotalAfterItemDeals = 0;
      let healthySpend = 0;
      let basicSpend = 0;
      let treatSpend = 0;

      const receiptItems = cartItems.map((item) => {
        const qty = Math.max(1, Number(item.quantity) || 1);
        const regUnit = roundMoney(Math.max(item.regularPrice || 0, item.unitPrice || 0));
        const paidUnit = roundMoney(Math.max(0, item.unitPrice || item.regularPrice || 0));
        const regTotal = roundMoney(regUnit * qty);
        const paidTotal = roundMoney(paidUnit * qty);

        subtotalRegular = roundMoney(subtotalRegular + regTotal);
        subtotalAfterItemDeals = roundMoney(subtotalAfterItemDeals + paidTotal);

        if (item.healthProfile === 'saludable') healthySpend = roundMoney(healthySpend + paidTotal);
        else if (item.healthProfile === 'antojo') treatSpend = roundMoney(treatSpend + paidTotal);
        else basicSpend = roundMoney(basicSpend + paidTotal);

        return {
          pantryItemId: item.id,
          name: item.name,
          aisle: item.aisle,
          quantity: qty,
          unit: item.unit,
          healthProfile: item.healthProfile,
          dealType: item.dealType,
          regularPrice: regTotal,
          paidPrice: paidTotal,
        };
      });

      const totalPaid = roundMoney(Math.max(0, subtotalAfterItemDeals - extraDiscount));
      const totalSaved = roundMoney(Math.max(0, subtotalRegular - totalPaid));

      let transactionId: string | null = null;
      const shouldCreateExpense =
        input.createExpenseTransaction !== false &&
        Boolean(input.accountId) &&
        totalPaid > 0;

      if (shouldCreateExpense && input.accountId) {
        const draft: Omit<Transaction, 'id'> = {
          accountId: input.accountId,
          destinationAccountId: null,
          type: 'gasto',
          amount: totalPaid,
          date: input.date ?? now,
          category: 'Súper / Despensa',
          notes: input.notes ? `${store} · ${input.notes}` : `Compra súper en ${store}`,
          linkedItemId: null,
          recurringExpenseId: null,
          createdAt: now,
        };

        if (input.onCreateTransaction) {
          transactionId = input.onCreateTransaction(draft) ?? null;
        } else {
          addTransaction(draft);
        }
      }

      const receipt: GroceryReceipt = {
        id: createId(),
        store,
        date: input.date ?? now,
        accountId: input.accountId ?? null,
        transactionId,
        subtotalRegular,
        subtotalAfterItemDeals,
        extraDiscount,
        totalPaid,
        totalSaved,
        healthySpend,
        basicSpend,
        treatSpend,
        items: receiptItems,
        notes: normalizeLabel(input.notes, 250),
        createdAt: now,
      };

      const cartIds = new Set(cartItems.map((i) => i.id));
      setGroceryState((prev) => ({
        pantryItems: prev.pantryItems.map((item) => {
          if (!cartIds.has(item.id)) return item;
          const paidUnit = roundMoney(Math.max(0, item.unitPrice || item.regularPrice || 0));
          const nextBest =
            paidUnit > 0 && (item.bestPrice == null || paidUnit < item.bestPrice)
              ? paidUnit
              : item.bestPrice;
          const nextBestStore =
            paidUnit > 0 && (item.bestPrice == null || paidUnit < item.bestPrice)
              ? store
              : item.bestPriceStore;
          return {
            ...item,
            status: 'en_stock',
            quantity: roundMoney(item.quantity + Math.max(1, item.quantity || 1)),
            lastPaidPrice: paidUnit > 0 ? paidUnit : item.lastPaidPrice,
            bestPrice: nextBest,
            bestPriceStore: nextBestStore,
            updatedAt: now,
          };
        }),
        groceryReceipts: [receipt, ...prev.groceryReceipts],
      }));

      return receipt;
    },
    [groceryState.pantryItems, addTransaction],
  );

  const deleteGroceryReceipt = useCallback((id: string) => {
    setGroceryState((prev) => ({
      ...prev,
      groceryReceipts: prev.groceryReceipts.filter((r) => r.id !== id),
    }));
  }, []);

  const groceryValue = useMemo<GroceryContextValue>(
    () => ({
      pantryItems: groceryState.pantryItems,
      groceryReceipts: groceryState.groceryReceipts,
      addPantryItem,
      updatePantryItem,
      deletePantryItem,
      setPantryItemStatus,
      checkoutGroceryCart,
      deleteGroceryReceipt,
    }),
    [
      groceryState,
      addPantryItem,
      updatePantryItem,
      deletePantryItem,
      setPantryItemStatus,
      checkoutGroceryCart,
      deleteGroceryReceipt,
    ],
  );

  const [studies, setStudies] = useState<StudyItem[]>(() => {
    const saved = readJson<StudyItem[]>(EXTRA_KEYS.STUDIES, []);
    return Array.isArray(saved) ? saved : [];
  });
  const [isStudiesLoading, setIsStudiesLoading] = useState(true);
  const studiesHydrated = useRef(false);
  const studiesSavedSnapshot = useRef<string | null>(null);

  useEffect(() => {
    let alive = true;
    void loadStudies().then((loaded) => {
      if (!alive) return;
      studiesSavedSnapshot.current = JSON.stringify(loaded);
      setStudies(loaded);
      studiesHydrated.current = true;
      setIsStudiesLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!studiesHydrated.current) return;
    const serialized = JSON.stringify(studies);
    if (studiesSavedSnapshot.current === serialized) return;
    studiesSavedSnapshot.current = serialized;
    void saveStudies(studies);
  }, [studies]);

  const addStudy = useCallback(
    (input: Partial<StudyItem> & { title: string; kind: StudyKind }): StudyItem => {
      const now = Date.now();
      const created: StudyItem = {
        id: createId(),
        kind: input.kind,
        title: normalizeLabel(input.title, 160) || 'Nuevo estudio',
        description:
          typeof input.description === 'string'
            ? input.description.trim().slice(0, 2000)
            : '',
        status: input.status ?? 'pendiente',
        platform: normalizeLabel(input.platform, 120),
        instructor: normalizeLabel(input.instructor, 120),
        url: normalizeLabel(input.url, 2048),
        progress: Math.max(0, Math.min(100, Math.round(Number(input.progress) || 0))),
        institution: normalizeLabel(input.institution, 120),
        period: normalizeLabel(input.period, 80),
        grade:
          typeof input.grade === 'number' && Number.isFinite(input.grade)
            ? input.grade
            : null,
        content: typeof input.content === 'string' ? input.content.slice(0, 20000) : '',
        tags: Array.isArray(input.tags)
          ? input.tags.map((tag) => normalizeLabel(tag, 24)).filter(Boolean).slice(0, 12)
          : [],
        createdAt: now,
        updatedAt: now,
      };
      setStudies((prev) => [created, ...prev]);
      return created;
    },
    [],
  );

  const updateStudy = useCallback((id: string, patch: Partial<StudyItem>) => {
    setStudies((prev) =>
      prev.map((study) =>
        study.id === id ? { ...study, ...patch, id: study.id, updatedAt: Date.now() } : study,
      ),
    );
  }, []);

  const deleteStudy = useCallback((id: string) => {
    setStudies((prev) => prev.filter((study) => study.id !== id));
  }, []);

  const [studyCoursesData, setStudyCoursesData] = useState<StudyCoursesData>(() =>
    loadStudyCoursesDataSync(),
  );
  const [isStudyCoursesLoading, setIsStudyCoursesLoading] = useState(true);
  const studyCoursesHydrated = useRef(false);
  const studyCoursesSavedSnapshot = useRef<string | null>(null);
  const studyCoursesMigrationChecked = useRef(false);

  useEffect(() => {
    let alive = true;
    void loadStudyCoursesData().then((loaded) => {
      if (!alive) return;
      studyCoursesSavedSnapshot.current = JSON.stringify(loaded);
      setStudyCoursesData(loaded);
      studyCoursesHydrated.current = true;
      studyCoursesMigrationChecked.current =
        loaded.tracks.length > 0 ||
        loaded.courses.length > 0 ||
        loaded.checkpoints.length > 0 ||
        loaded.sessions.length > 0;
      setIsStudyCoursesLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (studyCoursesMigrationChecked.current) return;
    if (isStudiesLoading || isStudyCoursesLoading) return;
    studyCoursesMigrationChecked.current = true;
    if (
      studyCoursesData.tracks.length > 0 ||
      studyCoursesData.courses.length > 0 ||
      studyCoursesData.checkpoints.length > 0 ||
      studyCoursesData.sessions.length > 0
    ) {
      return;
    }
    const migrated = migrateLegacyStudiesToCourses(studies);
    if (migrated.courses.length > 0) setStudyCoursesData(migrated);
  }, [
    isStudiesLoading,
    isStudyCoursesLoading,
    studies,
    studyCoursesData,
  ]);

  useEffect(() => {
    if (!studyCoursesHydrated.current) return;
    const serialized = JSON.stringify(studyCoursesData);
    if (studyCoursesSavedSnapshot.current === serialized) return;
    studyCoursesSavedSnapshot.current = serialized;
    void saveStudyCoursesData(studyCoursesData);
  }, [studyCoursesData]);

  const addTrack = useCallback(
    (input: Partial<StudyTrack> & { title: string }): StudyTrack => {
      const status: StudyTrackStatus =
        input.status && STUDY_TRACK_STATUSES.includes(input.status)
          ? input.status
          : 'active';
      const description = normalizeLabel(input.description, 600);
      const targetDate = isStudyDateKey(input.targetDate) ? input.targetDate : undefined;
      const created: StudyTrack = {
        id: createId(),
        title: normalizeLabel(input.title, 120) || 'Nueva ruta',
        ...(description ? { description } : {}),
        status,
        ...(targetDate ? { targetDate } : {}),
      };
      setStudyCoursesData((prev) => ({ ...prev, tracks: [...prev.tracks, created] }));
      return created;
    },
    [],
  );

  const updateTrack = useCallback((id: string, patch: Partial<StudyTrack>) => {
    setStudyCoursesData((prev) => ({
      ...prev,
      tracks: prev.tracks.map((track) => {
        if (track.id !== id) return track;
        const next: StudyTrack = { ...track, ...patch, id: track.id };
        if (patch.title !== undefined) {
          next.title = normalizeLabel(patch.title, 120) || track.title;
        }
        if (patch.description !== undefined) {
          const description = normalizeLabel(patch.description, 600);
          if (description) next.description = description;
          else delete next.description;
        }
        if (patch.status !== undefined) {
          next.status = STUDY_TRACK_STATUSES.includes(patch.status)
            ? patch.status
            : track.status;
        }
        if ('targetDate' in patch) {
          if (isStudyDateKey(patch.targetDate)) next.targetDate = patch.targetDate;
          else delete next.targetDate;
        }
        return next;
      }),
    }));
  }, []);

  const deleteTrack = useCallback((id: string) => {
    const now = Date.now();
    setStudyCoursesData((prev) => ({
      ...prev,
      tracks: prev.tracks.filter((track) => track.id !== id),
      courses: prev.courses.map((course) => {
        if (course.trackId !== id) return course;
        const next = { ...course, updatedAt: now };
        delete next.trackId;
        return next;
      }),
    }));
  }, []);

  const addCourse = useCallback(
    (input: Partial<StudyCourse> & { title: string }): StudyCourse => {
      const provider: StudyCourseProvider =
        input.provider && STUDY_COURSE_PROVIDERS.includes(input.provider)
          ? input.provider
          : 'otro';
      const modality: StudyCourseModality =
        input.modality && STUDY_COURSE_MODALITIES.includes(input.modality)
          ? input.modality
          : 'recorded';
      const status: StudyCourseStatus =
        input.status && STUDY_COURSE_STATUSES.includes(input.status)
          ? input.status
          : 'pending';
      const trackId = normalizeLabel(input.trackId, 120);
      const scheduleHint = normalizeLabel(input.scheduleHint, 180);
      const parsedProgress = Number(input.manualProgress);
      const manualProgress =
        input.manualProgress !== undefined &&
        input.manualProgress !== null &&
        Number.isFinite(parsedProgress)
          ? Math.max(0, Math.min(100, Math.round(parsedProgress)))
          : undefined;
      const created: StudyCourse = {
        id: createId(),
        ...(trackId ? { trackId } : {}),
        title: normalizeLabel(input.title, 160) || 'Nuevo curso',
        provider,
        modality,
        status,
        ...(scheduleHint ? { scheduleHint } : {}),
        ...(manualProgress !== undefined ? { manualProgress } : {}),
        updatedAt: Date.now(),
      };
      setStudyCoursesData((prev) => ({ ...prev, courses: [created, ...prev.courses] }));
      return created;
    },
    [],
  );

  const updateCourse = useCallback((id: string, patch: Partial<StudyCourse>) => {
    const now = Date.now();
    setStudyCoursesData((prev) => ({
      ...prev,
      courses: prev.courses.map((course) => {
        if (course.id !== id) return course;
        const next: StudyCourse = {
          ...course,
          ...patch,
          id: course.id,
          updatedAt: now,
        };
        if (patch.title !== undefined) {
          next.title = normalizeLabel(patch.title, 160) || course.title;
        }
        if (patch.provider !== undefined) {
          next.provider = STUDY_COURSE_PROVIDERS.includes(patch.provider)
            ? patch.provider
            : course.provider;
        }
        if (patch.modality !== undefined) {
          next.modality = STUDY_COURSE_MODALITIES.includes(patch.modality)
            ? patch.modality
            : course.modality;
        }
        if (patch.status !== undefined) {
          next.status = STUDY_COURSE_STATUSES.includes(patch.status)
            ? patch.status
            : course.status;
        }
        if (patch.scheduleHint !== undefined) {
          const scheduleHint = normalizeLabel(patch.scheduleHint, 180);
          if (scheduleHint) next.scheduleHint = scheduleHint;
          else delete next.scheduleHint;
        }
        if ('manualProgress' in patch) {
          const parsed = Number(patch.manualProgress);
          if (
            patch.manualProgress !== undefined &&
            patch.manualProgress !== null &&
            Number.isFinite(parsed)
          ) {
            next.manualProgress = Math.max(0, Math.min(100, Math.round(parsed)));
          } else {
            delete next.manualProgress;
          }
        }
        if ('trackId' in patch) {
          const trackId = normalizeLabel(patch.trackId, 120);
          if (trackId) next.trackId = trackId;
          else delete next.trackId;
        }
        return next;
      }),
    }));
  }, []);

  const deleteCourse = useCallback((id: string) => {
    setStudyCoursesData((prev) => ({
      ...prev,
      courses: prev.courses.filter((course) => course.id !== id),
      checkpoints: prev.checkpoints.filter((checkpoint) => checkpoint.courseId !== id),
      sessions: prev.sessions.filter((session) => session.courseId !== id),
    }));
  }, []);

  const addCheckpoint = useCallback(
    (courseId: string, input: Partial<StudyCheckpoint> & { title: string }): StudyCheckpoint => {
      const existing = studyCoursesData.checkpoints.filter(
        (checkpoint) => checkpoint.courseId === courseId,
      );
      const maxOrder = existing.reduce((max, checkpoint) => Math.max(max, checkpoint.order), 0);
      const rawOrder = Number(input.order);
      const order =
        Number.isFinite(rawOrder) && rawOrder >= 0 ? Math.round(rawOrder) : maxOrder + 1;
      const completed = input.completed === true;
      const linkedTaskId = normalizeLabel(input.linkedTaskId, 120);
      const created: StudyCheckpoint = {
        id: createId(),
        courseId,
        title: normalizeLabel(input.title, 180) || 'Checkpoint',
        order,
        completed,
        ...(completed
          ? {
              completedAt:
                typeof input.completedAt === 'number' && Number.isFinite(input.completedAt)
                  ? input.completedAt
                  : Date.now(),
            }
          : {}),
        ...(linkedTaskId ? { linkedTaskId } : {}),
      };
      const now = Date.now();
      setStudyCoursesData((prev) => ({
        ...prev,
        checkpoints: [...prev.checkpoints, created],
        courses: prev.courses.map((course) =>
          course.id === courseId ? { ...course, updatedAt: now } : course,
        ),
      }));
      return created;
    },
    [studyCoursesData.checkpoints],
  );

  const addCheckpoints = useCallback(
    (courseId: string, titles: string[]): StudyCheckpoint[] => {
      const cleanTitles = titles
        .map((title) => normalizeLabel(title, 180))
        .filter(Boolean)
        .slice(0, 80);
      if (cleanTitles.length === 0) return [];
      const existing = studyCoursesData.checkpoints.filter(
        (checkpoint) => checkpoint.courseId === courseId,
      );
      let nextOrder = existing.reduce((max, checkpoint) => Math.max(max, checkpoint.order), 0) + 1;
      const now = Date.now();
      const created: StudyCheckpoint[] = cleanTitles.map((title) => {
        const checkpoint: StudyCheckpoint = {
          id: createId(),
          courseId,
          title,
          order: nextOrder,
          completed: false,
        };
        nextOrder += 1;
        return checkpoint;
      });
      setStudyCoursesData((prev) => ({
        ...prev,
        checkpoints: [...prev.checkpoints, ...created],
        courses: prev.courses.map((course) =>
          course.id === courseId ? { ...course, updatedAt: now } : course,
        ),
      }));
      return created;
    },
    [studyCoursesData.checkpoints],
  );

  const updateCheckpoint = useCallback((id: string, patch: Partial<StudyCheckpoint>) => {
    const now = Date.now();
    setStudyCoursesData((prev) => {
      const target = prev.checkpoints.find((checkpoint) => checkpoint.id === id);
      if (!target) return prev;
      const next: StudyCheckpoint = {
        ...target,
        ...patch,
        id: target.id,
        courseId: target.courseId,
      };
      if (patch.title !== undefined) {
        next.title = normalizeLabel(patch.title, 180) || target.title;
      }
      if (patch.order !== undefined) {
        const parsed = Number(patch.order);
        if (Number.isFinite(parsed) && parsed >= 0) next.order = Math.round(parsed);
      }
      const completed = patch.completed !== undefined ? patch.completed : target.completed;
      next.completed = completed;
      if (completed) {
        const completedAt =
          patch.completedAt !== undefined
            ? patch.completedAt
            : target.completedAt ?? now;
        if (typeof completedAt === 'number' && Number.isFinite(completedAt)) {
          next.completedAt = completedAt;
        } else {
          next.completedAt = now;
        }
      } else {
        delete next.completedAt;
      }
      if ('linkedTaskId' in patch) {
        const linkedTaskId = normalizeLabel(patch.linkedTaskId, 120);
        if (linkedTaskId) next.linkedTaskId = linkedTaskId;
        else delete next.linkedTaskId;
      }
      return {
        ...prev,
        checkpoints: prev.checkpoints.map((checkpoint) =>
          checkpoint.id === id ? next : checkpoint,
        ),
        courses: prev.courses.map((course) =>
          course.id === target.courseId ? { ...course, updatedAt: now } : course,
        ),
      };
    });
  }, []);

  const deleteCheckpoint = useCallback((id: string) => {
    const now = Date.now();
    setStudyCoursesData((prev) => {
      const target = prev.checkpoints.find((checkpoint) => checkpoint.id === id);
      return {
        ...prev,
        checkpoints: prev.checkpoints.filter((checkpoint) => checkpoint.id !== id),
        sessions: prev.sessions.map((session) => {
          if (session.checkpointId !== id) return session;
          const next = { ...session };
          delete next.checkpointId;
          return next;
        }),
        courses: target
          ? prev.courses.map((course) =>
              course.id === target.courseId ? { ...course, updatedAt: now } : course,
            )
          : prev.courses,
      };
    });
  }, []);

  const addSession = useCallback(
    (input: Partial<StudySession> & { courseId: string; minutes: number }): StudySession => {
      const rawMinutes = Number(input.minutes);
      const minutes =
        Number.isFinite(rawMinutes) && rawMinutes > 0
          ? Math.min(1440, Math.round(rawMinutes))
          : 30;
      const checkpointId = normalizeLabel(input.checkpointId, 120);
      const nextStep = normalizeLabel(input.nextStep, 500);
      const linkedNoteId = normalizeLabel(input.linkedNoteId, 120);
      const created: StudySession = {
        id: createId(),
        courseId: input.courseId,
        ...(checkpointId ? { checkpointId } : {}),
        date: isStudyDateKey(input.date) ? input.date : currentDateKey(),
        minutes,
        summary: typeof input.summary === 'string' ? input.summary.trim().slice(0, 2000) : '',
        ...(nextStep ? { nextStep } : {}),
        ...(linkedNoteId ? { linkedNoteId } : {}),
      };
      const now = Date.now();
      setStudyCoursesData((prev) => ({
        ...prev,
        sessions: [created, ...prev.sessions],
        courses: prev.courses.map((course) =>
          course.id === input.courseId ? { ...course, updatedAt: now } : course,
        ),
      }));
      return created;
    },
    [],
  );

  const deleteSession = useCallback((id: string) => {
    setStudyCoursesData((prev) => ({
      ...prev,
      sessions: prev.sessions.filter((session) => session.id !== id),
    }));
  }, []);

  const studiesValue = useMemo<StudiesContextValue>(
    () => ({
      studies,
      isLoading: isStudiesLoading || isStudyCoursesLoading,
      addStudy,
      updateStudy,
      deleteStudy,
      tracks: studyCoursesData.tracks,
      courses: studyCoursesData.courses,
      checkpoints: studyCoursesData.checkpoints,
      sessions: studyCoursesData.sessions,
      addTrack,
      updateTrack,
      deleteTrack,
      addCourse,
      updateCourse,
      deleteCourse,
      addCheckpoint,
      addCheckpoints,
      updateCheckpoint,
      deleteCheckpoint,
      addSession,
      deleteSession,
    }),
    [
      studies,
      isStudiesLoading,
      isStudyCoursesLoading,
      addStudy,
      updateStudy,
      deleteStudy,
      studyCoursesData,
      addTrack,
      updateTrack,
      deleteTrack,
      addCourse,
      updateCourse,
      deleteCourse,
      addCheckpoint,
      addCheckpoints,
      updateCheckpoint,
      deleteCheckpoint,
      addSession,
      deleteSession,
    ],
  );

  const [projects, setProjects] = useState<PersonalProject[]>(() => {
    const saved = readJson<PersonalProject[]>(EXTRA_KEYS.PROJECTS, []);
    return Array.isArray(saved) ? saved : [];
  });
  const [isProjectsLoading, setIsProjectsLoading] = useState(true);
  const projectsHydrated = useRef(false);
  const projectsSavedSnapshot = useRef<string | null>(null);

  useEffect(() => {
    let alive = true;
    void loadProjects().then((loaded) => {
      if (!alive) return;
      projectsSavedSnapshot.current = JSON.stringify(loaded);
      setProjects(loaded);
      projectsHydrated.current = true;
      setIsProjectsLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!projectsHydrated.current) return;
    const serialized = JSON.stringify(projects);
    if (projectsSavedSnapshot.current === serialized) return;
    projectsSavedSnapshot.current = serialized;
    void saveProjects(projects);
  }, [projects]);

  const addProject = useCallback(
    (input: Partial<PersonalProject> & { name: string }): PersonalProject => {
      const now = Date.now();
      const created: PersonalProject = {
        id: createId(),
        name: normalizeLabel(input.name, 160) || 'Nuevo proyecto',
        description:
          typeof input.description === 'string' ? input.description.trim().slice(0, 2000) : '',
        stack: Array.isArray(input.stack)
          ? input.stack.map((entry) => normalizeLabel(entry, 40)).filter(Boolean).slice(0, 20)
          : [],
        status: input.status ?? 'activo',
        priority: input.priority ?? 'media',
        localPath: normalizeLabel(input.localPath, 1024),
        repoUrl: normalizeLabel(input.repoUrl, 2048),
        liveUrl: normalizeLabel(input.liveUrl, 2048),
        nextAction: normalizeLabel(input.nextAction, 300),
        checklist: Array.isArray(input.checklist)
          ? input.checklist
            .map((entry) => ({
              id: entry.id || createId(),
              title: normalizeLabel(entry.title, 200),
              done: entry.done === true,
            }))
            .filter((entry) => Boolean(entry.title))
            .slice(0, 60)
          : [],
        notes: typeof input.notes === 'string' ? input.notes.slice(0, 20000) : '',
        createdAt: now,
        updatedAt: now,
      };
      setProjects((prev) => [created, ...prev]);
      return created;
    },
    [],
  );

  const updateProject = useCallback((id: string, patch: Partial<PersonalProject>) => {
    setProjects((prev) =>
      prev.map((project) =>
        project.id === id ? { ...project, ...patch, id: project.id, updatedAt: Date.now() } : project,
      ),
    );
  }, []);

  const deleteProject = useCallback((id: string) => {
    setProjects((prev) => prev.filter((project) => project.id !== id));
  }, []);

  const addProjectChecklistItem = useCallback((projectId: string, title: string) => {
    const clean = normalizeLabel(title, 200);
    if (!clean) return;
    setProjects((prev) =>
      prev.map((project) =>
        project.id === projectId
          ? {
            ...project,
            checklist: [...project.checklist, { id: createId(), title: clean, done: false }].slice(
              0,
              60,
            ),
            updatedAt: Date.now(),
          }
          : project,
      ),
    );
  }, []);

  const toggleProjectChecklistItem = useCallback((projectId: string, itemId: string) => {
    setProjects((prev) =>
      prev.map((project) =>
        project.id === projectId
          ? {
            ...project,
            checklist: project.checklist.map((item) =>
              item.id === itemId ? { ...item, done: !item.done } : item,
            ),
            updatedAt: Date.now(),
          }
          : project,
      ),
    );
  }, []);

  const deleteProjectChecklistItem = useCallback((projectId: string, itemId: string) => {
    setProjects((prev) =>
      prev.map((project) =>
        project.id === projectId
          ? {
            ...project,
            checklist: project.checklist.filter((item) => item.id !== itemId),
            updatedAt: Date.now(),
          }
          : project,
      ),
    );
  }, []);

  const projectsValue = useMemo<ProjectsContextValue>(
    () => ({
      projects,
      isLoading: isProjectsLoading,
      addProject,
      updateProject,
      deleteProject,
      addProjectChecklistItem,
      toggleProjectChecklistItem,
      deleteProjectChecklistItem,
    }),
    [
      projects,
      isProjectsLoading,
      addProject,
      updateProject,
      deleteProject,
      addProjectChecklistItem,
      toggleProjectChecklistItem,
      deleteProjectChecklistItem,
    ],
  );

  const [healthData, setHealthData] = useState<HealthData>(() => {
    const saved = readJson<HealthData>(EXTRA_KEYS.HEALTH, { meals: [], logs: [], records: [] });
    return {
      meals: Array.isArray(saved.meals) ? saved.meals : [],
      logs: Array.isArray(saved.logs) ? saved.logs : [],
      records: Array.isArray(saved.records) ? saved.records : [],
    };
  });
  const [isHealthLoading, setIsHealthLoading] = useState(true);
  const healthHydrated = useRef(false);
  const healthSavedSnapshot = useRef<string | null>(null);

  useEffect(() => {
    let alive = true;
    void loadHealth().then((loaded) => {
      if (!alive) return;
      healthSavedSnapshot.current = JSON.stringify(loaded);
      setHealthData(loaded);
      healthHydrated.current = true;
      setIsHealthLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!healthHydrated.current) return;
    const serialized = JSON.stringify(healthData);
    if (healthSavedSnapshot.current === serialized) return;
    healthSavedSnapshot.current = serialized;
    void saveHealth(healthData);
  }, [healthData]);

  const addMeal = useCallback(
    (input: Partial<HealthMeal> & { title: string; mealType: HealthMealType }): HealthMeal => {
      const created: HealthMeal = {
        id: createId(),
        title: normalizeLabel(input.title, 160) || 'Comida',
        mealType: input.mealType,
        isFavoriteRecipe: input.isFavoriteRecipe === true,
        isHealthy: input.isHealthy !== false,
        ingredients: Array.isArray(input.ingredients)
          ? input.ingredients.map((entry) => normalizeLabel(entry, 80)).filter(Boolean).slice(0, 40)
          : [],
        prepMinutes: Math.max(0, Math.min(1440, Math.round(Number(input.prepMinutes) || 0))),
        date: normalizeLabel(input.date, 10) || currentDateKey(),
        notes: typeof input.notes === 'string' ? input.notes.slice(0, 2000) : '',
        createdAt: Date.now(),
      };
      setHealthData((prev) => ({ ...prev, meals: [created, ...prev.meals] }));
      return created;
    },
    [],
  );

  const updateMeal = useCallback((id: string, patch: Partial<HealthMeal>) => {
    setHealthData((prev) => ({
      ...prev,
      meals: prev.meals.map((meal) => (meal.id === id ? { ...meal, ...patch, id: meal.id } : meal)),
    }));
  }, []);

  const deleteMeal = useCallback((id: string) => {
    setHealthData((prev) => ({ ...prev, meals: prev.meals.filter((meal) => meal.id !== id) }));
  }, []);

  const upsertLog = useCallback(
    (input: Partial<HealthLog> & { date: string }): HealthLog => {
      const existing = healthData.logs.find((log) => log.date === input.date);
      if (existing) {
        const updated: HealthLog = { ...existing, ...input, id: existing.id, date: input.date };
        setHealthData((prev) => ({
          ...prev,
          logs: prev.logs.map((log) => (log.id === existing.id ? updated : log)),
        }));
        return updated;
      }

      const created: HealthLog = {
        id: createId(),
        date: input.date,
        waterGlasses: Math.max(0, Math.min(30, Math.round(Number(input.waterGlasses) || 0))),
        sleepHours: Math.max(0, Math.min(24, Number(input.sleepHours) || 0)),
        energyLevel: Math.max(1, Math.min(5, Math.round(Number(input.energyLevel) || 3))),
        weightKg:
          typeof input.weightKg === 'number' && Number.isFinite(input.weightKg) && input.weightKg > 0
            ? input.weightKg
            : null,
        notes: typeof input.notes === 'string' ? input.notes.slice(0, 2000) : '',
        createdAt: Date.now(),
      };
      setHealthData((prev) => ({ ...prev, logs: [created, ...prev.logs] }));
      return created;
    },
    [healthData.logs],
  );

  const incrementWater = useCallback((date: string, delta: number) => {
    setHealthData((prev) => {
      const existing = prev.logs.find((log) => log.date === date);
      if (existing) {
        return {
          ...prev,
          logs: prev.logs.map((log) =>
            log.id === existing.id
              ? { ...log, waterGlasses: Math.max(0, Math.min(30, log.waterGlasses + delta)) }
              : log,
          ),
        };
      }
      const created: HealthLog = {
        id: createId(),
        date,
        waterGlasses: Math.max(0, Math.min(30, delta)),
        sleepHours: 0,
        energyLevel: 3,
        weightKg: null,
        notes: '',
        createdAt: Date.now(),
      };
      return { ...prev, logs: [created, ...prev.logs] };
    });
  }, []);

  const addRecord = useCallback(
    (input: Partial<HealthRecord> & { title: string; kind: HealthRecordKind }): HealthRecord => {
      const created: HealthRecord = {
        id: createId(),
        kind: input.kind,
        title: normalizeLabel(input.title, 160) || 'Registro de salud',
        specialtyOrSchedule: normalizeLabel(input.specialtyOrSchedule, 160),
        date: normalizeLabel(input.date, 10) || currentDateKey(),
        status: input.status ?? (input.kind === 'medicacion' ? 'activo' : 'pendiente'),
        notes: typeof input.notes === 'string' ? input.notes.slice(0, 2000) : '',
        createdAt: Date.now(),
      };
      setHealthData((prev) => ({ ...prev, records: [created, ...prev.records] }));
      return created;
    },
    [],
  );

  const updateRecord = useCallback((id: string, patch: Partial<HealthRecord>) => {
    setHealthData((prev) => ({
      ...prev,
      records: prev.records.map((record) =>
        record.id === id ? { ...record, ...patch, id: record.id } : record,
      ),
    }));
  }, []);

  const deleteRecord = useCallback((id: string) => {
    setHealthData((prev) => ({
      ...prev,
      records: prev.records.filter((record) => record.id !== id),
    }));
  }, []);

  const setRecordStatus = useCallback((id: string, status: HealthRecordStatus) => {
    setHealthData((prev) => ({
      ...prev,
      records: prev.records.map((record) =>
        record.id === id ? { ...record, status } : record,
      ),
    }));
  }, []);

  const healthValue = useMemo<HealthContextValue>(
    () => ({
      meals: healthData.meals,
      logs: healthData.logs,
      records: healthData.records,
      isLoading: isHealthLoading,
      addMeal,
      updateMeal,
      deleteMeal,
      upsertLog,
      incrementWater,
      addRecord,
      updateRecord,
      deleteRecord,
      setRecordStatus,
    }),
    [
      healthData,
      isHealthLoading,
      addMeal,
      updateMeal,
      deleteMeal,
      upsertLog,
      incrementWater,
      addRecord,
      updateRecord,
      deleteRecord,
      setRecordStatus,
    ],
  );

  return (
    <TasksContext.Provider value={tasksValue}>
      <HabitsContext.Provider value={habitsValue}>
        <GroceryContext.Provider value={groceryValue}>
          <StudiesContext.Provider value={studiesValue}>
            <ProjectsContext.Provider value={projectsValue}>
              <HealthContext.Provider value={healthValue}>{children}</HealthContext.Provider>
            </ProjectsContext.Provider>
          </StudiesContext.Provider>
        </GroceryContext.Provider>
      </HabitsContext.Provider>
    </TasksContext.Provider>
  );
}

export function useTasks(): TasksContextValue {
  const ctx = useContext(TasksContext);
  if (!ctx) throw new Error('useTasks debe usarse dentro de LifestyleModulesProvider / AppProvider');
  return ctx;
}

export function useHabits(): HabitsContextValue {
  const ctx = useContext(HabitsContext);
  if (!ctx) throw new Error('useHabits debe usarse dentro de LifestyleModulesProvider / AppProvider');
  return ctx;
}

export function useGrocery(): GroceryContextValue {
  const ctx = useContext(GroceryContext);
  if (!ctx) throw new Error('useGrocery debe usarse dentro de LifestyleModulesProvider / AppProvider');
  return ctx;
}

export function useStudies(): StudiesContextValue {
  const ctx = useContext(StudiesContext);
  if (!ctx) throw new Error('useStudies debe usarse dentro de LifestyleModulesProvider / AppProvider');
  return ctx;
}

export function useProjects(): ProjectsContextValue {
  const ctx = useContext(ProjectsContext);
  if (!ctx) throw new Error('useProjects debe usarse dentro de LifestyleModulesProvider / AppProvider');
  return ctx;
}

export function useHealth(): HealthContextValue {
  const ctx = useContext(HealthContext);
  if (!ctx) throw new Error('useHealth debe usarse dentro de LifestyleModulesProvider / AppProvider');
  return ctx;
}

export interface NewRoutineInput {
  name: string;
  focus: WorkoutFocus;
  estimatedMinutes: number;
  equipment: string[];
  exercises: Array<Omit<WorkoutRoutineTemplateExercise, 'id'>>;
}

export interface NewSessionInput {
  routineId?: string | null;
  title: string;
  date?: string;
  durationMinutes: number;
  effort: EffortLevel;
  notes?: string;
  exercises: WorkoutSession['exercises'];
}

export interface WorkoutContextValue {
  routines: WorkoutRoutine[];
  sessions: WorkoutSession[];
  isLoading: boolean;
  addRoutine: (input: NewRoutineInput) => WorkoutRoutine | null;
  updateRoutine: (id: string, patch: Partial<NewRoutineInput>) => boolean;
  deleteRoutine: (id: string) => void;
  toggleArchiveRoutine: (id: string) => void;
  addSession: (input: NewSessionInput) => WorkoutSession | null;
  updateSession: (id: string, patch: Partial<NewSessionInput>) => boolean;
  deleteSession: (id: string) => void;
  startSessionFromRoutine: (routineId: string) => WorkoutSession | null;
}

const DataContext = createContext<DataValue | null>(null);
const PrefsContext = createContext<PrefsValue | null>(null);
const FinanceContext = createContext<FinanceValue | null>(null);
const UIContext = createContext<UIValue | null>(null);
const ToastContext = createContext<ToastValue | null>(null);
const WorkoutContext = createContext<WorkoutContextValue | null>(null);

export const useData = (): DataValue => {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used within AppProvider');
  return ctx;
};

export const usePrefs = (): PrefsValue => {
  const ctx = useContext(PrefsContext);
  if (!ctx) throw new Error('usePrefs must be used within AppProvider');
  return ctx;
};

export const useFinance = (): FinanceValue => {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error('useFinance must be used within AppProvider');
  return ctx;
};

export const useUI = (): UIValue => {
  const ctx = useContext(UIContext);
  if (!ctx) throw new Error('useUI must be used within AppProvider');
  return ctx;
};

export const useToast = (): ToastValue => {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within AppProvider');
  return ctx;
};

export const useWorkout = (): WorkoutContextValue => {
  const ctx = useContext(WorkoutContext);
  if (!ctx) throw new Error('useWorkout must be used within AppProvider');
  return ctx;
};

export function usePurchasePayment(item: Pick<Item, 'id' | 'bought'>): string | null {
  const { transactions, accounts } = useFinance();

  return useMemo(() => {
    if (!item.bought) return null;

    const linked = transactions.find(
      (t) => t.linkedItemId === item.id && t.type === 'gasto',
    );
    if (!linked) return 'Sin cuenta vinculada';

    const account = accounts.find((acc) => acc.id === linked.accountId);
    return account ? `Pagado con ${account.name}` : 'Pagado con cuenta eliminada';
  }, [item.bought, item.id, transactions, accounts]);
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState);

  const [toast, setToast] = useState<ToastState | null>(null);
  const [theme, setThemeState] = useState<Theme>('system');
  const [isCategoryManagerOpen, setCategoryManagerOpen] = useState(false);
  const [isSettingsOpen, setSettingsOpen] = useState(false);
  const [quickAction, setQuickAction] = useState<QuickAction | null>(null);
  const [lastBackupAt, setLastBackupAt] = useState<number | null>(null);

  const [routines, setRoutines] = useState<WorkoutRoutine[]>([]);
  const [sessions, setSessions] = useState<WorkoutSession[]>([]);
  const [isWorkoutLoading, setIsWorkoutLoading] = useState(true);

  const setTheme = useCallback<UIValue['setTheme']>((nextTheme) => {
    setThemeState(nextTheme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(THEME_STORAGE_KEY);
      if (stored === 'light' || stored === 'dark' || stored === 'system') {
        setThemeState(stored);
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    setLastBackupAt(readLastBackupAt());
  }, []);

  const markBackupDone = useCallback(() => {
    setLastBackupAt(writeLastBackupAt());
  }, []);

  const toastTimer = useRef<number | null>(null);
  const announceTimer = useRef<number | null>(null);
  const imageCleanupTimers = useRef<Map<string, number>>(new Map());
  const hydrated = useRef(false);
  const workoutHydrated = useRef(false);
  const autoBackupStarted = useRef(false);
  const autoBackupHydrated = useRef(false);
  const prefsTimer = useRef<number | null>(null);
  const prefsPending = useRef<Prefs | null>(null);
  const stateRef = useRef(state);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    const timers = imageCleanupTimers.current;
    return () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
      timers.clear();
    };
  }, []);

  const announce = useCallback((message: string) => {
    if (announceTimer.current) window.clearTimeout(announceTimer.current);
    const el = document.getElementById('sr-status');
    if (el) el.textContent = '';
    announceTimer.current = window.setTimeout(() => {
      if (el) el.textContent = message;
    }, 40);
  }, []);

  const hideToast = useCallback(() => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = null;
    setToast(null);
  }, []);

  const showToast = useCallback<ToastValue['showToast']>(
    (message, opts) => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
      setToast({
        id: Date.now(),
        message,
        actionLabel: opts?.actionLabel,
        onAction: opts?.onAction,
      });
      toastTimer.current = window.setTimeout(hideToast, opts?.onAction ? 7000 : 3400);
    },
    [hideToast],
  );

  const buildBackupPayload = useCallback(async (): Promise<BackupExportData> => {
    const snapshot = stateRef.current;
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
    const personalProjects = readJson<PersonalProject[]>(EXTRA_KEYS.PROJECTS, []);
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
      workout: {
        routines,
        sessions,
      },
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
      health: {
        meals: Array.isArray(healthData.meals) ? healthData.meals : [],
        logs: Array.isArray(healthData.logs) ? healthData.logs : [],
        records: Array.isArray(healthData.records) ? healthData.records : [],
      },
      version: 9,
    };
  }, [routines, sessions]);

  const silentAutoBackup = useCallback(async () => {
    try {
      const [latest] = await listAutoBackups();
      if (latest && Date.now() - latest.timestamp < MIN_BACKUP_INTERVAL_MS) return;
      const payload = await buildBackupPayload();
      await runAutoBackup(JSON.stringify(payload));
    } catch (error) {
      console.warn('Respaldo automático omitido.', error);
    }
  }, [buildBackupPayload]);

  useEffect(() => {
    let mounted = true;

    async function initDB() {
      const [
        items,
        categories,
        accounts,
        rawTransactions,
        savingsGoals,
        recurringExpenses,
        debts,
        prefs,
        loadedRoutines,
        loadedSessions,
      ] = await Promise.all([
        loadItems(),
        loadCategories(),
        loadAccounts(),
        loadTransactions(),
        loadSavingsGoals(),
        loadRecurringExpenses(),
        loadDebts(),
        loadPrefs(),
        loadWorkoutRoutines(),
        loadWorkoutSessions(),
      ]);

      if (!mounted) return;

      const transactions = pruneTransactions(rawTransactions, accounts);

      if (mergeItemCategories(items, categories)) {
        saveCategories(categories).catch(console.error);
      }

      let loadedItems = items;
      if (isTauri()) {
        const migrated = await Promise.all(
          items.map(async (item) => {
            if (!item.imageData?.startsWith('data:image/')) return item;
            const stored = await persistImageToDisk(item.imageData, item.id);
            return stored === item.imageData ? item : { ...item, imageData: stored };
          }),
        );
        const changed = migrated.some((item, index) => item !== items[index]);
        if (changed) {
          loadedItems = migrated;
          saveItems(migrated).catch(console.error);
        }
      }

      setRoutines(loadedRoutines);
      setSessions(loadedSessions);
      setIsWorkoutLoading(false);

      dispatch({
        type: 'init',
        payload: {
          items: loadedItems,
          categories,
          prefs,
          accounts,
          transactions,
          savingsGoals,
          recurringExpenses,
          debts,
          calendarEvents: loadCalendarEvents(),
          calendarOverlays: loadCalendarOverlays(),
          view: 'home',
        },
      });
    }

    initDB();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!state.ready) return;
    if (!hydrated.current) {
      hydrated.current = true;
      return;
    }

    void (async () => {
      const res = await saveAllState({
        items: state.items,
        categories: state.categories,
        accounts: state.accounts,
        savingsGoals: state.savingsGoals,
        recurringExpenses: state.recurringExpenses,
        debts: state.debts,
        transactions: state.transactions,
      });

      if (!res.success) {
        console.error('Error guardando en SQLite:', res.error);
        showToast('Error al guardar cambios en la base de datos local.');
      }
    })();
  }, [
    state.items,
    state.categories,
    state.accounts,
    state.transactions,
    state.savingsGoals,
    state.recurringExpenses,
    state.debts,
    state.ready,
    showToast,
  ]);

  useEffect(() => {
    if (isWorkoutLoading) return;
    if (!workoutHydrated.current) {
      workoutHydrated.current = true;
      return;
    }
    void Promise.all([
      saveWorkoutRoutines(routines),
      saveWorkoutSessions(sessions),
    ]).catch(console.warn);
  }, [routines, sessions, isWorkoutLoading]);

  useEffect(() => {
    if (!state.ready || autoBackupStarted.current) return;
    if (!isTauri()) {
      autoBackupStarted.current = true;
      return;
    }
    const timer = window.setTimeout(() => {
      autoBackupStarted.current = true;
      void silentAutoBackup();
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [state.ready, silentAutoBackup]);

  useEffect(() => {
    if (!state.ready || !isTauri()) return;
    if (!autoBackupHydrated.current) {
      autoBackupHydrated.current = true;
      return;
    }
    const timer = window.setTimeout(() => {
      void silentAutoBackup();
    }, 15_000);
    return () => window.clearTimeout(timer);
  }, [
    state.items,
    state.categories,
    state.accounts,
    state.transactions,
    state.savingsGoals,
    state.recurringExpenses,
    state.debts,
    state.ready,
    silentAutoBackup,
  ]);

  useEffect(() => {
    if (!state.ready) return;
    prefsPending.current = state.prefs;
    if (prefsTimer.current !== null) window.clearTimeout(prefsTimer.current);
    prefsTimer.current = window.setTimeout(() => {
      prefsTimer.current = null;
      if (prefsPending.current) {
        void savePrefs(prefsPending.current);
        prefsPending.current = null;
      }
    }, 300);
    return () => {
      if (prefsTimer.current !== null) {
        window.clearTimeout(prefsTimer.current);
        prefsTimer.current = null;
      }
    };
  }, [state.prefs, state.ready]);

  useEffect(() => {
    const flush = () => {
      if (prefsPending.current) {
        void savePrefs(prefsPending.current);
        prefsPending.current = null;
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const isDark =
        theme === 'dark' ||
        (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
      root.classList.toggle('dark', isDark);
      root.style.colorScheme = isDark ? 'dark' : 'light';
    };
    apply();
    if (theme === 'system') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
  }, [theme]);

  useEffect(() => {
    if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) return;
    if (!('serviceWorker' in navigator)) return;
    const register = () => {
      navigator.serviceWorker
        .register('/sw.js')
        .catch((err) => console.warn('SW registration failed', err));
    };
    window.addEventListener('load', register);
    return () => window.removeEventListener('load', register);
  }, []);

  const addItem = useCallback<DataValue['addItem']>(
    (draft) => {
      const item: Item = { ...draft, id: createId(), createdAt: Date.now(), bought: false };
      dispatch({ type: 'add', item });

      if (draft.wishlist) {
        announce(`${item.name} agregado a la wishlist`);
        showToast('Artículo agregado a la wishlist', {
          actionLabel: 'Ver wishlist',
          onAction: () => dispatch({ type: 'set-view', view: 'wishlist' }),
        });
      } else {
        announce(`${item.name} agregado a la lista`);
        showToast('Artículo agregado a la lista');
      }
      return true;
    },
    [announce, showToast],
  );

  const updateItem = useCallback<DataValue['updateItem']>(
    (item) => {
      const previous = stateRef.current.items.find((i) => i.id === item.id);
      dispatch({ type: 'update', item });

      if (
        isTauri() &&
        previous?.imageData &&
        isLocalImageRef(previous.imageData) &&
        previous.imageData !== item.imageData
      ) {
        void deleteDiskImage(previous.imageData).catch(console.warn);
      }

      announce(`${item.name} actualizado`);
      showToast('Artículo actualizado correctamente');
    },
    [announce, showToast],
  );

  const removeItem = useCallback<DataValue['removeItem']>(
    (id) => {
      const index = stateRef.current.items.findIndex((i) => i.id === id);
      if (index === -1) return;
      const removed = stateRef.current.items[index];

      dispatch({ type: 'remove', id });

      if (isTauri() && removed.imageData && isLocalImageRef(removed.imageData)) {
        const imageRef = removed.imageData;
        const timerId = window.setTimeout(() => {
          imageCleanupTimers.current.delete(id);
          const stillExists = stateRef.current.items.some((i) => i.imageData === imageRef);
          if (!stillExists) {
            void deleteDiskImage(imageRef).catch(console.warn);
          }
        }, 7500);
        imageCleanupTimers.current.set(id, timerId);
      }

      showToast(`"${removed.name}" eliminado`, {
        actionLabel: 'Deshacer',
        onAction: () => {
          const pendingCleanup = imageCleanupTimers.current.get(id);
          if (pendingCleanup !== undefined) {
            window.clearTimeout(pendingCleanup);
            imageCleanupTimers.current.delete(id);
          }
          dispatch({
            type: 'restore',
            item: removed,
            index: Math.min(index, stateRef.current.items.length),
          });
          announce(`${removed.name} restaurado en la lista`);
        },
      });
    },
    [showToast, announce],
  );

  const toggleBought = useCallback<DataValue['toggleBought']>(
    (id, bought, accountId) => {
      const current = stateRef.current;
      const item = current.items.find((i) => i.id === id);
      if (!item) return;

      if (bought && accountId === undefined && current.accounts.length > 0) {
        dispatch({ type: 'set-buy-prompt', id });
        return;
      }

      const reverted = bought
        ? []
        : current.transactions.filter((t) => t.linkedItemId === id && t.type === 'gasto');

      dispatch({ type: 'toggle-bought', id, bought, accountId: accountId ?? null });
      announce(`${item.name} marcado como ${bought ? 'comprado' : 'pendiente'}`);

      if (bought && accountId) {
        showToast('Compra registrada en finanzas');
        return;
      }

      if (!bought && reverted.length > 0) {
        showToast(`"${item.name}" vuelve a pendiente`, {
          actionLabel: 'Deshacer',
          onAction: () => {
            dispatch({ type: 'restore-purchases', itemId: id, transactions: reverted });
            announce(`Compra de ${item.name} restaurada`);
          },
        });
      }
    },
    [announce, showToast],
  );

  const setWishlist = useCallback<DataValue['setWishlist']>(
    (id, wishlist) => {
      const current = stateRef.current;
      const item = current.items.find((i) => i.id === id);
      if (!item || item.wishlist === wishlist) return false;

      const prev = { wishlist: item.wishlist, bought: item.bought };
      const revertedPurchases =
        wishlist && item.bought
          ? current.transactions.filter((t) => t.linkedItemId === id && t.type === 'gasto')
          : [];

      dispatch({ type: 'set-wishlist', id, wishlist });

      const msg = wishlist
        ? `"${item.name}" guardado en la wishlist`
        : `"${item.name}" movido a la lista de compras`;
      announce(msg);
      showToast(msg, {
        actionLabel: 'Deshacer',
        onAction: () => {
          dispatch({ type: 'set-wishlist', id, wishlist: prev.wishlist });
          if (prev.bought) {
            if (revertedPurchases.length > 0) {
              dispatch({ type: 'restore-purchases', itemId: id, transactions: revertedPurchases });
            } else {
              dispatch({ type: 'toggle-bought', id, bought: true, accountId: null });
            }
          }
        },
      });
      return true;
    },
    [announce, showToast],
  );

  const setPrefs = useCallback<PrefsValue['setPrefs']>((patch) => {
    dispatch({
      type: 'set-prefs',
      patch:
        patch.usdRate === undefined
          ? patch
          : { ...patch, usdRate: normalizeUsdRate(patch.usdRate) },
    });
  }, []);

  const addCategory = useCallback<DataValue['addCategory']>(
    (name) => {
      const trimmed = normalizeLabel(name, CATEGORY_MAX_LENGTH);
      if (!trimmed) return false;
      if (stateRef.current.categories.some((c) => sameText(c, trimmed))) return false;

      dispatch({ type: 'add-category', name: trimmed });
      showToast(`Categoría "${trimmed}" creada`);
      return true;
    },
    [showToast],
  );

  const updateCategory = useCallback<DataValue['updateCategory']>(
    (oldName, newName) => {
      const trimmed = normalizeLabel(newName, CATEGORY_MAX_LENGTH);
      if (!trimmed || trimmed === oldName) return false;
      if (
        stateRef.current.categories.some(
          (c) => c.toLocaleLowerCase('es') === trimmed.toLocaleLowerCase('es'),
        )
      ) {
        return false;
      }

      dispatch({ type: 'update-category', oldName, newName: trimmed });
      showToast('Categoría actualizada');
      return true;
    },
    [showToast],
  );

  const deleteCategory = useCallback<DataValue['deleteCategory']>(
    (name) => {
      dispatch({ type: 'delete-category', name });
      showToast(`Categoría "${name}" eliminada. Sus artículos se movieron a "Otros".`);
    },
    [showToast],
  );

  const setView = useCallback<UIValue['setView']>((view) => {
    dispatch({ type: 'set-view', view });
  }, []);

  const requestQuickAction = useCallback<UIValue['requestQuickAction']>((action) => {
    dispatch({ type: 'set-view', view: 'home' });
    setQuickAction(action);
  }, []);

  const clearQuickAction = useCallback<UIValue['clearQuickAction']>(() => {
    setQuickAction(null);
  }, []);

  const setEditingItem = useCallback<UIValue['setEditingItem']>((item) => {
    dispatch({ type: 'set-editing', item });
  }, []);

  const setSelectedItem = useCallback<UIValue['setSelectedItem']>((item) => {
    dispatch({ type: 'set-selected', item });
  }, []);

  const setBuyPromptItemId = useCallback<UIValue['setBuyPromptItemId']>((id) => {
    dispatch({ type: 'set-buy-prompt', id });
  }, []);

  const reorderItems = useCallback<DataValue['reorderItems']>((activeId, overId) => {
    const items = stateRef.current.items;
    const oldIndex = items.findIndex((i) => i.id === activeId);
    const newIndex = items.findIndex((i) => i.id === overId);
    if (oldIndex !== -1 && newIndex !== -1) {
      const newItems = arrayMove(items, oldIndex, newIndex);
      dispatch({ type: 'reorder-items', items: newItems });
    }
  }, []);

  const addAccount = useCallback<FinanceValue['addAccount']>(
    (draft) => {
      const name = normalizeLabel(draft.name, 60);
      if (!name) return false;
      if (stateRef.current.accounts.some((a) => sameText(a.name, name))) return false;

      const account: Account = {
        id: createId(),
        name,
        type: draft.type,
        balance: Number.isFinite(draft.balance) ? roundMoney(draft.balance) : 0,
        currency: draft.currency ?? 'ARS',
        color: normalizeLabel(draft.color, 20) || 'accent',
        closingDay: draft.type === 'tarjeta' ? normalizeBillingDay(draft.closingDay) : null,
        dueDay: draft.type === 'tarjeta' ? normalizeBillingDay(draft.dueDay) : null,
        createdAt: Date.now(),
      };

      dispatch({ type: 'add-account', account });
      announce(`Cuenta ${name} creada`);
      showToast('Cuenta creada');
      return true;
    },
    [announce, showToast],
  );

  const updateAccount = useCallback<FinanceValue['updateAccount']>(
    (account) => {
      const accounts = stateRef.current.accounts;
      const current = accounts.find((a) => a.id === account.id);
      if (!current) return false;

      const name = normalizeLabel(account.name, 60);
      if (!name) return false;
      if (accounts.some((a) => a.id !== account.id && sameText(a.name, name))) return false;

      const balance = Number(account.balance);
      const hasMovements = stateRef.current.transactions.some(
        (t) => t.accountId === account.id || t.destinationAccountId === account.id,
      );
      const currency: Currency = hasMovements
        ? current.currency ?? 'ARS'
        : account.currency ?? current.currency ?? 'ARS';

      dispatch({
        type: 'update-account',
        account: {
          ...current,
          name,
          type: account.type,
          currency,
          color: normalizeLabel(account.color, 20) || current.color,
          balance: Number.isFinite(balance) ? roundMoney(balance) : current.balance,
          closingDay:
            account.type === 'tarjeta' ? normalizeBillingDay(account.closingDay) : null,
          dueDay: account.type === 'tarjeta' ? normalizeBillingDay(account.dueDay) : null,
        },
      });

      showToast('Cuenta actualizada');
      return true;
    },
    [showToast],
  );

  const deleteAccount = useCallback<FinanceValue['deleteAccount']>(
    (id) => {
      const current = stateRef.current;
      const account = current.accounts.find((a) => a.id === id);
      if (!account) return;

      const affected = current.transactions.filter(
        (t) => t.accountId === id || t.destinationAccountId === id,
      ).length;

      dispatch({ type: 'delete-account', id });
      announce(`Cuenta ${account.name} eliminada`);
      showToast(
        affected > 0
          ? `Cuenta "${account.name}" eliminada junto con ${affected} movimiento${affected === 1 ? '' : 's'}.`
          : `Cuenta "${account.name}" eliminada.`,
      );
    },
    [announce, showToast],
  );

  const addTransaction = useCallback<FinanceValue['addTransaction']>(
    (draft, source) => {
      const accounts = stateRef.current.accounts;
      const account = accounts.find((a) => a.id === draft.accountId);
      if (!account) return false;

      const accountCurrency = account.currency ?? 'ARS';
      const amount = convertCurrency(
        Number(draft.amount),
        source?.currency ?? accountCurrency,
        accountCurrency,
        stateRef.current.prefs.usdRate ?? undefined,
        source?.taxPercent ?? 0,
      );
      if (!Number.isFinite(amount) || amount <= 0) return false;

      let destinationAccountId: string | null = null;
      if (draft.type === 'transferencia') {
        if (!draft.destinationAccountId) return false;
        if (draft.destinationAccountId === draft.accountId) return false;

        const destination = accounts.find((a) => a.id === draft.destinationAccountId);
        if (!destination) return false;
        if ((destination.currency ?? 'ARS') !== accountCurrency) return false;

        destinationAccountId = draft.destinationAccountId;
      }

      const transaction: Transaction = {
        id: createId(),
        accountId: draft.accountId,
        destinationAccountId,
        type: draft.type,
        amount,
        date: typeof draft.date === 'number' && Number.isFinite(draft.date) ? draft.date : Date.now(),
        category: normalizeLabel(draft.category, 40),
        notes: normalizeLabel(draft.notes, 250),
        linkedItemId: draft.linkedItemId ?? null,
        recurringExpenseId: draft.recurringExpenseId ?? null,
        createdAt: Date.now(),
      };

      dispatch({ type: 'add-transaction', transaction });
      announce('Movimiento registrado');
      showToast('Movimiento registrado');
      return true;
    },
    [announce, showToast],
  );

  const addTransactionsBatch = useCallback<FinanceValue['addTransactionsBatch']>(
    (drafts, source) => {
      const accounts = stateRef.current.accounts;
      const byId = new Map(accounts.map((account) => [account.id, account] as const));
      const valid: Transaction[] = [];

      for (const draft of drafts) {
        const account = byId.get(draft.accountId);
        if (!account) continue;

        const accountCurrency = account.currency ?? 'ARS';
        const amount = convertCurrency(
          Number(draft.amount),
          source?.currency ?? accountCurrency,
          accountCurrency,
          stateRef.current.prefs.usdRate ?? undefined,
          source?.taxPercent ?? 0,
        );
        if (!Number.isFinite(amount) || amount <= 0) continue;

        let destinationAccountId: string | null = null;

        if (draft.type === 'transferencia') {
          if (!draft.destinationAccountId) continue;
          if (draft.destinationAccountId === draft.accountId) continue;
          const destination = byId.get(draft.destinationAccountId);
          if (!destination) continue;
          if ((destination.currency ?? 'ARS') !== accountCurrency) continue;
          destinationAccountId = draft.destinationAccountId;
        } else if (draft.type !== 'ingreso' && draft.type !== 'gasto') {
          continue;
        }

        valid.push({
          id: createId(),
          accountId: draft.accountId,
          destinationAccountId,
          type: draft.type,
          amount,
          date:
            typeof draft.date === 'number' && Number.isFinite(draft.date)
              ? draft.date
              : Date.now(),
          category: normalizeLabel(draft.category, 40) || 'Otros',
          notes: normalizeLabel(draft.notes, 250),
          linkedItemId: draft.linkedItemId ?? null,
          recurringExpenseId: draft.recurringExpenseId ?? null,
          createdAt: Date.now(),
        });
      }

      if (valid.length === 0) return 0;

      dispatch({ type: 'add-transactions-batch', transactions: valid });
      announce(`Se importaron ${valid.length} movimientos`);
      showToast(`Se importaron ${valid.length} movimientos`);
      return valid.length;
    },
    [announce, showToast],
  );

  const updateTransaction = useCallback<FinanceValue['updateTransaction']>(
    (id, patch) => {
      const current = stateRef.current.transactions.find((t) => t.id === id);
      if (!current) return false;

      dispatch({
        type: 'update-transaction',
        transaction: {
          ...current,
          category: normalizeLabel(patch.category, 40),
          notes: normalizeLabel(patch.notes, 250),
          date: Number.isFinite(patch.date) ? patch.date : current.date,
        },
      });

      announce('Movimiento actualizado');
      showToast('Movimiento actualizado');
      return true;
    },
    [announce, showToast],
  );

  const deleteTransaction = useCallback<FinanceValue['deleteTransaction']>(
    (id) => {
      if (!stateRef.current.transactions.some((t) => t.id === id)) return;

      dispatch({ type: 'delete-transaction', id });
      announce('Movimiento eliminado');
      showToast('Movimiento eliminado');
    },
    [announce, showToast],
  );

  const addSavingsGoal = useCallback<FinanceValue['addSavingsGoal']>(
    (draft) => {
      const name = normalizeLabel(draft.name, 60);
      if (!name) return false;
      if (stateRef.current.savingsGoals.some((g) => sameText(g.name, name))) return false;

      const target = roundMoney(Number(draft.targetAmount));
      const current = roundMoney(Number(draft.currentAmount));

      const goal: SavingsGoal = {
        id: createId(),
        name,
        targetAmount: Number.isFinite(target) && target > 0 ? target : 0,
        currentAmount: Number.isFinite(current) && current > 0 ? current : 0,
        color: normalizeLabel(draft.color, 20) || 'accent',
        deadline: normalizeDeadline(draft.deadline),
        createdAt: Date.now(),
      };

      dispatch({ type: 'add-savings-goal', goal });
      announce(`Meta ${name} creada`);
      showToast('Meta de ahorro creada');
      return true;
    },
    [announce, showToast],
  );

  const updateSavingsGoal = useCallback<FinanceValue['updateSavingsGoal']>(
    (goal) => {
      const goals = stateRef.current.savingsGoals;
      const current = goals.find((g) => g.id === goal.id);
      if (!current) return false;

      const name = normalizeLabel(goal.name, 60);
      if (!name) return false;
      if (goals.some((g) => g.id !== goal.id && sameText(g.name, name))) return false;

      const target = roundMoney(Number(goal.targetAmount));
      const amount = roundMoney(Number(goal.currentAmount));

      dispatch({
        type: 'update-savings-goal',
        goal: {
          ...current,
          name,
          targetAmount: Number.isFinite(target) && target > 0 ? target : 0,
          currentAmount: Number.isFinite(amount) && amount > 0 ? amount : 0,
          color: normalizeLabel(goal.color, 20) || current.color,
          deadline: normalizeDeadline(goal.deadline),
        },
      });

      showToast('Meta actualizada');
      return true;
    },
    [showToast],
  );

  const deleteSavingsGoal = useCallback<FinanceValue['deleteSavingsGoal']>(
    (id) => {
      const goal = stateRef.current.savingsGoals.find((g) => g.id === id);
      if (!goal) return;

      dispatch({ type: 'delete-savings-goal', id });
      announce(`Meta ${goal.name} eliminada`);
      showToast(`Meta "${goal.name}" eliminada. Sus movimientos se conservan.`);
    },
    [announce, showToast],
  );

  const contributeToGoal = useCallback<FinanceValue['contributeToGoal']>(
    (goalId, amount, accountId) => {
      const current = stateRef.current;
      const goal = current.savingsGoals.find((g) => g.id === goalId);
      if (!goal) return false;

      const raw = Number(amount);
      const requested = roundMoney(Math.abs(raw));
      if (!Number.isFinite(requested) || requested <= 0) return false;

      const isWithdrawal = raw < 0;
      if (isWithdrawal && goal.currentAmount <= 0) return false;

      const effective = isWithdrawal ? Math.min(requested, goal.currentAmount) : requested;

      let transaction: Transaction | null = null;
      if (accountId) {
        const account = current.accounts.find((a) => a.id === accountId);
        if (!account) return false;

        const accountAmount = convertCurrency(
          effective,
          'ARS',
          account.currency ?? 'ARS',
          current.prefs.usdRate ?? undefined,
        );
        if (accountAmount <= 0) return false;

        transaction = {
          id: createId(),
          accountId,
          destinationAccountId: null,
          type: isWithdrawal ? 'ingreso' : 'gasto',
          amount: accountAmount,
          date: Date.now(),
          category: 'Ahorro',
          notes: `${isWithdrawal ? 'Retiro de meta' : 'Aporte a meta'}: ${goal.name}`,
          linkedItemId: null,
          createdAt: Date.now(),
        };
      }

      dispatch({
        type: 'contribute-goal',
        goalId,
        delta: isWithdrawal ? -effective : effective,
        transaction,
      });

      announce(isWithdrawal ? 'Retiro registrado' : 'Aporte registrado');
      showToast(
        isWithdrawal
          ? `Retiro registrado en "${goal.name}"`
          : `Aporte registrado en "${goal.name}"`,
      );
      return true;
    },
    [announce, showToast],
  );

  const addRecurringExpense = useCallback<FinanceValue['addRecurringExpense']>(
    (draft) => {
      const name = normalizeLabel(draft.name, 60);
      if (!name) return false;
      if (stateRef.current.recurringExpenses.some((e) => sameText(e.name, name))) return false;

      const expense = normalizeRecurringExpense({
        ...draft,
        id: createId(),
        createdAt: Date.now(),
      });
      if (!expense) return false;

      dispatch({ type: 'add-recurring', expense });
      announce(`Servicio ${expense.name} creado`);
      showToast('Gasto fijo creado');
      return true;
    },
    [announce, showToast],
  );

  const updateRecurringExpense = useCallback<FinanceValue['updateRecurringExpense']>(
    (expense) => {
      const list = stateRef.current.recurringExpenses;
      const current = list.find((e) => e.id === expense.id);
      if (!current) return false;

      const name = normalizeLabel(expense.name, 60);
      if (!name) return false;
      if (list.some((e) => e.id !== expense.id && sameText(e.name, name))) return false;

      const next = normalizeRecurringExpense({
        ...current,
        ...expense,
        id: current.id,
        createdAt: current.createdAt,
      });
      if (!next) return false;

      dispatch({ type: 'update-recurring', expense: next });
      showToast('Gasto fijo actualizado');
      return true;
    },
    [showToast],
  );

  const deleteRecurringExpense = useCallback<FinanceValue['deleteRecurringExpense']>(
    (id) => {
      const expense = stateRef.current.recurringExpenses.find((e) => e.id === id);
      if (!expense) return;

      dispatch({ type: 'delete-recurring', id });
      announce(`Servicio ${expense.name} eliminado`);
      showToast(`Servicio "${expense.name}" eliminado. Sus movimientos se conservan.`);
    },
    [announce, showToast],
  );

  const payRecurringExpense = useCallback<FinanceValue['payRecurringExpense']>(
    (id, accountId, customAmount) => {
      const current = stateRef.current;
      const expense = current.recurringExpenses.find((e) => e.id === id);
      if (!expense) return false;

      const raw = Number(customAmount);
      const requested = roundMoney(Number.isFinite(raw) && raw > 0 ? raw : expense.amount);
      if (!Number.isFinite(requested) || requested <= 0) return false;

      const targetAccount = accountId === undefined ? expense.accountId : accountId;

      let transaction: Transaction | null = null;
      if (targetAccount) {
        const account = current.accounts.find((a) => a.id === targetAccount);
        if (!account) return false;

        const amount = convertCurrency(
          requested,
          expense.currency ?? 'ARS',
          account.currency ?? 'ARS',
          current.prefs.usdRate ?? undefined,
          expense.taxPercent ?? 0,
        );
        if (!Number.isFinite(amount) || amount <= 0) return false;

        transaction = {
          id: createId(),
          accountId: targetAccount,
          destinationAccountId: null,
          type: 'gasto',
          amount,
          date: Date.now(),
          category: expense.category ?? 'Servicios',
          notes: `Servicio: ${expense.name}`,
          linkedItemId: null,
          recurringExpenseId: expense.id,
          createdAt: Date.now(),
        };
      }

      dispatch({ type: 'pay-recurring', id, paidMonth: currentMonthKey(), transaction });

      announce(`Pago de ${expense.name} registrado`);
      showToast(`Servicio "${expense.name}" registrado`);
      return true;
    },
    [announce, showToast],
  );

  const addDebt = useCallback<FinanceValue['addDebt']>(
    (draft) => {
      const debt = normalizeDebt({ ...draft, id: createId(), createdAt: Date.now() });
      if (!debt) return false;

      const label = debt.title ?? debt.name;
      dispatch({ type: 'add-debt', debt });
      announce(`Deuda ${label} creada`);
      showToast('Deuda creada');
      return true;
    },
    [announce, showToast],
  );

  const updateDebt = useCallback<FinanceValue['updateDebt']>(
    (debt) => {
      const current = stateRef.current.debts.find((d) => d.id === debt.id);
      if (!current) return false;

      const next = normalizeDebt({
        ...current,
        ...debt,
        id: current.id,
        createdAt: current.createdAt,
      });
      if (!next) return false;

      dispatch({ type: 'update-debt', debt: next });
      showToast('Deuda actualizada');
      return true;
    },
    [showToast],
  );

  const deleteDebt = useCallback<FinanceValue['deleteDebt']>(
    (id) => {
      const debt = stateRef.current.debts.find((d) => d.id === id);
      if (!debt) return;

      const label = debt.title ?? debt.name;
      dispatch({ type: 'delete-debt', id });
      announce(`Deuda ${label} eliminada`);
      showToast(`Deuda "${label}" eliminada. Sus movimientos se conservan.`);
    },
    [announce, showToast],
  );

  const payDebtInstallment = useCallback<FinanceValue['payDebtInstallment']>(
    (debtId, amount, accountId, customNote) => {
      const current = stateRef.current;
      const debt = current.debts.find((d) => d.id === debtId);
      if (!debt) return false;

      const paidSoFar = debt.paidAmount ?? 0;
      const remaining = roundMoney(debt.totalAmount - paidSoFar);
      if (remaining <= 0) return false;

      const requested = roundMoney(Number(amount));
      if (!Number.isFinite(requested) || requested <= 0) return false;

      const applied = roundMoney(Math.min(requested, remaining));
      if (applied <= 0) return false;

      const label = debt.title ?? debt.name;
      let transaction: Transaction | null = null;
      if (accountId) {
        const account = current.accounts.find((a) => a.id === accountId);
        if (!account) return false;

        const converted = convertCurrency(
          applied,
          debt.currency ?? 'ARS',
          account.currency ?? 'ARS',
          current.prefs.usdRate ?? undefined,
        );
        if (!Number.isFinite(converted) || converted <= 0) return false;

        const creditor = debt.creditor ? ` (${debt.creditor})` : '';
        const note = normalizeLabel(customNote, 120) || `Pago deuda: ${label}${creditor}`;

        transaction = {
          id: createId(),
          accountId,
          destinationAccountId: null,
          type: 'gasto',
          amount: converted,
          date: Date.now(),
          category: 'Deudas',
          notes: note,
          linkedItemId: null,
          createdAt: Date.now(),
        };
      }

      dispatch({ type: 'pay-debt', id: debtId, amount: applied, transaction });

      const settled = roundMoney(paidSoFar + applied) >= debt.totalAmount;
      announce(settled ? `Deuda ${label} saldada` : `Abono de ${label} registrado`);
      showToast(settled ? 'Deuda saldada por completo' : 'Abono registrado');
      return true;
    },
    [announce, showToast],
  );

  const addRoutine = useCallback<WorkoutContextValue['addRoutine']>(
    (input) => {
      const cleanName = input.name.trim();
      if (!cleanName) return null;

      const now = Date.now();
      const routine: WorkoutRoutine = {
        id: `routine-${now}-${Math.random().toString(36).slice(2, 7)}`,
        name: cleanName,
        focus: input.focus,
        estimatedMinutes: Math.max(5, Math.min(240, Math.round(input.estimatedMinutes || 30))),
        equipment: Array.from(
          new Set(input.equipment.map((e) => e.trim()).filter(Boolean)),
        ),
        exercises: input.exercises.map((ex, idx) => ({
          id: `tpl-ex-${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          name: ex.name.trim() || `Ejercicio ${idx + 1}`,
          muscleGroup: ex.muscleGroup.trim() || 'General',
          targetSets: Math.max(1, Math.min(12, Math.round(ex.targetSets || 3))),
          targetRepsOrTime: ex.targetRepsOrTime.trim() || '10-12 reps',
          notes: ex.notes.trim(),
        })),
        archived: false,
        createdAt: now,
        updatedAt: now,
      };

      setRoutines((prev) => [routine, ...prev]);
      showToast('Rutina creada');
      return routine;
    },
    [showToast],
  );

  const updateRoutine = useCallback<WorkoutContextValue['updateRoutine']>(
    (id, patch) => {
      let updated = false;
      const now = Date.now();
      setRoutines((prev) =>
        prev.map((r) => {
          if (r.id !== id) return r;
          updated = true;
          return {
            ...r,
            name: patch.name !== undefined ? patch.name.trim() || r.name : r.name,
            focus: patch.focus ?? r.focus,
            estimatedMinutes:
              patch.estimatedMinutes !== undefined
                ? Math.max(5, Math.min(240, Math.round(patch.estimatedMinutes)))
                : r.estimatedMinutes,
            equipment:
              patch.equipment !== undefined
                ? Array.from(new Set(patch.equipment.map((e) => e.trim()).filter(Boolean)))
                : r.equipment,
            exercises:
              patch.exercises !== undefined
                ? patch.exercises.map((ex, idx) => ({
                  id:
                    (ex as WorkoutRoutineTemplateExercise).id ||
                    `tpl-ex-${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
                  name: ex.name.trim() || `Ejercicio ${idx + 1}`,
                  muscleGroup: ex.muscleGroup.trim() || 'General',
                  targetSets: Math.max(1, Math.min(12, Math.round(ex.targetSets || 3))),
                  targetRepsOrTime: ex.targetRepsOrTime.trim() || '10-12 reps',
                  notes: ex.notes.trim(),
                }))
                : r.exercises,
            updatedAt: now,
          };
        }),
      );
      if (updated) showToast('Rutina actualizada');
      return updated;
    },
    [showToast],
  );

  const deleteRoutine = useCallback<WorkoutContextValue['deleteRoutine']>(
    (id) => {
      setRoutines((prev) => prev.filter((r) => r.id !== id));
      showToast('Rutina eliminada');
    },
    [showToast],
  );

  const toggleArchiveRoutine = useCallback<WorkoutContextValue['toggleArchiveRoutine']>(
    (id) => {
      setRoutines((prev) =>
        prev.map((r) =>
          r.id === id ? { ...r, archived: !r.archived, updatedAt: Date.now() } : r,
        ),
      );
    },
    [],
  );

  const addSession = useCallback<WorkoutContextValue['addSession']>(
    (input) => {
      const cleanTitle = input.title.trim();
      if (!cleanTitle) return null;

      const now = Date.now();
      const session: WorkoutSession = {
        id: `session-${now}-${Math.random().toString(36).slice(2, 7)}`,
        routineId: input.routineId ?? null,
        title: cleanTitle,
        date: input.date && /^\d{4}-\d{2}-\d{2}$/.test(input.date) ? input.date : todayIsoDate(),
        durationMinutes: Math.max(1, Math.min(300, Math.round(input.durationMinutes || 25))),
        effort: input.effort,
        notes: (input.notes ?? '').trim(),
        exercises: input.exercises.map((ex, exIdx) => ({
          id: ex.id || `log-ex-${now}-${exIdx}-${Math.random().toString(36).slice(2, 6)}`,
          name: ex.name.trim() || `Ejercicio ${exIdx + 1}`,
          muscleGroup: ex.muscleGroup.trim() || 'General',
          notes: ex.notes.trim(),
          sets: ex.sets.map((st, stIdx) => ({
            id: st.id || `set-${now}-${exIdx}-${stIdx}`,
            reps: st.reps !== undefined ? Math.max(0, Math.round(st.reps)) : undefined,
            seconds: st.seconds !== undefined ? Math.max(0, Math.round(st.seconds)) : undefined,
            weightKg:
              st.weightKg !== undefined ? Math.max(0, Number(st.weightKg)) : undefined,
            completed: Boolean(st.completed),
          })),
        })),
        createdAt: now,
      };

      setSessions((prev) => [session, ...prev]);
      showToast('Sesión registrada');
      return session;
    },
    [showToast],
  );

  const updateSession = useCallback<WorkoutContextValue['updateSession']>(
    (id, patch) => {
      let updated = false;
      setSessions((prev) =>
        prev.map((s) => {
          if (s.id !== id) return s;
          updated = true;
          return {
            ...s,
            routineId: patch.routineId !== undefined ? patch.routineId : s.routineId,
            title: patch.title !== undefined ? patch.title.trim() || s.title : s.title,
            date:
              patch.date && /^\d{4}-\d{2}-\d{2}$/.test(patch.date) ? patch.date : s.date,
            durationMinutes:
              patch.durationMinutes !== undefined
                ? Math.max(1, Math.min(300, Math.round(patch.durationMinutes)))
                : s.durationMinutes,
            effort: patch.effort ?? s.effort,
            notes: patch.notes !== undefined ? patch.notes.trim() : s.notes,
            exercises: patch.exercises ?? s.exercises,
          };
        }),
      );
      if (updated) showToast('Sesión actualizada');
      return updated;
    },
    [showToast],
  );

  const deleteSession = useCallback<WorkoutContextValue['deleteSession']>(
    (id) => {
      setSessions((prev) => prev.filter((s) => s.id !== id));
      showToast('Sesión eliminada');
    },
    [showToast],
  );

  const startSessionFromRoutine = useCallback<WorkoutContextValue['startSessionFromRoutine']>(
    (routineId) => {
      const routine = routines.find((r) => r.id === routineId);
      if (!routine) return null;

      const now = Date.now();
      return addSession({
        routineId: routine.id,
        title: routine.name,
        date: todayIsoDate(),
        durationMinutes: routine.estimatedMinutes,
        effort: 'moderado',
        notes: `Basada en la rutina "${routine.name}"`,
        exercises: routine.exercises.map((ex, idx) => ({
          id: `log-ex-${now}-${idx}`,
          name: ex.name,
          muscleGroup: ex.muscleGroup,
          notes: ex.notes,
          sets: Array.from({ length: ex.targetSets }, (_, sIdx) => ({
            id: `set-${now}-${idx}-${sIdx}`,
            reps: /^\d+$/.test(ex.targetRepsOrTime.trim())
              ? Number(ex.targetRepsOrTime.trim())
              : undefined,
            completed: false,
          })),
        })),
      });
    },
    [routines, addSession],
  );

  const exportData = useCallback<DataValue['exportData']>(() => {
    void (async () => {
      const data = await buildBackupPayload();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `depa-backup-${new Date().toISOString().split('T')[0]}.json`;
      a.click();
      URL.revokeObjectURL(url);
      markBackupDone();
      showToast('Copia de seguridad descargada');
    })();
  }, [buildBackupPayload, markBackupDone, showToast]);

  const importPayload = useCallback(
    async (raw: unknown): Promise<boolean> => {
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

        const previousItems = stateRef.current.items;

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

        if (Array.isArray(parsed.personalProjects)) {
          writeJson(EXTRA_KEYS.PROJECTS, parsed.personalProjects);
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
            setRoutines(parsed.workout.routines);
          }
          if (Array.isArray(parsed.workout.sessions)) {
            setSessions(parsed.workout.sessions);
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

        dispatch({
          type: 'init',
          payload: {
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
          },
        });

        void savePrefs(nextPrefs);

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

        showToast(
          `Datos importados correctamente (${importedItems.length} artículos, ${validAccounts.length} cuentas, ${validGoals.length} metas)`,
        );
        return true;
      } catch (err: unknown) {
        const message =
          err instanceof Error
            ? err.message
            : 'Error al leer el archivo. Asegúrate de que sea un backup válido.';
        showToast(message);
        return false;
      }
    },
    [showToast],
  );

  const importData = useCallback<DataValue['importData']>(
    (file) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        void (async () => {
          try {
            const content = e.target?.result as string;
            const imported = await importPayload(JSON.parse(content));
            if (imported) markBackupDone();
          } catch {
            showToast('Error al leer el archivo. Asegúrate de que sea un backup válido.');
          }
        })();
      };
      reader.readAsText(file);
    },
    [importPayload, markBackupDone, showToast],
  );

  const triggerManualLocalBackup = useCallback<
    DataValue['triggerManualLocalBackup']
  >(async () => {
    try {
      const payload = await buildBackupPayload();
      const result = await runAutoBackup(JSON.stringify(payload), { force: true });
      if (result.created) {
        showToast('Respaldo local guardado');
        return true;
      }
    } catch (error) {
      console.warn('Respaldo manual fallido.', error);
    }
    showToast('No se pudo guardar el respaldo local.');
    return false;
  }, [buildBackupPayload, showToast]);

  const restoreLocalBackup = useCallback<DataValue['restoreLocalBackup']>(
    async (fileName) => {
      const content = await readAutoBackupContent(fileName);
      if (!content) {
        showToast('No se pudo leer la copia seleccionada.');
        return false;
      }
      try {
        return await importPayload(JSON.parse(content));
      } catch {
        showToast('La copia seleccionada está dañada.');
        return false;
      }
    },
    [importPayload, showToast],
  );

  const toastValue = useMemo<ToastValue>(
    () => ({ toast, showToast, hideToast, announce }),
    [toast, showToast, hideToast, announce],
  );

  const prefsValue = useMemo<PrefsValue>(
    () => ({ prefs: state.prefs, setPrefs }),
    [state.prefs, setPrefs],
  );

  const financeValue = useMemo<FinanceValue>(
    () => ({
      accounts: state.accounts,
      transactions: state.transactions,
      savingsGoals: state.savingsGoals,
      recurringExpenses: state.recurringExpenses,
      debts: state.debts,
      addAccount,
      updateAccount,
      deleteAccount,
      addTransaction,
      updateTransaction,
      deleteTransaction,
      addTransactionsBatch,
      addSavingsGoal,
      updateSavingsGoal,
      deleteSavingsGoal,
      contributeToGoal,
      addRecurringExpense,
      updateRecurringExpense,
      deleteRecurringExpense,
      payRecurringExpense,
      addDebt,
      updateDebt,
      deleteDebt,
      payDebtInstallment,
    }),
    [
      state.accounts,
      state.transactions,
      state.savingsGoals,
      state.recurringExpenses,
      state.debts,
      addAccount,
      updateAccount,
      deleteAccount,
      addTransaction,
      updateTransaction,
      deleteTransaction,
      addTransactionsBatch,
      addSavingsGoal,
      updateSavingsGoal,
      deleteSavingsGoal,
      contributeToGoal,
      addRecurringExpense,
      updateRecurringExpense,
      deleteRecurringExpense,
      payRecurringExpense,
      addDebt,
      updateDebt,
      deleteDebt,
      payDebtInstallment,
    ],
  );

  const dataValue = useMemo<DataValue>(
    () => ({
      items: state.items,
      categories: state.categories,
      ready: state.ready,
      lastBackupAt,
      addItem,
      updateItem,
      removeItem,
      toggleBought,
      setWishlist,
      reorderItems,
      addCategory,
      updateCategory,
      deleteCategory,
      exportData,
      importData,
      triggerManualLocalBackup,
      restoreLocalBackup,
      tasks: [],
      taskLists: [],
      habits: [],
    }),
    [
      state.items,
      state.categories,
      state.ready,
      lastBackupAt,
      addItem,
      updateItem,
      removeItem,
      toggleBought,
      setWishlist,
      reorderItems,
      addCategory,
      updateCategory,
      deleteCategory,
      exportData,
      importData,
      triggerManualLocalBackup,
      restoreLocalBackup,
    ],
  );

  const uiValue = useMemo<UIValue>(
    () => ({
      view: state.view,
      setView,
      editingItem: state.editingItem,
      setEditingItem,
      selectedItem: state.selectedItem,
      setSelectedItem,
      buyPromptItemId: state.buyPromptItemId,
      setBuyPromptItemId,
      isCategoryManagerOpen,
      setCategoryManagerOpen,
      isSettingsOpen,
      setSettingsOpen,
      quickAction,
      requestQuickAction,
      clearQuickAction,
      theme,
      setTheme,
    }),
    [
      state.view,
      state.editingItem,
      state.selectedItem,
      state.buyPromptItemId,
      setView,
      setEditingItem,
      setSelectedItem,
      setBuyPromptItemId,
      isCategoryManagerOpen,
      isSettingsOpen,
      quickAction,
      requestQuickAction,
      clearQuickAction,
      theme,
      setTheme,
    ],
  );

  const workoutValue = useMemo<WorkoutContextValue>(
    () => ({
      routines,
      sessions,
      isLoading: isWorkoutLoading,
      addRoutine,
      updateRoutine,
      deleteRoutine,
      toggleArchiveRoutine,
      addSession,
      updateSession,
      deleteSession,
      startSessionFromRoutine,
    }),
    [
      routines,
      sessions,
      isWorkoutLoading,
      addRoutine,
      updateRoutine,
      deleteRoutine,
      toggleArchiveRoutine,
      addSession,
      updateSession,
      deleteSession,
      startSessionFromRoutine,
    ],
  );

  return (
    <ToastContext.Provider value={toastValue}>
      <PrefsContext.Provider value={prefsValue}>
        <FinanceContext.Provider value={financeValue}>
          <DataContext.Provider value={dataValue}>
            <UIContext.Provider value={uiValue}>
              <WorkoutContext.Provider value={workoutValue}>
                <LifestyleModulesProvider>
                  {children}
                  <p id="sr-status" className="sr-only" role="status" aria-live="polite" />
                </LifestyleModulesProvider>
              </WorkoutContext.Provider>
            </UIContext.Provider>
          </DataContext.Provider>
        </FinanceContext.Provider>
      </PrefsContext.Provider>
    </ToastContext.Provider>
  );
}