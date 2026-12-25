'use client';

import type { SubmitEvent } from 'react';
import { CURRENCY_OPTIONS } from '@/lib/config';
import type { AccountType, Currency } from '@/lib/types';
import { Icon } from '../Icon';
import { COLOR_OPTIONS, INPUT_CLASS, LABEL_CLASS, TYPE_OPTIONS } from './financeUi';

interface AccountFormProps {
  editing: boolean;
  hasMovements: boolean;
  name: string;
  type: AccountType;
  balance: string;
  currency: Currency;
  color: string;
  closingDay: string;
  dueDay: string;
  error: string;
  onNameChange: (value: string) => void;
  onTypeChange: (value: AccountType) => void;
  onBalanceChange: (value: string) => void;
  onCurrencyChange: (value: Currency) => void;
  onColorChange: (value: string) => void;
  onClosingDayChange: (value: string) => void;
  onDueDayChange: (value: string) => void;
  onErrorClear: () => void;
  onSubmit: (e: SubmitEvent<HTMLFormElement>) => void;
  onClose: () => void;
  onReset: () => void;
}

export function AccountForm({
  editing,
  hasMovements,
  name,
  type,
  balance,
  currency,
  color,
  closingDay,
  dueDay,
  error,
  onNameChange,
  onTypeChange,
  onBalanceChange,
  onCurrencyChange,
  onColorChange,
  onClosingDayChange,
  onDueDayChange,
  onErrorClear,
  onSubmit,
  onClose,
  onReset,
}: AccountFormProps) {
  return (
    <form
      onSubmit={onSubmit}
      className="mt-4 grid gap-4 rounded-2xl border border-line bg-surface-2/60 p-4 animate-in fade-in duration-200"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-bold text-ink">
          {editing ? 'Editar cuenta' : 'Nueva cuenta'}
        </p>
        {editing && (
          <button
            type="button"
            onClick={onReset}
            className="text-xs font-semibold text-muted underline-offset-2 hover:text-ink hover:underline"
          >
            Crear una nueva en su lugar
          </button>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <label htmlFor="account-name" className={LABEL_CLASS}>
            Nombre
          </label>
          <input
            id="account-name"
            type="text"
            value={name}
            onChange={(e) => {
              onNameChange(e.target.value);
              onErrorClear();
            }}
            maxLength={60}
            placeholder="Ej. Banco Nación"
            required
            className={INPUT_CLASS}
          />
        </div>
        <div className="grid gap-1.5">
          <label htmlFor="account-type" className={LABEL_CLASS}>
            Tipo
          </label>
          <select
            id="account-type"
            value={type}
            onChange={(e) => onTypeChange(e.target.value as AccountType)}
            className={`${INPUT_CLASS} appearance-none cursor-pointer`}
          >
            {TYPE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <label htmlFor="account-balance" className={LABEL_CLASS}>
            {editing ? 'Saldo actual' : 'Saldo inicial'}
          </label>
          <input
            id="account-balance"
            type="text"
            inputMode="decimal"
            value={balance}
            onChange={(e) => {
              onBalanceChange(e.target.value);
              onErrorClear();
            }}
            placeholder="0"
            className={INPUT_CLASS}
          />
          {editing && (
            <p className="text-[0.7rem] text-muted">
              Ajustar el saldo a mano desacopla la cuenta de su historial de movimientos.
            </p>
          )}
        </div>
        <div className="grid gap-1.5">
          <label htmlFor="account-currency" className={LABEL_CLASS}>
            Moneda
          </label>
          <select
            id="account-currency"
            value={currency}
            onChange={(e) => {
              onCurrencyChange(e.target.value as Currency);
              onErrorClear();
            }}
            disabled={hasMovements}
            className={`${INPUT_CLASS} appearance-none cursor-pointer disabled:opacity-50`}
          >
            {CURRENCY_OPTIONS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <fieldset className="grid gap-1.5">
        <legend className={LABEL_CLASS}>Color</legend>
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          {COLOR_OPTIONS.map((option) => {
            const selected = color === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => onColorChange(option.id)}
                aria-pressed={selected}
                aria-label={`Color ${option.label}`}
                title={option.label}
                style={{ backgroundColor: option.swatch }}
                className={`relative flex h-8 w-8 items-center justify-center rounded-full border-2 transition-transform ${
                  selected
                    ? 'scale-110 border-ink ring-2 ring-ink/20 shadow-md'
                    : 'border-transparent hover:scale-105 hover:border-line-strong'
                }`}
              >
                {selected && (
                  <Icon name="check" size={14} className="text-white drop-shadow-md" />
                )}
              </button>
            );
          })}

          <label
            title="Elegir color personalizado"
            className={`relative flex h-8 w-8 cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 border-dashed border-line-strong bg-surface transition-transform hover:scale-105 ${
              !COLOR_OPTIONS.some((o) => o.id === color)
                ? 'scale-110 border-solid border-ink ring-2 ring-ink/20'
                : ''
            }`}
            style={
              !COLOR_OPTIONS.some((o) => o.id === color)
                ? { backgroundColor: color }
                : undefined
            }
          >
            <input
              type="color"
              value={color.startsWith('#') ? color : '#10b981'}
              onChange={(e) => onColorChange(e.target.value)}
              className="sr-only"
              aria-label="Color personalizado"
            />
            <Icon
              name="plus"
              size={14}
              className={
                !COLOR_OPTIONS.some((o) => o.id === color)
                  ? 'text-white drop-shadow-md'
                  : 'text-muted'
              }
            />
          </label>
        </div>
      </fieldset>

      {type === 'tarjeta' && (
        <div className="grid gap-4 rounded-2xl border border-line bg-surface p-3 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <label htmlFor="account-closing-day" className={LABEL_CLASS}>
              Día de cierre
            </label>
            <input
              id="account-closing-day"
              type="number"
              min={1}
              max={31}
              value={closingDay}
              onChange={(e) => onClosingDayChange(e.target.value)}
              placeholder="Opcional"
              className={INPUT_CLASS}
            />
          </div>
          <div className="grid gap-1.5">
            <label htmlFor="account-due-day" className={LABEL_CLASS}>
              Día de vencimiento
            </label>
            <input
              id="account-due-day"
              type="number"
              min={1}
              max={31}
              value={dueDay}
              onChange={(e) => onDueDayChange(e.target.value)}
              placeholder="Opcional"
              className={INPUT_CLASS}
            />
          </div>
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-xl bg-danger-soft px-3 py-2.5 text-sm font-medium text-danger"
        >
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">
        <button
          type="button"
          onClick={onClose}
          className="min-h-[42px] rounded-xl px-4 text-sm font-semibold text-muted transition-colors hover:bg-surface-3 hover:text-ink"
        >
          Cancelar
        </button>
        <button
          type="submit"
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-accent px-5 text-sm font-bold text-accent-on shadow-sm transition-colors hover:bg-accent-ink"
        >
          <Icon name="check" size={16} />{' '}
          {editing ? 'Guardar cambios' : 'Crear cuenta'}
        </button>
      </div>
    </form>
  );
}
