import {
  deleteSqliteOrphans,
  enqueueSqliteSave,
  enqueueSqliteWrite,
  getDb,
  isSqliteRetryableError,
  isSqliteRuntimeAvailable,
  isSqliteUnavailableError,
  restoreSqliteState,
  snapshotSqliteState,
  withSqliteRetry,
  type SqliteSaveResult,
  type SqliteStateSnapshot,
} from './sqlite';
import {
  STORAGE_KEYS,
  CATEGORY_MAX_LENGTH,
  DEFAULT_PREFS,
  DEFAULT_ITEM_FIELDS,
  STATUS_FILTERS,
  SORT_MODES,
  VIEW_MODES,
} from './config';
import {
  normalizeItem,
  normalizeAccount,
  normalizeCategoryNames,
  normalizeBillingDay,
  normalizeTransaction,
  encodeTransactionNotes,
  normalizeSavingsGoal,
  normalizeRecurringExpense,
  normalizeDebt,
  cleanFilterValue,
} from './utils';
import {
  assertStorageLoadSucceeded,
  clearStorageLoadFailure,
  getStorageLoadFailures,
  hasStorageLoadFailure,
  isStorageLoadGuardError,
  recordStorageLoadFailure,
  resetStorageLoadFailures,
  StorageLoadGuardError,
  type StorageDomain,
} from './storageHealth';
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

export {
  getStorageLoadFailures,
  hasStorageLoadFailure,
  isStorageLoadGuardError,
  resetStorageLoadFailures,
  StorageLoadGuardError,
};
export type { StorageDomain };

export type CoreSaveErrorCode =
  | 'SQLITE_UNAVAILABLE'
  | 'WEB_STORAGE_UNAVAILABLE'
  | 'LOAD_FAILED'
  | 'WRITE_FAILED'
  | 'ROLLBACK_FAILED';

export interface CoreSaveResult extends SqliteSaveResult {
  backend?: 'sqlite' | 'localStorage' | 'none';
  failedTable?: string;
  rolledBack?: boolean;
  rollbackError?: unknown;
  code?: CoreSaveErrorCode;
  message?: string;
}

const CORE_TABLES = [
  'items',
  'categories',
  'accounts',
  'transactions',
  'savings_goals',
  'recurring_expenses',
  'debts',
] as const;

const ACCOUNT_FAVORITES_PREF_KEY = 'account_favorites';

interface WebCoreSnapshot {
  version: 1;
  items: Item[];
  categories: string[];
  accounts: Account[];
  transactions: Transaction[];
  savingsGoals: SavingsGoal[];
  recurringExpenses: RecurringExpense[];
  debts: Debt[];
}

function emptyWebCoreSnapshot(): WebCoreSnapshot {
  return {
    version: 1,
    items: [],
    categories: [],
    accounts: [],
    transactions: [],
    savingsGoals: [],
    recurringExpenses: [],
    debts: [],
  };
}

function getLocalStorageSafely(): Storage | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

