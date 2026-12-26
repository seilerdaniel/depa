import {
  deleteSqliteOrphans,
  enqueueSqliteSave,
  getDb,
  withSqliteRetry,
  type SqliteSaveResult,
} from './sqlite';
import {
  STORAGE_KEYS,
  DEFAULT_PREFS,
  DEFAULT_ITEM_FIELDS,
  STATUS_FILTERS,
  SORT_MODES,
  VIEW_MODES,
} from './config';
import {
  normalizeItem,
  normalizeAccount,
  normalizeBillingDay,
  normalizeTransaction,
  encodeTransactionNotes,
  normalizeSavingsGoal,
  normalizeRecurringExpense,
  normalizeDebt,
  cleanFilterValue,
} from './utils';
import type {
  Account,
  Debt,
  Item,
  Prefs,
  RecurringExpense,
  SavingsGoal,
  SortMode,
  StatusFilter,
  Transaction,
  ViewMode,
} from './types';

function parsePrefsRaw(raw: string | null): Prefs {
  if (!raw) return { ...DEFAULT_PREFS, itemFields: { ...DEFAULT_ITEM_FIELDS } };

  try {
    const parsed = JSON.parse(raw) as Partial<Prefs> & { categoryFilter?: unknown };
    return {
      ...DEFAULT_PREFS,
      ...parsed,
      status:
        typeof parsed.status === 'string' && STATUS_FILTERS.has(parsed.status as StatusFilter)
          ? (parsed.status as StatusFilter)
          : DEFAULT_PREFS.status,
      sort:
        typeof parsed.sort === 'string' && SORT_MODES.has(parsed.sort as SortMode)
          ? (parsed.sort as SortMode)
          : DEFAULT_PREFS.sort,
      viewMode:
        typeof parsed.viewMode === 'string' && VIEW_MODES.has(parsed.viewMode as ViewMode)
          ? (parsed.viewMode as ViewMode)
          : DEFAULT_PREFS.viewMode,
      category: cleanFilterValue(parsed.category ?? parsed.categoryFilter),
      budget:
        typeof parsed.budget === 'number' && Number.isFinite(parsed.budget) && parsed.budget > 0
          ? parsed.budget
          : null,
      itemFields: {
        ...DEFAULT_ITEM_FIELDS,
        ...(parsed.itemFields ?? {}),
      },
    };
  } catch {
    return { ...DEFAULT_PREFS, itemFields: { ...DEFAULT_ITEM_FIELDS } };
  }
}

export async function loadPrefs(): Promise<Prefs> {
  try {
    const db = await getDb();
    const rows = await withSqliteRetry(() =>
      db.select<{ value: string }[]>('SELECT value FROM app_prefs WHERE key = $1', ['main']),
    );

    let raw: string | null = rows[0]?.value ?? null;

    if (!raw && typeof window !== 'undefined') {
      raw = localStorage.getItem(STORAGE_KEYS.PREFS);
      if (raw) {
        await enqueueSqliteSave(() =>
          db
            .execute(
              'INSERT INTO app_prefs (key, value) VALUES ($1, $2) ON CONFLICT(key) DO UPDATE SET value=excluded.value',
              ['main', raw],
            )
            .then(() => undefined),
        );
      }
    }

    return parsePrefsRaw(raw);
  } catch {
    const fallbackRaw =
      typeof window !== 'undefined' ? localStorage.getItem(STORAGE_KEYS.PREFS) : null;
    return parsePrefsRaw(fallbackRaw);
  }
}

export async function savePrefs(prefs: Prefs): Promise<void> {
  const serialized = JSON.stringify(prefs);

  try {
    localStorage.setItem(STORAGE_KEYS.PREFS, serialized);
  } catch {
    // Ignorar si localStorage no está disponible
  }

  try {
    await enqueueSqliteSave(async () => {
      const db = await getDb();
      await db.execute(
        'INSERT INTO app_prefs (key, value) VALUES ($1, $2) ON CONFLICT(key) DO UPDATE SET value=excluded.value',
        ['main', serialized],
      );
    });
  } catch (e) {
    console.warn('Error guardando prefs en SQLite', e);
  }
}

