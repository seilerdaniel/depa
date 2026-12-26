'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { convertCurrency, moneyWithCurrency, parsePrice, sortAccountsByFavorite } from '@/lib/utils';
import type { Account, SavingsGoal } from '@/lib/types';
import { Icon } from '../Icon';

const INPUT_CLASS =
  'w-full min-h-[44px] rounded-xl border border-line-strong bg-surface px-3 text-[0.95rem] text-ink placeholder:text-muted transition-colors focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/20';

const LABEL_CLASS = 'text-[0.68rem] font-bold uppercase tracking-wider text-muted';

type MovementMode = 'deposit' | 'withdraw';

export function SavingsGoalContributionModal({
  goal,
  accounts,
  usdRate,
  onClose,
  onConfirm,
}: {
  goal: SavingsGoal;
  accounts: Account[];
  usdRate?: number | null;
  onClose: () => void;
  onConfirm: (signedAmount: number, accountId: string | null) => boolean;
}) {
  const goalCurrency = goal.currency ?? 'ARS';
  const [mode, setMode] = useState<MovementMode>('deposit');
  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState('');
  const [error, setError] = useState('');

  const parsedAmount = parsePrice(amount);
  const validAmount = Number.isFinite(parsedAmount) && parsedAmount > 0;
  const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);

  const selectedAccount = useMemo(
    () => accounts.find((account) => account.id === accountId) ?? null,
    [accounts, accountId],
  );

  const accountEffect = useMemo(() => {
    if (!selectedAccount || !validAmount) return null;
    const accountCurrency = selectedAccount.currency ?? 'ARS';
    return {
      currency: accountCurrency,
      amount: convertCurrency(
        parsedAmount,
        goalCurrency,
        accountCurrency,
        usdRate ?? undefined,
      ),
    };
  }, [selectedAccount, validAmount, parsedAmount, goalCurrency, usdRate]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');

    if (!validAmount) {
      setError('Ingresá un monto mayor a 0.');
      return;
    }

    if (mode === 'withdraw' && parsedAmount > goal.currentAmount) {
      setError(
        `El retiro no puede superar el monto actual (${moneyWithCurrency(
          goal.currentAmount,
          goalCurrency,
        )}).`,
      );
      return;
    }

    const ok = onConfirm(
      mode === 'withdraw' ? -parsedAmount : parsedAmount,
      accountId || null,
    );
    if (!ok) {
      setError('No se pudo registrar el movimiento. Verificá el monto y la cuenta.');
      return;
    }

    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`Aportar o retirar de ${goal.name}`}
        className="w-full max-w-md rounded-3xl border border-line bg-surface p-5 shadow-2xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-ink">Aportar / Retirar</h3>
            <p className="mt-0.5 text-xs text-muted">{goal.name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar aporte o retiro"
            className="grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-full border border-line bg-surface-2 text-muted hover:text-ink"
          >
            <Icon name="cancel" size={15} />
          </button>
        </div>

        <div className="mt-4 rounded-2xl border border-line bg-surface-2/40 px-3.5 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className={LABEL_CLASS}>Monto actual</p>
              <p className="mt-0.5 text-sm font-bold tabular-nums text-ink">
                {moneyWithCurrency(goal.currentAmount, goalCurrency)}
              </p>
            </div>
            <div className="text-right">
              <p className={LABEL_CLASS}>Objetivo</p>
              <p className="mt-0.5 text-sm font-bold tabular-nums text-ink">
                {moneyWithCurrency(goal.targetAmount, goalCurrency)}
              </p>
            </div>
          </div>
          <p className="mt-2 text-[0.68rem] text-muted">
            {remaining > 0
              ? `Faltan ${moneyWithCurrency(remaining, goalCurrency)} para completar la meta.`
              : 'Meta completada: podés retirar o seguir sumando.'}
          </p>
        </div>

        <div className="mt-4 grid gap-3.5">
          <div className="grid grid-cols-2 gap-2 rounded-xl border border-line bg-surface p-1">
            <button
              type="button"
              onClick={() => {
                setMode('deposit');
                setError('');
              }}
              className={`min-h-[38px] cursor-pointer rounded-lg text-xs font-bold transition-colors ${
                mode === 'deposit'
                  ? 'bg-surface-2 text-ink shadow-sm'
                  : 'text-muted hover:text-ink'
              }`}
            >
              Aportar
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('withdraw');
                setError('');
              }}
              disabled={goal.currentAmount <= 0}
              className={`min-h-[38px] cursor-pointer rounded-lg text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                mode === 'withdraw'
                  ? 'bg-surface-2 text-ink shadow-sm'
                  : 'text-muted hover:text-ink'
              }`}
            >
              Retirar
            </button>
          </div>

          <div className="grid gap-1">
            <label htmlFor="goal-contribution-amount" className={LABEL_CLASS}>
              Monto ({goalCurrency})
            </label>
            <input
              id="goal-contribution-amount"
              type="text"
              inputMode="decimal"
              autoFocus
              value={amount}
              onChange={(event) => {
                setAmount(event.target.value);
                setError('');
              }}
              placeholder="0"
              className={INPUT_CLASS}
            />
          </div>

          <div className="grid gap-1">
            <label htmlFor="goal-contribution-account" className={LABEL_CLASS}>
              Cuenta vinculada (opcional)
            </label>
            <select
              id="goal-contribution-account"
              value={accountId}
              onChange={(event) => {
                setAccountId(event.target.value);
                setError('');
              }}
              disabled={accounts.length === 0}
              className={`${INPUT_CLASS} cursor-pointer appearance-none disabled:cursor-not-allowed disabled:opacity-50`}
            >
              <option value="">Sin vincular · solo actualizar la meta</option>
              {sortAccountsByFavorite(accounts).map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name} · {account.currency ?? 'ARS'} ·{' '}
                  {moneyWithCurrency(account.balance, account.currency ?? 'ARS')}
                </option>
              ))}
            </select>
            <p className="text-[0.68rem] text-muted">
              {accounts.length === 0
                ? 'No hay cuentas cargadas: el movimiento solo actualiza la meta.'
                : mode === 'deposit'
                  ? 'Si elegís una cuenta, se registra un gasto y se descuenta de su saldo.'
                  : 'Si elegís una cuenta, se registra un ingreso y se suma a su saldo.'}
            </p>
          </div>

          {selectedAccount && accountEffect && (
            <p className="rounded-xl border border-line bg-surface-2/50 px-3 py-2 text-xs font-semibold text-ink">
              {mode === 'deposit' ? 'Se debitarán' : 'Se acreditarán'}{' '}
              {moneyWithCurrency(accountEffect.amount, accountEffect.currency)} en{' '}
              {selectedAccount.name}
              {accountEffect.currency !== goalCurrency && (
                <span className="font-normal text-muted">
                  {' '}
                  (equivalente a {moneyWithCurrency(parsedAmount, goalCurrency)})
                </span>
              )}
              .
            </p>
          )}

          {error && (
            <p
              role="alert"
              className="rounded-xl bg-danger-soft px-3 py-2.5 text-sm font-medium text-danger"
            >
              {error}
            </p>
          )}
        </div>

        <div className="mt-5 flex justify-end gap-2 border-t border-line pt-4">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] cursor-pointer rounded-xl px-4 text-sm font-semibold text-muted transition-colors hover:bg-surface-3 hover:text-ink"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl bg-accent px-5 text-sm font-bold text-accent-on shadow-sm transition-colors hover:bg-accent-ink"
          >
            <Icon name="check" size={16} />
            {mode === 'deposit' ? 'Registrar aporte' : 'Registrar retiro'}
          </button>
        </div>
      </form>
    </div>
  );
}
