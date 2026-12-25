import type { Account, Currency, Transaction } from '@/lib/types';
import { convertCurrency, createId, normalizeLabel, normalizeUsdRate } from '@/lib/utils';

export interface TransactionSourceLike {
  currency?: Currency;
  taxPercent?: number;
}

export interface DraftBuildContext {
  accounts: Account[];
  usdRate?: number | null;
}

interface DraftBuildOptions {
  now?: number;
  idFactory?: () => string;
}

const resolveTransferFields = (
  draft: Omit<Transaction, 'id'>,
  accountCurrency: Currency,
  amount: number,
  accounts: Account[],
  usdRate?: number | null,
): Pick<Transaction, 'destinationAccountId' | 'destinationAmount' | 'exchangeRate'> | null => {
  if (draft.type !== 'transferencia') {
    return {
      destinationAccountId: null,
      destinationAmount: null,
      exchangeRate: null,
    };
  }

  if (!draft.destinationAccountId) return null;
  if (draft.destinationAccountId === draft.accountId) return null;

  const destination = accounts.find((a) => a.id === draft.destinationAccountId);
  if (!destination) return null;

  const destinationCurrency = destination.currency ?? 'ARS';
  if (destinationCurrency === accountCurrency) {
    return {
      destinationAccountId: draft.destinationAccountId,
      destinationAmount: null,
      exchangeRate: null,
    };
  }

  const rawRate = Number(draft.exchangeRate);
  const exchangeRate =
    Number.isFinite(rawRate) && rawRate > 0
      ? Math.round(rawRate * 1e6) / 1e6
      : normalizeUsdRate(usdRate);
  const destinationAmount = convertCurrency(
    amount,
    accountCurrency,
    destinationCurrency,
    exchangeRate,
  );
  if (!Number.isFinite(destinationAmount) || destinationAmount <= 0) return null;

  return {
    destinationAccountId: draft.destinationAccountId,
    destinationAmount,
    exchangeRate,
  };
};

export function buildTransactionFromDraft(
  draft: Omit<Transaction, 'id'>,
  source: TransactionSourceLike | undefined,
  { accounts, usdRate }: DraftBuildContext,
  { now = Date.now(), idFactory = createId }: DraftBuildOptions = {},
): Transaction | null {
  const account = accounts.find((a) => a.id === draft.accountId);
  if (!account) return null;

  const accountCurrency = account.currency ?? 'ARS';
  const amount = convertCurrency(
    Number(draft.amount),
    source?.currency ?? accountCurrency,
    accountCurrency,
    usdRate ?? undefined,
    source?.taxPercent ?? 0,
  );
  if (!Number.isFinite(amount) || amount <= 0) return null;

  const transferFields = resolveTransferFields(
    draft,
    accountCurrency,
    amount,
    accounts,
    usdRate,
  );
  if (!transferFields) return null;

  return {
    id: idFactory(),
    accountId: draft.accountId,
    ...transferFields,
    type: draft.type,
    amount,
    date: typeof draft.date === 'number' && Number.isFinite(draft.date) ? draft.date : now,
    category: normalizeLabel(draft.category, 40),
    notes: normalizeLabel(draft.notes, 250),
    linkedItemId: draft.linkedItemId ?? null,
    recurringExpenseId: draft.recurringExpenseId ?? null,
    createdAt: now,
  };
}

export function buildTransactionsBatch(
  drafts: Array<Omit<Transaction, 'id'>>,
  source: TransactionSourceLike | undefined,
  { accounts, usdRate }: DraftBuildContext,
  { now = Date.now(), idFactory = createId }: DraftBuildOptions = {},
): Transaction[] {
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
      usdRate ?? undefined,
      source?.taxPercent ?? 0,
    );
    if (!Number.isFinite(amount) || amount <= 0) continue;

    if (draft.type !== 'ingreso' && draft.type !== 'gasto' && draft.type !== 'transferencia') {
      continue;
    }

    const transferFields = resolveTransferFields(
      draft,
      accountCurrency,
      amount,
      accounts,
      usdRate,
    );
    if (!transferFields) continue;

    valid.push({
      id: idFactory(),
      accountId: draft.accountId,
      ...transferFields,
      type: draft.type,
      amount,
      date: typeof draft.date === 'number' && Number.isFinite(draft.date) ? draft.date : now,
      category: normalizeLabel(draft.category, 40) || 'Otros',
      notes: normalizeLabel(draft.notes, 250),
      linkedItemId: draft.linkedItemId ?? null,
      recurringExpenseId: draft.recurringExpenseId ?? null,
      createdAt: now,
    });
  }

  return valid;
}