export function mergeItemCategories(items: Item[], categories: string[]): boolean {
  let changed = false;
  for (const item of items) {
    if (item.category !== 'Otros' && !categories.includes(item.category)) {
      categories.push(item.category);
      changed = true;
    }
  }
  return changed;
}

async function deleteRemovedRows(
  db: Awaited<ReturnType<typeof getDb>>,
  table: string,
  column: string,
  keepValues: string[],
) {
  await deleteSqliteOrphans(db, table, column, keepValues);
}

function safeParseJson(raw: unknown): unknown {
  if (typeof raw !== 'string' || !raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function loadItems(): Promise<Item[]> {
  try {
    const db = await getDb();
    const rows = await withSqliteRetry(() =>
      db.select<Record<string, unknown>[]>('SELECT * FROM items ORDER BY createdAt DESC'),
    );

    return rows
      .map((r) => {
        try {
          const parsedOptionsRaw = safeParseJson(r.options);
          let parsedOptions: unknown = [];
          let selectedOptionId: string | null = null;

          if (Array.isArray(parsedOptionsRaw)) {
            parsedOptions = parsedOptionsRaw;
          } else if (parsedOptionsRaw && typeof parsedOptionsRaw === 'object') {
            parsedOptions = (parsedOptionsRaw as { list?: unknown }).list ?? [];
            selectedOptionId = (parsedOptionsRaw as { selectedId?: string | null }).selectedId ?? null;
          }

          return {
            ...r,
            bought: r.bought === 1,
            wishlist: r.wishlist === 1,
            dimensions: safeParseJson(r.dimensions),
            installments: safeParseJson(r.installments),
            options: parsedOptions,
            selectedOptionId,
          };
        } catch {
          return null;
        }
      })
      .map(normalizeItem)
      .filter((i): i is Item => i !== null);
  } catch (e) {
    console.error('Error al cargar items', e);
    return [];
  }
}

async function writeItemsDirect(items: Item[]) {
  const db = await getDb();

  const query = `
    INSERT INTO items (
      id, name, category, subcategory, price, currency, priority, bought, wishlist, createdAt, 
      purchaseUrl, imageUrl, imageData, storeName, storeLocation, dimensions, 
      installments, purchaseMonth, notes, brand, model, color, warranty, orderNumber, options,
      quantity, shippingCost, person, environment
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29
    )
    ON CONFLICT(id) DO UPDATE SET
      name=excluded.name, category=excluded.category, subcategory=excluded.subcategory, 
      price=excluded.price, currency=excluded.currency, priority=excluded.priority,
      bought=excluded.bought, 
      wishlist=excluded.wishlist, purchaseUrl=excluded.purchaseUrl, imageUrl=excluded.imageUrl, 
      imageData=excluded.imageData, storeName=excluded.storeName, storeLocation=excluded.storeLocation, 
      dimensions=excluded.dimensions, installments=excluded.installments, purchaseMonth=excluded.purchaseMonth, 
      notes=excluded.notes, brand=excluded.brand, model=excluded.model, color=excluded.color, 
      warranty=excluded.warranty, orderNumber=excluded.orderNumber, options=excluded.options,
      quantity=excluded.quantity, shippingCost=excluded.shippingCost,
      person=excluded.person, environment=excluded.environment
  `;

  for (const i of items) {
    const hasOptions = (i.options && i.options.length > 0) || Boolean(i.selectedOptionId);
    const serializedOptions = hasOptions
      ? JSON.stringify({ list: i.options ?? [], selectedId: i.selectedOptionId ?? null })
      : null;

    await db.execute(query, [
      i.id,
      i.name,
      i.category,
      i.subcategory,
      i.price,
      i.currency ?? 'ARS',
      i.priority,
      i.bought ? 1 : 0,
      i.wishlist ? 1 : 0,
      i.createdAt,
      i.purchaseUrl,
      i.imageUrl,
      i.imageData,
      i.storeName,
      i.storeLocation,
      i.dimensions ? JSON.stringify(i.dimensions) : null,
      i.installments ? JSON.stringify(i.installments) : null,
      i.purchaseMonth,
      i.notes,
      i.brand,
      i.model,
      i.color,
      i.warranty,
      i.orderNumber,
      serializedOptions,
      i.quantity ?? 1,
      i.shippingCost ?? 0,
      i.person ?? null,
      i.environment ?? null,
    ]);
  }

  await deleteRemovedRows(db, 'items', 'id', items.map((i) => i.id));
}

export function saveItems(items: Item[]): Promise<SqliteSaveResult> {
  return enqueueSqliteSave(() => writeItemsDirect(items));
}

export async function loadCategories(): Promise<string[]> {
  try {
    const db = await getDb();
    const rows = await withSqliteRetry(() =>
      db.select<{ name: string }[]>('SELECT name FROM categories'),
    );
    return rows.map((r) => r.name);
  } catch {
    return [];
  }
}

async function writeCategoriesDirect(categories: string[]) {
  const db = await getDb();

  for (const c of categories) {
    await db.execute('INSERT INTO categories (name) VALUES ($1) ON CONFLICT(name) DO NOTHING', [c]);
  }

  await deleteRemovedRows(db, 'categories', 'name', categories);
}

export function saveCategories(categories: string[]): Promise<SqliteSaveResult> {
  return enqueueSqliteSave(() => writeCategoriesDirect(categories));
}

const ACCOUNT_FAVORITES_PREF_KEY = 'account_favorites';

function parseFavoriteIds(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string' && id.length > 0)
      : [];
  } catch {
    return [];
  }
}

async function loadAccountFavoriteIds(
  db: Awaited<ReturnType<typeof getDb>>,
): Promise<string[]> {
  try {
    const rows = await withSqliteRetry(() =>
      db.select<{ value: string }[]>(
        'SELECT value FROM app_prefs WHERE key = $1',
        [ACCOUNT_FAVORITES_PREF_KEY],
      ),
    );
    if (rows[0]?.value) return parseFavoriteIds(rows[0].value);
  } catch {
    // Probar el respaldo en localStorage.
  }
  try {
    if (typeof window !== 'undefined') {
      return parseFavoriteIds(window.localStorage.getItem(STORAGE_KEYS.ACCOUNT_FAVORITES));
    }
  } catch {
    // Sin localStorage disponible.
  }
  return [];
}

async function writeAccountFavoriteIds(
  db: Awaited<ReturnType<typeof getDb>>,
  accounts: Account[],
) {
  const serialized = JSON.stringify(
    accounts.filter((account) => account.favorite === true).map((account) => account.id),
  );
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_KEYS.ACCOUNT_FAVORITES, serialized);
    }
  } catch {
    // Sin localStorage disponible.
  }
  try {
    await db.execute(
      'INSERT INTO app_prefs (key, value) VALUES ($1, $2) ON CONFLICT(key) DO UPDATE SET value=excluded.value',
      [ACCOUNT_FAVORITES_PREF_KEY, serialized],
    );
  } catch (e) {
    console.warn('Error guardando favoritos de cuentas en SQLite', e);
  }
}

