'use client';

import type { FormEvent } from 'react';
import { PRIORITY_LIST } from '@/lib/config';
import type { Priority } from '@/lib/types';
import { Icon } from '../Icon';

export function QuickPurchaseModal({
  categories,
  name,
  price,
  priority,
  category,
  onNameChange,
  onPriceChange,
  onPriorityChange,
  onCategoryChange,
  onSubmit,
  onClose,
}: {
  categories: string[];
  name: string;
  price: string;
  priority: Priority;
  category: string;
  onNameChange: (value: string) => void;
  onPriceChange: (value: string) => void;
  onPriorityChange: (value: Priority) => void;
  onCategoryChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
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
        aria-label="Compra rápida"
        className="w-full max-w-md rounded-3xl border border-line bg-surface p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-base font-bold text-ink">Compra rápida</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar compra rápida"
            className="grid h-8 w-8 cursor-pointer place-items-center rounded-full border border-line bg-surface-2 text-muted hover:text-ink"
          >
            <Icon name="cancel" size={15} />
          </button>
        </div>

        <div className="mt-4 space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-muted">
              Artículo
            </label>
            <input
              type="text"
              autoFocus
              placeholder="Ej. Lámpara de pie, sartén..."
              value={name}
              onChange={(e) => onNameChange(e.target.value)}
              className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2 text-sm font-semibold text-ink outline-none focus:border-accent"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-muted">
                Precio estimado
              </label>
              <input
                type="text"
                inputMode="decimal"
                placeholder="Ej. 45000"
                value={price}
                onChange={(e) => onPriceChange(e.target.value)}
                className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2 text-sm font-bold text-ink tabular-nums outline-none focus:border-accent"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-muted">
                Prioridad
              </label>
              <select
                value={priority}
                onChange={(e) => onPriorityChange(e.target.value as Priority)}
                className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2 text-sm font-semibold text-ink outline-none focus:border-accent"
              >
                {PRIORITY_LIST.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-muted">
              Categoría
            </label>
            <input
              type="text"
              list="quick-purchase-categories"
              value={category}
              onChange={(e) => onCategoryChange(e.target.value)}
              className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2 text-sm text-ink outline-none focus:border-accent"
            />
            <datalist id="quick-purchase-categories">
              {categories.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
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
            Agregar artículo
          </button>
        </div>
      </form>
    </div>
  );
}
