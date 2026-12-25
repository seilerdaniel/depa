'use client';

import { FocusTimer } from '../FocusTimer';
import { Icon } from '../Icon';

const ACTION_BUTTON =
  'inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-bold text-ink shadow-sm transition-colors hover:border-line-strong hover:bg-surface-2';

export function HomeFocusRow({
  onOpenExpense,
  onOpenPurchase,
  onOpenAgenda,
  onOpenNutrition,
}: {
  onOpenExpense: () => void;
  onOpenPurchase: () => void;
  onOpenAgenda: () => void;
  onOpenNutrition: () => void;
}) {
  return (
    <section aria-label="Enfoque del día" className="mb-4 flex flex-wrap items-stretch gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={onOpenExpense} className={ACTION_BUTTON}>
          <Icon name="plus" size={14} className="text-danger" />
          <span>Gasto rápido</span>
        </button>

        <button type="button" onClick={onOpenPurchase} className={ACTION_BUTTON}>
          <Icon name="plus" size={14} className="text-accent" />
          <span>Compra rápida</span>
        </button>

        <button type="button" onClick={onOpenAgenda} className={ACTION_BUTTON}>
          <Icon name="calendar" size={14} className="text-accent-ink" />
          <span>Agenda</span>
        </button>

        <button type="button" onClick={onOpenNutrition} className={ACTION_BUTTON}>
          <Icon name="chart" size={14} className="text-accent-ink" />
          <span>Nutrición</span>
        </button>
      </div>

      <FocusTimer variant="compact" className="min-w-[250px] flex-1" />
    </section>
  );
}