export async function loadAccounts(): Promise<Account[]> {
  try {
    const db = await getDb();
    const [rows, favoriteIds] = await Promise.all([
      withSqliteRetry(() => db.select<Record<string, unknown>[]>('SELECT * FROM accounts')),
      loadAccountFavoriteIds(db),
    ]);
    const favorites = new Set(favoriteIds);
    return rows
      .map(normalizeAccount)
      .filter((a): a is Account => a !== null)
      .map((account) =>
        favorites.has(account.id) && !account.favorite
          ? { ...account, favorite: true }
          : account,
      );
  } catch {
    return [];
  }
}

async function writeAccountsDirect(accounts: Account[]) {
  const db = await getDb();

  const query = `
    INSERT INTO accounts (id, name, type, balance, currency, color, closingDay, dueDay, createdAt) 
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
    ON CONFLICT(id) DO UPDATE SET
      name=excluded.name, type=excluded.type, balance=excluded.balance,
      currency=excluded.currency, color=excluded.color,
      closingDay=excluded.closingDay, dueDay=excluded.dueDay
  `;

  for (const a of accounts) {
    const isCard = a.type === 'tarjeta';
    await db.execute(query, [
      a.id,
      a.name,
      a.type,
      a.balance,
      a.currency ?? 'ARS',
      a.color,
      isCard ? normalizeBillingDay(a.closingDay) : null,
      isCard ? normalizeBillingDay(a.dueDay) : null,
      a.createdAt,
    ]);
  }

  await deleteRemovedRows(db, 'accounts', 'id', accounts.map((a) => a.id));
  await writeAccountFavoriteIds(db, accounts);
}

