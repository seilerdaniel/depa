import type {
  Account,
  CalendarEventItem,
  CalendarOverlaySettings,
  Debt,
  Installments,
  Item,
  Prefs,
  RecurringExpense,
  SavingsGoal,
  Transaction,
  View,
} from '@/lib/types';
import { DEFAULT_CATEGORIES, DEFAULT_PREFS } from '@/lib/config';
import { DEFAULT_CALENDAR_OVERLAYS } from '@/lib/calendarAgenda';
import {
  convertCurrency,
  createId,
  currentMonthKey,
  normalizeMonth,
  roundMoney,
} from '@/lib/utils';

const isInstallmentsObject = (
  inst: Item['installments'],
): inst is Installments => typeof inst === 'object' && inst !== null;

const adjustBalance = (accounts: Account[], id: string, delta: number): Account[] =>
  accounts.map((acc) =>
    acc.id === id ? { ...acc, balance: roundMoney(acc.balance + delta) } : acc,
  );

const transferCreditAmount = (t: Transaction): number =>
  typeof t.destinationAmount === 'number' &&
  Number.isFinite(t.destinationAmount) &&
  t.destinationAmount > 0
    ? t.destinationAmount
    : t.amount;

const applyToBalances = (accounts: Account[], t: Transaction): Account[] => {
  if (t.type === 'ingreso') return adjustBalance(accounts, t.accountId, t.amount);
  if (t.type === 'gasto') return adjustBalance(accounts, t.accountId, -t.amount);

  let next = adjustBalance(accounts, t.accountId, -t.amount);
  if (t.destinationAccountId) {
    next = adjustBalance(next, t.destinationAccountId, transferCreditAmount(t));
  }
  return next;
};

const revertFromBalances = (accounts: Account[], t: Transaction): Account[] => {
  if (t.type === 'ingreso') return adjustBalance(accounts, t.accountId, -t.amount);
  if (t.type === 'gasto') return adjustBalance(accounts, t.accountId, t.amount);

  let next = adjustBalance(accounts, t.accountId, t.amount);
  if (t.destinationAccountId) {
    next = adjustBalance(next, t.destinationAccountId, -transferCreditAmount(t));
  }
  return next;
};

const normalizeDeadline = (value: string | null | undefined): string | null =>
  typeof value === 'string' &&
  /^\d{4}-(0[1-9]|1[0-2])(-([0-2]\d|3[0-1]))?$/.test(value)
    ? value
    : null;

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
          bump(transaction.destinationAccountId, transferCreditAmount(transaction));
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

export {
  reducer,
  initialState,
  normalizeDeadline,
  todayIsoDate,
  type AppState,
  type InitPayload,
  type Action,
};
