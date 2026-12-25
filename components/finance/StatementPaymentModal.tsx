'use client';

import type { SubmitEvent } from 'react';
import type { Account, CreditCardStatement } from '@/lib/types';
import { moneyWithCurrency } from '@/lib/utils';
import { Icon } from '../Icon';
import { INPUT_CLASS, LABEL_CLASS, shortDayFormatter } from './financeUi';

interface StatementPaymentModalProps {
  card: Account;
  analysis: CreditCardStatement;
  sources: Account[];
  sourceId: string;
  amount: string;
  error: string;
  onSourceChange: (id: string) => void;
  onAmountChange: (value: string) => void;
  onSubmit: (e: SubmitEvent<HTMLFormElement>) => void;
  onClose: () => void;
}

export function StatementPaymentModal({
  card,
  analysis,
  sources,
  sourceId,
  amount,
  error,
  onSourceChange,
  onAmountChange,
  onSubmit,
  onClose,
}: StatementPaymentModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-ink/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="statement-pay-title"
      onClick={onClose}
    >
      <form
        onSubmit={onSubmit}
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-md rounded-3xl border border-line bg-surface p-5 shadow-xl animate-in fade-in duration-200"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 id="statement-pay-title" className="text-base font-bold text-ink">
              Pagar resumen
            </h3>
            <p className="mt-0.5 text-xs text-muted">
              {card.name} ·{' '}
              {moneyWithCurrency(analysis.statementToPay, card.currency ?? 'ARS')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted transition-colors hover:bg-surface-2 hover:text-ink"
            aria-label="Cerrar"
          >
            <Icon name="cancel" size={16} />
          </button>
        </div>

        <div className="mt-4 grid gap-3">
          <div className="grid gap-1.5">
            <label htmlFor="statement-source" className={LABEL_CLASS}>
              Cuenta de origen
            </label>
            <select
              id="statement-source"
              value={sourceId}
              onChange={(event) => onSourceChange(event.target.value)}
              disabled={sources.length === 0}
              className={`${INPUT_CLASS} appearance-none cursor-pointer disabled:opacity-60`}
            >
              {sources.length === 0 ? (
                <option value="">Sin cuentas disponibles</option>
              ) : (
                <>
                  <option value="">Elegí una cuenta</option>
                  {sources.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.name} —{' '}
                      {moneyWithCurrency(account.balance, account.currency ?? 'ARS')}
                    </option>
                  ))}
                </>
              )}
            </select>
          </div>

          <div className="grid gap-1.5">
            <label htmlFor="statement-amount" className={LABEL_CLASS}>
              Monto a transferir
            </label>
            <input
              id="statement-amount"
              type="text"
              inputMode="decimal"
              value={amount}
              onChange={(event) => onAmountChange(event.target.value)}
              placeholder="0"
              className={INPUT_CLASS}
              required
            />
            <p className="text-[0.7rem] text-muted">
              Se transfiere a la tarjeta y el resumen queda saldado.
            </p>
          </div>

          {analysis.nextDueDate && (
            <p className="text-[0.7rem] text-muted">
              Vencimiento: {shortDayFormatter.format(analysis.nextDueDate)}
            </p>
          )}

          {sources.length === 0 && (
            <p className="rounded-xl bg-medium-soft px-3 py-2 text-xs font-semibold text-medium">
              Necesitás una cuenta en {card.currency ?? 'ARS'} para pagar este resumen.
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

        <div className="mt-4 flex justify-end gap-2 border-t border-line pt-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] rounded-xl px-4 text-sm font-semibold text-muted transition-colors hover:bg-surface-3 hover:text-ink"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={sources.length === 0}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-accent px-5 text-sm font-bold text-accent-on shadow-sm transition-colors hover:bg-accent-ink disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Icon name="check" size={16} /> Pagar resumen
          </button>
        </div>
      </form>
    </div>
  );
}