export function saveAccounts(accounts: Account[]): Promise<SqliteSaveResult> {
  return enqueueSqliteSave(() => writeAccountsDirect(accounts));
}

export async function loadTransactions(): Promise<Transaction[]> {
  try {
    const db = await getDb();
    const rows = await withSqliteRetry(() =>
      db.select<Record<string, unknown>[]>('SELECT * FROM transactions ORDER BY date DESC'),
    );
    return rows.map(normalizeTransaction).filter((t): t is Transaction => t !== null);
  } catch {
    return [];
  }
}

async function writeTransactionsDirect(transactions: Transaction[]) {
  const db = await getDb();

  const query = `
    INSERT INTO transactions (id, accountId, destinationAccountId, type, amount, date, category, notes, linkedItemId, recurringExpenseId, createdAt) 
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
    ON CONFLICT(id) DO UPDATE SET
      accountId=excluded.accountId, destinationAccountId=excluded.destinationAccountId, 
      type=excluded.type, amount=excluded.amount, date=excluded.date, 
      category=excluded.category, notes=excluded.notes, linkedItemId=excluded.linkedItemId,
      recurringExpenseId=excluded.recurringExpenseId, createdAt=excluded.createdAt
  `;

  for (const t of transactions) {
    await db.execute(query, [
      t.id,
      t.accountId,
      t.destinationAccountId ?? null,
      t.type,
      t.amount,
      t.date,
      t.category,
      encodeTransactionNotes(t.notes ?? '', t.destinationAmount, t.exchangeRate),
      t.linkedItemId ?? null,
      t.recurringExpenseId ?? null,
      t.createdAt ?? t.date,
    ]);
  }

  await deleteRemovedRows(db, 'transactions', 'id', transactions.map((t) => t.id));
}

export function saveTransactions(transactions: Transaction[]): Promise<SqliteSaveResult> {
  return enqueueSqliteSave(() => writeTransactionsDirect(transactions));
}

export async function loadSavingsGoals(): Promise<SavingsGoal[]> {
  try {
    const db = await getDb();
    const rows = await withSqliteRetry(() =>
      db.select<Record<string, unknown>[]>('SELECT * FROM savings_goals ORDER BY createdAt DESC'),
    );
    return rows.map(normalizeSavingsGoal).filter((g): g is SavingsGoal => g !== null);
  } catch {
    return [];
  }
}

async function writeSavingsGoalsDirect(goals: SavingsGoal[]) {
  const db = await getDb();

  const query = `
    INSERT INTO savings_goals (id, name, targetAmount, currentAmount, currency, notes, deadline, color, createdAt)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
    ON CONFLICT(id) DO UPDATE SET
      name=excluded.name, targetAmount=excluded.targetAmount,
      currentAmount=excluded.currentAmount, currency=excluded.currency,
      notes=excluded.notes, deadline=excluded.deadline, color=excluded.color
  `;

  for (const g of goals) {
    await db.execute(query, [
      g.id,
      g.name,
      g.targetAmount,
      g.currentAmount,
      g.currency ?? 'ARS',
      g.notes ?? '',
      g.deadline ?? null,
      g.color,
      g.createdAt,
    ]);
  }

  await deleteRemovedRows(db, 'savings_goals', 'id', goals.map((g) => g.id));
}

export function saveSavingsGoals(goals: SavingsGoal[]): Promise<SqliteSaveResult> {
  return enqueueSqliteSave(() => writeSavingsGoalsDirect(goals));
}

