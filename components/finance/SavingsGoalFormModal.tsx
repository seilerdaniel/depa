'use client';

import { useState, type FormEvent } from 'react';
import { CURRENCY_OPTIONS } from '@/lib/config';
import { parsePrice } from '@/lib/utils';
import type { Currency, SavingsGoal } from '@/lib/types';
import { Icon } from '../Icon';

const INPUT_CLASS =
  'w-full min-h-[44px] rounded-xl border border-line-strong bg-surface px-3 text-[0.95rem] text-ink placeholder:text-muted transition-colors focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/20';

const LABEL_CLASS = 'text-[0.68rem] font-bold uppercase tracking-wider text-muted';

export interface SavingsGoalDraft {
  name: string;
  currency: Currency;
  targetAmount: number;
  currentAmount: number;
  deadline: string | null;
  notes: string;
}

export function SavingsGoalFormModal({
  goal,
  onClose,
  onSave,
}: {
  goal: SavingsGoal | null;
  onClose: () => void;
  onSave: (draft: SavingsGoalDraft) => boolean;
}) {
  const isEditing = goal !== null;
  const [name, setName] = useState(goal?.name ?? '');
  const [currency, setCurrency] = useState<Currency>(goal?.currency ?? 'ARS');
  const [targetAmount, setTargetAmount] = useState(
    goal ? String(goal.targetAmount) : '',
  );
  const [currentAmount, setCurrentAmount] = useState(
    goal ? String(goal.currentAmount) : '',
  );
  const [deadline, setDeadline] = useState(
    goal?.deadline ? goal.deadline.slice(0, 7) : '',
  );
  const [notes, setNotes] = useState(goal?.notes ?? '');
  const [error, setError] = useState('');

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');

    const cleanName = name.trim();
    if (!cleanName) {
      setError('Ingresá un nombre para la meta.');
      return;
    }

    const parsedTarget = parsePrice(targetAmount);
    if (!Number.isFinite(parsedTarget) || parsedTarget <= 0) {
      setError('El monto objetivo tiene que ser mayor a 0.');
      return;
    }

    const parsedCurrent =
      currentAmount.trim() === '' ? 0 : parsePrice(currentAmount);
    if (!Number.isFinite(parsedCurrent) || parsedCurrent < 0) {
      setError('El monto actual no puede ser negativo.');
      return;
    }

    const cleanDeadline = deadline.trim();
    if (cleanDeadline && !/^\d{4}-(0[1-9]|1[0-2])$/.test(cleanDeadline)) {
      setError('La fecha límite tiene que tener el formato AAAA-MM.');
      return;
    }

    const ok = onSave({
      name: cleanName,
      currency,
      targetAmount: parsedTarget,
      currentAmount: parsedCurrent,
      deadline: cleanDeadline || null,
      notes: notes.trim(),
    });

    if (!ok) {
      setError(
        'No se pudo guardar la meta. Verificá que no exista otra con el mismo nombre.',
      );
    }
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
        aria-label={isEditing ? 'Editar meta de ahorro' : 'Nueva meta de ahorro'}
        className="w-full max-w-lg rounded-3xl border border-line bg-surface p-5 shadow-2xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-ink">
              {isEditing ? 'Editar meta de ahorro' : 'Nueva meta de ahorro'}
            </h3>
            <p className="mt-0.5 text-xs text-muted">
              Definí el objetivo, la moneda y el plazo opcional.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar formulario de meta"
            className="grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-full border border-line bg-surface-2 text-muted hover:text-ink"
          >
            <Icon name="cancel" size={15} />
          </button>
        </div>

        <div className="mt-4 grid gap-3.5 sm:grid-cols-2">
          <div className="grid gap-1 sm:col-span-2">
            <label htmlFor="goal-name" className={LABEL_CLASS}>
              Nombre
            </label>
            <input
              id="goal-name"
              type="text"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setError('');
              }}
              maxLength={60}
              autoFocus
              placeholder="Ej. Viaje, fondo de emergencia, notebook"
              className={INPUT_CLASS}
            />
          </div>

          <div className="grid gap-1">
            <label htmlFor="goal-currency" className={LABEL_CLASS}>
              Moneda
            </label>
            <select
              id="goal-currency"
              value={currency}
              onChange={(event) => {
                setCurrency(event.target.value as Currency);
                setError('');
              }}
              className={`${INPUT_CLASS} cursor-pointer appearance-none`}
            >
              {CURRENCY_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.id} · {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-1">
            <label htmlFor="goal-deadline" className={LABEL_CLASS}>
              Fecha límite (opcional)
            </label>
            <input
              id="goal-deadline"
              type="month"
              value={deadline}
              onChange={(event) => {
                setDeadline(event.target.value);
                setError('');
              }}
              className={INPUT_CLASS}
            />
            <p className="text-[0.68rem] text-muted">
              Formato AAAA-MM, por ejemplo 2027-12.
            </p>
          </div>

          <div className="grid gap-1">
            <label htmlFor="goal-target" className={LABEL_CLASS}>
              Monto objetivo
            </label>
            <input
              id="goal-target"
              type="text"
              inputMode="decimal"
              value={targetAmount}
              onChange={(event) => {
                setTargetAmount(event.target.value);
                setError('');
              }}
              placeholder="0"
              className={INPUT_CLASS}
            />
          </div>

          <div className="grid gap-1">
            <label htmlFor="goal-current" className={LABEL_CLASS}>
              {isEditing ? 'Monto actual' : 'Ahorro inicial'}
            </label>
            <input
              id="goal-current"
              type="text"
              inputMode="decimal"
              value={currentAmount}
              onChange={(event) => {
                setCurrentAmount(event.target.value);
                setError('');
              }}
              placeholder="0"
              className={INPUT_CLASS}
            />
          </div>

          <div className="grid gap-1 sm:col-span-2">
            <label htmlFor="goal-notes" className={LABEL_CLASS}>
              Notas (opcional)
            </label>
            <textarea
              id="goal-notes"
              rows={2}
              maxLength={200}
              value={notes}
              onChange={(event) => {
                setNotes(event.target.value);
                setError('');
              }}
              placeholder="Ej. Para el viaje de fin de año"
              className={`${INPUT_CLASS} min-h-[70px] resize-y py-2.5`}
            />
          </div>
        </div>

        <p className="mt-3 text-[0.7rem] text-muted">
          Los montos se guardan en {currency === 'USD' ? 'dólares' : 'pesos'}. Después
          podés aportar o retirar desde tus cuentas.
        </p>

        {error && (
          <p
            role="alert"
            className="mt-3 rounded-xl bg-danger-soft px-3 py-2.5 text-sm font-medium text-danger"
          >
            {error}
          </p>
        )}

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
            {isEditing ? 'Guardar cambios' : 'Crear meta'}
          </button>
        </div>
      </form>
    </div>
  );
}
