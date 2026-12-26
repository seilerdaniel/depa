'use client';

import type { FormEvent } from 'react';
import type { Account } from '@/lib/types';
import { sortAccountsByFavorite } from '@/lib/utils';
import { Icon } from '../Icon';

export function QuickExpenseModal({
  accounts,
  categories,
  amount,
  accountId,
  category,
  note,
  onAmountChange,
  onAccountIdChange,
  onCategoryChange,
  onNoteChange,
  onSubmit,
  onClose,
  onOpenFinance,
}: {
  accounts: Account[];
  categories: string[];
  amount: string;
  accountId: string;
  category: string;
  note: string;
  onAmountChange: (value: string) => void;
  onAccountIdChange: (value: string) => void;
  onCategoryChange: (value: string) => void;
  onNoteChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
  onOpenFinance: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <form
        onSubmit={onSubmit}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Gasto rápido"
        className="w-full max-w-md rounded-3xl border border-line bg-surface p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-base font-bold text-ink">Gasto rápido</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar gasto rápido"
            className="grid h-8 w-8 cursor-pointer place-items-center rounded-full border border-line bg-surface-2 text-muted hover:text-ink"
          >
            <Icon name="cancel" size={15} />
          </button>
        </div>

        <div className="mt-4 space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-muted">
              Monto
            </label>
            <input
              type="text"
              inputMode="decimal"
              autoFocus
              placeholder="Ej. 15000"
              value={amount}
              onChange={(e) => onAmountChange(e.target.value)}
              className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2 text-sm font-bold text-ink tabular-nums outline-none focus:border-accent"
            />
          </div>

          {accounts.length > 0 && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-muted">
                Cuenta
              </label>
              <select
                value={accountId}
                onChange={(e) => onAccountIdChange(e.target.value)}
                className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2 text-sm font-semibold text-ink outline-none focus:border-accent"
              >
                {sortAccountsByFavorite(accounts).map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {accounts.length === 0 && (
            <div className="rounded-xl border border-medium/40 bg-medium-soft/40 px-3.5 py-3">
              <p className="text-xs font-semibold text-ink">
                Necesitás al menos una cuenta para registrar gastos.
              </p>
              <button
                type="button"
                onClick={onOpenFinance}
                className="mt-2 cursor-pointer rounded-lg border border-medium/40 bg-surface px-3 py-1.5 text-[0.7rem] font-bold text-ink hover:bg-medium-soft"
              >
                Crear cuenta en Finanzas
              </button>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-muted">
              Categoría
            </label>
            <input
              type="text"
              list="quick-expense-categories"
              placeholder="Ej. Comida, Servicios..."
              value={category}
              onChange={(e) => onCategoryChange(e.target.value)}
              className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2 text-sm text-ink outline-none focus:border-accent"
            />
            <datalist id="quick-expense-categories">
              {categories.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-muted">
              Detalle / nota (opcional)
            </label>
            <input
              type="text"
              placeholder="Ej. Café, farmacia, propina..."
              value={note}
              onChange={(e) => onNoteChange(e.target.value)}
              className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2 text-sm text-ink outline-none focus:border-accent"
            />
          </div>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl border border-line bg-surface px-4 py-2 text-xs font-bold text-muted hover:text-ink"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="cursor-pointer rounded-xl bg-accent px-4 py-2 text-xs font-bold text-accent-on hover:brightness-110"
          >
            Guardar gasto
          </button>
        </div>
      </form>
    </div>
  );
}
