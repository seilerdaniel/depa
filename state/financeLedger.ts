import type { Account, Transaction } from '@/lib/types';
import { roundMoney } from '@/lib/utils';

const adjustBalance = (accounts: Account[], id: string, delta: number): Account[] =>
  accounts.map((acc) =>
    acc.id === id ? { ...acc, balance: roundMoney(acc.balance + delta) } : acc,
  );

export const transferCreditAmount = (t: Transaction): number =>
  typeof t.destinationAmount === 'number' &&
    Number.isFinite(t.destinationAmount) &&
    t.destinationAmount > 0
    ? t.destinationAmount
    : t.amount;

export const applyToBalances = (accounts: Account[], t: Transaction): Account[] => {
  if (t.type === 'ingreso') return adjustBalance(accounts, t.accountId, t.amount);
  if (t.type === 'gasto') return adjustBalance(accounts, t.accountId, -t.amount);

  let next = adjustBalance(accounts, t.accountId, -t.amount);
  if (t.destinationAccountId) {
    next = adjustBalance(next, t.destinationAccountId, transferCreditAmount(t));
  }
  return next;
};

export const revertFromBalances = (accounts: Account[], t: Transaction): Account[] => {
  if (t.type === 'ingreso') return adjustBalance(accounts, t.accountId, -t.amount);
  if (t.type === 'gasto') return adjustBalance(accounts, t.accountId, t.amount);

  let next = adjustBalance(accounts, t.accountId, t.amount);
  if (t.destinationAccountId) {
    next = adjustBalance(next, t.destinationAccountId, -transferCreditAmount(t));
  }
  return next;
};

export const applyTransactionBatchToBalances = (
  accounts: Account[],
  transactions: Transaction[],
): Account[] => {
  if (transactions.length === 0) return accounts;

  const deltas = new Map<string, number>();
  const bump = (id: string, delta: number) =>
    deltas.set(id, roundMoney((deltas.get(id) ?? 0) + delta));

  for (const transaction of transactions) {
    if (transaction.type === 'ingreso') {
      bump(transaction.accountId, transaction.amount);
    } else if (transaction.type === 'gasto') {
      bump(transaction.accountId, -transaction.amount);
    } else {
      bump(transaction.accountId, -transaction.amount);
      if (transaction.destinationAccountId) {
        bump(transaction.destinationAccountId, transferCreditAmount(transaction));
      }
    }
  }

  return accounts.map((account) => {
    const delta = deltas.get(account.id);
    return delta ? { ...account, balance: roundMoney(account.balance + delta) } : account;
  });
};