export async function loadDebts(): Promise<Debt[]> {
  try {
    const db = await getDb();
    const rows = await withSqliteRetry(() =>
      db.select<Record<string, unknown>[]>('SELECT * FROM debts ORDER BY createdAt DESC'),
    );
    return rows.map(normalizeDebt).filter((d): d is Debt => d !== null);
  } catch {
    return [];
  }
}

async function writeDebtsDirect(debts: Debt[]) {
  const db = await getDb();

  const query = `
    INSERT INTO debts (id, title, creditor, totalAmount, paidAmount, currency, dueDate, priority, notes, createdAt)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    ON CONFLICT(id) DO UPDATE SET
      title=excluded.title, creditor=excluded.creditor,
      totalAmount=excluded.totalAmount, paidAmount=excluded.paidAmount,
      currency=excluded.currency, dueDate=excluded.dueDate,
      priority=excluded.priority, notes=excluded.notes
  `;

  for (const d of debts) {
    await db.execute(query, [
      d.id,
      d.title,
      d.creditor,
      d.totalAmount,
      d.paidAmount,
      d.currency ?? 'ARS',
      d.dueDate ?? null,
      d.priority,
      d.notes,
      d.createdAt,
    ]);
  }

  await deleteRemovedRows(db, 'debts', 'id', debts.map((d) => d.id));
}

export function saveDebts(debts: Debt[]): Promise<SqliteSaveResult> {
  return enqueueSqliteSave(() => writeDebtsDirect(debts));
}

export async function loadRecurringExpenses(): Promise<RecurringExpense[]> {
  try {
    const db = await getDb();
    const rows = await withSqliteRetry(() =>
      db.select<Record<string, unknown>[]>(
        'SELECT * FROM recurring_expenses ORDER BY dueDay ASC',
      ),
    );
    return rows
      .map(normalizeRecurringExpense)
      .filter((e): e is RecurringExpense => e !== null);
  } catch {
    return [];
  }
}

async function writeRecurringExpensesDirect(expenses: RecurringExpense[]) {
  const db = await getDb();

  const query = `
    INSERT INTO recurring_expenses (id, name, category, amount, currency, taxPercent, dueDay, frequency, accountId, active, lastPaidMonth, notes, createdAt)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
    ON CONFLICT(id) DO UPDATE SET
      name=excluded.name, category=excluded.category, amount=excluded.amount,
      currency=excluded.currency, taxPercent=excluded.taxPercent,
      dueDay=excluded.dueDay, frequency=excluded.frequency, accountId=excluded.accountId,
      active=excluded.active, lastPaidMonth=excluded.lastPaidMonth, notes=excluded.notes
  `;

  for (const e of expenses) {
    await db.execute(query, [
      e.id,
      e.name,
      e.category,
      e.amount,
      e.currency ?? 'ARS',
      e.taxPercent ?? 0,
      e.dueDay,
      e.frequency,
      e.accountId ?? null,
      e.active ? 1 : 0,
      e.lastPaidMonth ?? null,
      e.notes,
      e.createdAt,
    ]);
  }

  await deleteRemovedRows(db, 'recurring_expenses', 'id', expenses.map((e) => e.id));
}

export function saveRecurringExpenses(expenses: RecurringExpense[]): Promise<SqliteSaveResult> {
  return enqueueSqliteSave(() => writeRecurringExpensesDirect(expenses));
}

// Despensa y tickets de compra viven en localStorage (`depa.grocery.v1`, en
// `LifestyleModulesProvider`) y viajan por backup/import. No se duplican en SQLite.
export function saveAllState(data: {
  items: Item[];
  categories: string[];
  accounts: Account[];
  savingsGoals: SavingsGoal[];
  transactions: Transaction[];
  recurringExpenses: RecurringExpense[];
  debts: Debt[];
}): Promise<SqliteSaveResult> {
  return enqueueSqliteSave(async () => {
    await writeItemsDirect(data.items);
    await writeCategoriesDirect(data.categories);
    await writeAccountsDirect(data.accounts);
    await writeSavingsGoalsDirect(data.savingsGoals);
    await writeRecurringExpensesDirect(data.recurringExpenses);
    await writeDebtsDirect(data.debts);
    await writeTransactionsDirect(data.transactions);
  });
}