function safeLocalGet(key: string): string | null {
  const storage = getLocalStorageSafely();
  if (!storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function safeLocalSet(key: string, value: string): boolean {
  const storage = getLocalStorageSafely();
  if (!storage) return false;
  try {
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function safeLocalRemove(key: string): void {
  const storage = getLocalStorageSafely();
  if (!storage) return;
  try {
    storage.removeItem(key);
  } catch {
    // Sin localStorage disponible.
  }
}

function readWebCoreSnapshot():
  | { ok: true; snapshot: WebCoreSnapshot | null }
  | { ok: false; error: unknown } {
  const storage = getLocalStorageSafely();
  if (!storage) {
    return {
      ok: false,
      error: new Error('El almacenamiento local del navegador no está disponible.'),
    };
  }
  let raw: string | null;
  try {
    raw = storage.getItem(STORAGE_KEYS.STATE);
  } catch (error) {
    return { ok: false, error };
  }
  if (!raw) return { ok: true, snapshot: null };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('El estado guardado en el navegador está dañado.');
    }
    return { ok: true, snapshot: parsed as WebCoreSnapshot };
  } catch (error) {
    return { ok: false, error };
  }
}

function loadWebCoreField<T>(
  field: keyof Omit<WebCoreSnapshot, 'version'>,
  domain: StorageDomain,
  normalize: (raw: unknown) => T[],
): T[] {
  const result = readWebCoreSnapshot();
  if (!result.ok) {
    recordStorageLoadFailure(domain, result.error);
    return [];
  }
  clearStorageLoadFailure(domain);
  const value = result.snapshot?.[field];
  return normalize(value);
}

function webWriteFailure(
  error: unknown,
  code: CoreSaveErrorCode = 'WEB_STORAGE_UNAVAILABLE',
  message?: string,
): CoreSaveResult {
  return {
    success: false,
    error,
    backend: 'localStorage',
    code,
    message:
      message ??
      (error instanceof Error
        ? error.message
        : 'No se pudo guardar en el navegador.'),
  };
}

function writeWebCoreSnapshot(
  updater: (snapshot: WebCoreSnapshot) => WebCoreSnapshot,
): CoreSaveResult {
  const current = readWebCoreSnapshot();
  if (!current.ok) {
    return webWriteFailure(current.error);
  }
  const next = updater(current.snapshot ?? emptyWebCoreSnapshot());
  const storage = getLocalStorageSafely();
  if (!storage) {
    return webWriteFailure(
      new Error('El almacenamiento local del navegador no está disponible.'),
    );
  }
  try {
    storage.setItem(STORAGE_KEYS.STATE, JSON.stringify({ ...next, version: 1 }));
    return { success: true, backend: 'localStorage' };
  } catch (error) {
    return webWriteFailure(error);
  }
}

function ensureCoreLoadsSucceeded(
  backend: 'sqlite' | 'localStorage',
): CoreSaveResult | null {
  for (const domain of CORE_TABLES) {
    if (hasStorageLoadFailure(domain)) {
      const error = new StorageLoadGuardError(domain);
      return {
        success: false,
        error,
        backend,
        failedTable: domain,
        code: 'LOAD_FAILED',
        message: error.message,
      };
    }
  }
  return null;
}

function saveWebCoreField<K extends keyof Omit<WebCoreSnapshot, 'version'>>(
  field: K,
  value: WebCoreSnapshot[K],
): CoreSaveResult {
  const blocked = ensureCoreLoadsSucceeded('localStorage');
  if (blocked) return blocked;
  return writeWebCoreSnapshot((snapshot) => ({ ...snapshot, [field]: value }));
}

function defaultPrefs(): Prefs {
  return { ...DEFAULT_PREFS, itemFields: { ...DEFAULT_ITEM_FIELDS } };
}

function parsePrefsRaw(
  raw: string | null,
  onInvalid?: (error: unknown) => void,
): Prefs {
  if (!raw) return defaultPrefs();

  try {
    const parsedUnknown: unknown = JSON.parse(raw);
    if (
      !parsedUnknown ||
      typeof parsedUnknown !== 'object' ||
      Array.isArray(parsedUnknown)
    ) {
      throw new Error('Las preferencias guardadas tienen un formato inválido.');
    }
    const parsed = parsedUnknown as Partial<Prefs> & {
      categoryFilter?: unknown;
    };
    return {
      ...DEFAULT_PREFS,
      ...parsed,
      status:
        typeof parsed.status === 'string' &&
        STATUS_FILTERS.has(parsed.status as StatusFilter)
          ? (parsed.status as StatusFilter)
          : DEFAULT_PREFS.status,
      sort:
        typeof parsed.sort === 'string' &&
        SORT_MODES.has(parsed.sort as SortMode)
          ? (parsed.sort as SortMode)
          : DEFAULT_PREFS.sort,
      viewMode:
        typeof parsed.viewMode === 'string' &&
        VIEW_MODES.has(parsed.viewMode as ViewMode)
          ? (parsed.viewMode as ViewMode)
          : DEFAULT_PREFS.viewMode,
      category: cleanFilterValue(parsed.category ?? parsed.categoryFilter),
      budget:
        typeof parsed.budget === 'number' &&
        Number.isFinite(parsed.budget) &&
        parsed.budget > 0
          ? parsed.budget
          : null,
      itemFields: {
        ...DEFAULT_ITEM_FIELDS,
        ...(parsed.itemFields ?? {}),
      },
    };
  } catch (error) {
    onInvalid?.(error);
    return defaultPrefs();
  }
}

export async function loadPrefs(): Promise<Prefs> {
  if (!isSqliteRuntimeAvailable()) {
    const storage = getLocalStorageSafely();
    if (!storage) {
      recordStorageLoadFailure(
        'prefs',
        new Error('El almacenamiento local del navegador no está disponible.'),
      );
      return defaultPrefs();
    }
    try {
      const raw = storage.getItem(STORAGE_KEYS.PREFS);
      clearStorageLoadFailure('prefs');
      return parsePrefsRaw(raw, (error) =>
        recordStorageLoadFailure('prefs', error),
      );
    } catch (error) {
      recordStorageLoadFailure('prefs', error);
      return defaultPrefs();
    }
  }

  try {
    const db = await getDb();
    const rows = await withSqliteRetry(() =>
      db.select<{ value: string }[]>(
        'SELECT value FROM app_prefs WHERE key = $1',
        ['main'],
      ),
    );

    let raw: string | null = rows[0]?.value ?? null;

    if (!raw) {
      raw = safeLocalGet(STORAGE_KEYS.PREFS);
      if (raw) {
        const migrated = await enqueueSqliteSave(() =>
          db
            .execute(
              'INSERT INTO app_prefs (key, value) VALUES ($1, $2) ON CONFLICT(key) DO UPDATE SET value=excluded.value',
              ['main', raw],
            )
            .then(() => undefined),
        );
        if (!migrated.success) {
          console.warn(
            'No se pudieron migrar las preferencias a SQLite',
            migrated.error,
          );
        }
      }
    }

    clearStorageLoadFailure('prefs');
    return parsePrefsRaw(raw, (error) =>
      recordStorageLoadFailure('prefs', error),
    );
  } catch (error) {
    recordStorageLoadFailure('prefs', error);
    const fallbackRaw = safeLocalGet(STORAGE_KEYS.PREFS);
    return parsePrefsRaw(fallbackRaw);
  }
}

export async function savePrefs(prefs: Prefs): Promise<CoreSaveResult> {
  if (hasStorageLoadFailure('prefs')) {
    const error = new StorageLoadGuardError('prefs');
    return {
      success: false,
      error,
      backend: isSqliteRuntimeAvailable() ? 'sqlite' : 'localStorage',
      code: 'LOAD_FAILED',
      message: error.message,
    };
  }
  const serialized = JSON.stringify(prefs);
  const mirrored = safeLocalSet(STORAGE_KEYS.PREFS, serialized);

  if (!isSqliteRuntimeAvailable()) {
    if (!mirrored) {
      return webWriteFailure(
        new Error('No se pudieron guardar las preferencias en el navegador.'),
      );
    }
    return { success: true, backend: 'localStorage' };
  }

  try {
    const result = await enqueueSqliteSave(async () => {
      const db = await getDb();
      await db.execute(
        'INSERT INTO app_prefs (key, value) VALUES ($1, $2) ON CONFLICT(key) DO UPDATE SET value=excluded.value',
        ['main', serialized],
      );
    });
    if (!result.success) {
      console.warn('Error guardando prefs en SQLite', result.error);
      return { ...result, backend: 'sqlite', code: 'WRITE_FAILED' };
    }
    return { success: true, backend: 'sqlite' };
  } catch (error) {
    console.warn('Error guardando prefs en SQLite', error);
    return {
      success: false,
      error,
      backend: 'sqlite',
      code: isSqliteUnavailableError(error)
        ? 'SQLITE_UNAVAILABLE'
        : 'WRITE_FAILED',
    };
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
  if (!isSqliteRuntimeAvailable()) {
    return loadWebCoreField('items', 'items', (raw) =>
      Array.isArray(raw)
        ? raw.map(normalizeItem).filter((i): i is Item => i !== null)
        : [],
    );
  }
  try {
    const db = await getDb();
    const rows = await withSqliteRetry(() =>
      db.select<Record<string, unknown>[]>(
        'SELECT * FROM items ORDER BY createdAt DESC',
      ),
    );

    const items = rows
      .map((r) => {
        try {
          const parsedOptionsRaw = safeParseJson(r.options);
          let parsedOptions: unknown = [];
          let selectedOptionId: string | null = null;

          if (Array.isArray(parsedOptionsRaw)) {
            parsedOptions = parsedOptionsRaw;
          } else if (
            parsedOptionsRaw &&
            typeof parsedOptionsRaw === 'object'
          ) {
            parsedOptions = (parsedOptionsRaw as { list?: unknown }).list ?? [];
            selectedOptionId =
              (parsedOptionsRaw as { selectedId?: string | null }).selectedId ??
              null;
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
    clearStorageLoadFailure('items');
    return items;
  } catch (e) {
    recordStorageLoadFailure('items', e);
    console.error('Error al cargar items', e);
    return [];
  }
}

export async function writeItemsDirect(items: Item[]) {
  assertStorageLoadSucceeded('items');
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
    const hasOptions =
      (i.options && i.options.length > 0) || Boolean(i.selectedOptionId);
    const serializedOptions = hasOptions
      ? JSON.stringify({
          list: i.options ?? [],
          selectedId: i.selectedOptionId ?? null,
        })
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

  await deleteRemovedRows(
    db,
    'items',
    'id',
    items.map((i) => i.id),
  );
}

export function saveItems(items: Item[]): Promise<CoreSaveResult> {
  if (!isSqliteRuntimeAvailable()) {
    return Promise.resolve(saveWebCoreField('items', items));
  }
  return enqueueSqliteSave(() => writeItemsDirect(items));
}

export async function loadCategories(): Promise<string[]> {
  if (!isSqliteRuntimeAvailable()) {
    return loadWebCoreField('categories', 'categories', (raw) =>
      normalizeCategoryNames(raw, CATEGORY_MAX_LENGTH),
    );
  }
  try {
    const db = await getDb();
    const rows = await withSqliteRetry(() =>
      db.select<{ name: string }[]>('SELECT name FROM categories'),
    );
    clearStorageLoadFailure('categories');
    return rows.map((r) => r.name);
  } catch (error) {
    recordStorageLoadFailure('categories', error);
    console.error('Error al cargar categorías', error);
    return [];
  }
}

async function writeCategoriesDirect(categories: string[]) {
  assertStorageLoadSucceeded('categories');
  const db = await getDb();

  for (const c of categories) {
    await db.execute(
      'INSERT INTO categories (name) VALUES ($1) ON CONFLICT(name) DO NOTHING',
      [c],
    );
  }

  await deleteRemovedRows(db, 'categories', 'name', categories);
}

export function saveCategories(categories: string[]): Promise<CoreSaveResult> {
  if (!isSqliteRuntimeAvailable()) {
    return Promise.resolve(saveWebCoreField('categories', categories));
  }
  return enqueueSqliteSave(() => writeCategoriesDirect(categories));
}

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
      return parseFavoriteIds(
        window.localStorage.getItem(STORAGE_KEYS.ACCOUNT_FAVORITES),
      );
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
    accounts
      .filter((account) => account.favorite === true)
      .map((account) => account.id),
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
  if (!isSqliteRuntimeAvailable()) {
    return loadWebCoreField('accounts', 'accounts', (raw) => {
      if (!Array.isArray(raw)) return [];
      const favorites = new Set(
        parseFavoriteIds(safeLocalGet(STORAGE_KEYS.ACCOUNT_FAVORITES)),
      );
      return raw
        .map(normalizeAccount)
        .filter((a): a is Account => a !== null)
        .map((account) =>
          favorites.has(account.id) && !account.favorite
            ? { ...account, favorite: true }
            : account,
        );
    });
  }
  try {
    const db = await getDb();
    const [rows, favoriteIds] = await Promise.all([
      withSqliteRetry(() =>
        db.select<Record<string, unknown>[]>('SELECT * FROM accounts'),
      ),
      loadAccountFavoriteIds(db),
    ]);
    const favorites = new Set(favoriteIds);
    const accounts = rows
      .map(normalizeAccount)
      .filter((a): a is Account => a !== null)
      .map((account) =>
        favorites.has(account.id) && !account.favorite
          ? { ...account, favorite: true }
          : account,
      );
    clearStorageLoadFailure('accounts');
    return accounts;
  } catch (error) {
    recordStorageLoadFailure('accounts', error);
    console.error('Error al cargar cuentas', error);
    return [];
  }
}

async function writeAccountsDirect(accounts: Account[]) {
  assertStorageLoadSucceeded('accounts');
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

  await deleteRemovedRows(
    db,
    'accounts',
    'id',
    accounts.map((a) => a.id),
  );
  await writeAccountFavoriteIds(db, accounts);
}

export function saveAccounts(accounts: Account[]): Promise<CoreSaveResult> {
  if (!isSqliteRuntimeAvailable()) {
    safeLocalSet(
      STORAGE_KEYS.ACCOUNT_FAVORITES,
      JSON.stringify(
        accounts
          .filter((account) => account.favorite === true)
          .map((account) => account.id),
      ),
    );
    return Promise.resolve(saveWebCoreField('accounts', accounts));
  }
  return enqueueSqliteSave(() => writeAccountsDirect(accounts));
}

export async function loadTransactions(): Promise<Transaction[]> {
  if (!isSqliteRuntimeAvailable()) {
    return loadWebCoreField('transactions', 'transactions', (raw) =>
      Array.isArray(raw)
        ? raw
            .map(normalizeTransaction)
            .filter((t): t is Transaction => t !== null)
        : [],
    );
  }
  try {
    const db = await getDb();
    const rows = await withSqliteRetry(() =>
      db.select<Record<string, unknown>[]>(
        'SELECT * FROM transactions ORDER BY date DESC',
      ),
    );
    clearStorageLoadFailure('transactions');
    return rows
      .map(normalizeTransaction)
      .filter((t): t is Transaction => t !== null);
  } catch (error) {
    recordStorageLoadFailure('transactions', error);
    console.error('Error al cargar transacciones', error);
    return [];
  }
}

async function writeTransactionsDirect(transactions: Transaction[]) {
  assertStorageLoadSucceeded('transactions');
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

  await deleteRemovedRows(
    db,
    'transactions',
    'id',
    transactions.map((t) => t.id),
  );
}

export function saveTransactions(
  transactions: Transaction[],
): Promise<CoreSaveResult> {
  if (!isSqliteRuntimeAvailable()) {
    return Promise.resolve(saveWebCoreField('transactions', transactions));
  }
  return enqueueSqliteSave(() => writeTransactionsDirect(transactions));
}

export async function loadSavingsGoals(): Promise<SavingsGoal[]> {
  if (!isSqliteRuntimeAvailable()) {
    return loadWebCoreField('savingsGoals', 'savings_goals', (raw) =>
      Array.isArray(raw)
        ? raw
            .map(normalizeSavingsGoal)
            .filter((g): g is SavingsGoal => g !== null)
        : [],
    );
  }
  try {
    const db = await getDb();
    const rows = await withSqliteRetry(() =>
      db.select<Record<string, unknown>[]>(
        'SELECT * FROM savings_goals ORDER BY createdAt DESC',
      ),
    );
    clearStorageLoadFailure('savings_goals');
    return rows
      .map(normalizeSavingsGoal)
      .filter((g): g is SavingsGoal => g !== null);
  } catch (error) {
    recordStorageLoadFailure('savings_goals', error);
    console.error('Error al cargar metas de ahorro', error);
    return [];
  }
}

async function writeSavingsGoalsDirect(goals: SavingsGoal[]) {
  assertStorageLoadSucceeded('savings_goals');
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

  await deleteRemovedRows(
    db,
    'savings_goals',
    'id',
    goals.map((g) => g.id),
  );
}

export function saveSavingsGoals(goals: SavingsGoal[]): Promise<CoreSaveResult> {
  if (!isSqliteRuntimeAvailable()) {
    return Promise.resolve(saveWebCoreField('savingsGoals', goals));
  }
  return enqueueSqliteSave(() => writeSavingsGoalsDirect(goals));
}

export async function loadDebts(): Promise<Debt[]> {
  if (!isSqliteRuntimeAvailable()) {
    return loadWebCoreField('debts', 'debts', (raw) =>
      Array.isArray(raw)
        ? raw.map(normalizeDebt).filter((d): d is Debt => d !== null)
        : [],
    );
  }
  try {
    const db = await getDb();
    const rows = await withSqliteRetry(() =>
      db.select<Record<string, unknown>[]>(
        'SELECT * FROM debts ORDER BY createdAt DESC',
      ),
    );
    clearStorageLoadFailure('debts');
    return rows.map(normalizeDebt).filter((d): d is Debt => d !== null);
  } catch (error) {
    recordStorageLoadFailure('debts', error);
    console.error('Error al cargar deudas', error);
    return [];
  }
}

async function writeDebtsDirect(debts: Debt[]) {
  assertStorageLoadSucceeded('debts');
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

  await deleteRemovedRows(
    db,
    'debts',
    'id',
    debts.map((d) => d.id),
  );
}

export function saveDebts(debts: Debt[]): Promise<CoreSaveResult> {
  if (!isSqliteRuntimeAvailable()) {
    return Promise.resolve(saveWebCoreField('debts', debts));
  }
  return enqueueSqliteSave(() => writeDebtsDirect(debts));
}

export async function loadRecurringExpenses(): Promise<RecurringExpense[]> {
  if (!isSqliteRuntimeAvailable()) {
    return loadWebCoreField('recurringExpenses', 'recurring_expenses', (raw) =>
      Array.isArray(raw)
        ? raw
            .map(normalizeRecurringExpense)
            .filter((e): e is RecurringExpense => e !== null)
        : [],
    );
  }
  try {
    const db = await getDb();
    const rows = await withSqliteRetry(() =>
      db.select<Record<string, unknown>[]>(
        'SELECT * FROM recurring_expenses ORDER BY dueDay ASC',
      ),
    );
    clearStorageLoadFailure('recurring_expenses');
    return rows
      .map(normalizeRecurringExpense)
      .filter((e): e is RecurringExpense => e !== null);
  } catch (error) {
    recordStorageLoadFailure('recurring_expenses', error);
    console.error('Error al cargar gastos recurrentes', error);
    return [];
  }
}

async function writeRecurringExpensesDirect(expenses: RecurringExpense[]) {
  assertStorageLoadSucceeded('recurring_expenses');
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

  await deleteRemovedRows(
    db,
    'recurring_expenses',
    'id',
    expenses.map((e) => e.id),
  );
}

export function saveRecurringExpenses(
  expenses: RecurringExpense[],
): Promise<CoreSaveResult> {
  if (!isSqliteRuntimeAvailable()) {
    return Promise.resolve(saveWebCoreField('recurringExpenses', expenses));
  }
  return enqueueSqliteSave(() => writeRecurringExpensesDirect(expenses));
}

function describeSaveFailure(
  table: string,
  error: unknown,
  rolledBack: boolean,
  rollbackError: unknown,
): string {
  const reason =
    error instanceof Error
      ? error.message
      : String(error ?? 'error desconocido');
  if (rollbackError) {
    return `No se pudieron guardar los cambios (${table}): ${reason}. Tampoco se pudo restaurar el estado anterior; descargá un respaldo antes de reiniciar.`;
  }
  if (rolledBack) {
    return `No se pudieron guardar los cambios (${table}): ${reason}. Se restauró el estado anterior en la base local.`;
  }
  return `No se pudieron guardar los cambios (${table}): ${reason}.`;
}

function saveAllStateWeb(data: {
  items: Item[];
  categories: string[];
  accounts: Account[];
  savingsGoals: SavingsGoal[];
  transactions: Transaction[];
  recurringExpenses: RecurringExpense[];
  debts: Debt[];
}): CoreSaveResult {
  const blocked = ensureCoreLoadsSucceeded('localStorage');
  if (blocked) return blocked;
  return writeWebCoreSnapshot(() => ({
    version: 1,
    items: data.items,
    categories: data.categories,
    accounts: data.accounts,
    transactions: data.transactions,
    savingsGoals: data.savingsGoals,
    recurringExpenses: data.recurringExpenses,
    debts: data.debts,
  }));
}

// Despensa y tickets de compra viven en localStorage (`depa.grocery.v1`, en
// `LifestyleModulesProvider`) y viajan por backup/import. No se duplican en SQLite.
export async function saveAllState(data: {
  items: Item[];
  categories: string[];
  accounts: Account[];
  savingsGoals: SavingsGoal[];
  transactions: Transaction[];
  recurringExpenses: RecurringExpense[];
  debts: Debt[];
}): Promise<CoreSaveResult> {
  if (!isSqliteRuntimeAvailable()) {
    return saveAllStateWeb(data);
  }

  const blocked = ensureCoreLoadsSucceeded('sqlite');
  if (blocked) return blocked;

  try {
    return await enqueueSqliteWrite(async () => {
      const db = await getDb();
      const recheck = ensureCoreLoadsSucceeded('sqlite');
      if (recheck) return recheck;

      const prevFavoritesRaw = safeLocalGet(STORAGE_KEYS.ACCOUNT_FAVORITES);

      let snapshot: SqliteStateSnapshot;
      try {
        snapshot = await snapshotSqliteState(db, {
          tables: [...CORE_TABLES],
          prefKeys: [ACCOUNT_FAVORITES_PREF_KEY],
        });
      } catch (error) {
        if (isSqliteRetryableError(error)) throw error;
        return {
          success: false,
          error,
          backend: 'sqlite',
          code: 'WRITE_FAILED',
          message: `No se pudo preparar el guardado seguro: ${
            error instanceof Error ? error.message : String(error)
          }`,
        } satisfies CoreSaveResult;
      }

      let failedTable = 'items';
      try {
        await writeItemsDirect(data.items);
        failedTable = 'categories';
        await writeCategoriesDirect(data.categories);
        failedTable = 'accounts';
        await writeAccountsDirect(data.accounts);
        failedTable = 'savings_goals';
        await writeSavingsGoalsDirect(data.savingsGoals);
        failedTable = 'recurring_expenses';
        await writeRecurringExpensesDirect(data.recurringExpenses);
        failedTable = 'debts';
        await writeDebtsDirect(data.debts);
        failedTable = 'transactions';
        await writeTransactionsDirect(data.transactions);
        return { success: true, backend: 'sqlite' } satisfies CoreSaveResult;
      } catch (error) {
        let rollbackError: unknown = null;
        try {
          await restoreSqliteState(db, snapshot);
          if (prevFavoritesRaw === null) {
            safeLocalRemove(STORAGE_KEYS.ACCOUNT_FAVORITES);
          } else {
            safeLocalSet(STORAGE_KEYS.ACCOUNT_FAVORITES, prevFavoritesRaw);
          }
        } catch (restoreError) {
          rollbackError = restoreError;
        }

        // Si el error es reintentable (lock/busy) y pudimos restaurar, dejamos
        // que la cola reintente toda la operación desde cero.
        if (isSqliteRetryableError(error) && !rollbackError) {
          throw error;
        }

        const rolledBack = Boolean(snapshot) && !rollbackError;
        const code: CoreSaveErrorCode = rollbackError
          ? 'ROLLBACK_FAILED'
          : isStorageLoadGuardError(error)
            ? 'LOAD_FAILED'
            : 'WRITE_FAILED';
        return {
          success: false,
          error,
          backend: 'sqlite',
          failedTable,
          rolledBack,
          ...(rollbackError ? { rollbackError } : {}),
          code,
          message: describeSaveFailure(
            failedTable,
            error,
            rolledBack,
            rollbackError,
          ),
        } satisfies CoreSaveResult;
      }
    });
  } catch (error) {
    const code: CoreSaveErrorCode = isSqliteUnavailableError(error)
      ? 'SQLITE_UNAVAILABLE'
      : 'WRITE_FAILED';
    return {
      success: false,
      error,
      backend: 'sqlite',
      code,
      message:
        code === 'SQLITE_UNAVAILABLE'
          ? 'SQLite no está disponible en este entorno; los cambios no se guardaron en la base local.'
          : `No se pudieron guardar los cambios en la base local: ${
              error instanceof Error ? error.message : String(error)
            }`,
    };
  }
}