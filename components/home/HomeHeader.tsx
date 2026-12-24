'use client';

import { Icon } from '../Icon';
import type { HomeSummary } from './homeMetrics';

export function HomeHeader({
  greeting,
  userName,
  onOpenExpense,
  onOpenPurchase,
  onOpenAgenda,
  onOpenNutrition,
  summary,
  accountsCount,
  fmt,
}: {
  greeting: string;
  userName?: string;
  onOpenExpense: () => void;
  onOpenPurchase: () => void;
  onOpenAgenda: () => void;
  onOpenNutrition: () => void;
  summary: HomeSummary;
  accountsCount: number;
  fmt: (amount: number) => string;
}) {
  return (
    <header className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        <h2 className="text-3xl font-bold tracking-tight text-ink">
          {greeting}
          {userName ? `, ${userName}` : ''} 👋
        </h2>
        <p className="mt-1.5 text-base text-muted">
          Centro de mando de Depa — ¿qué querés gestionar hoy?
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenExpense}
          className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-2xl border border-line bg-surface px-3.5 py-2 text-xs font-bold text-ink shadow-sm transition-colors hover:border-line-strong hover:bg-surface-2"
        >
          <Icon name="plus" size={14} className="text-danger" />
          <span>Gasto rápido</span>
        </button>

        <button
          type="button"
          onClick={onOpenPurchase}
          className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-2xl border border-line bg-surface px-3.5 py-2 text-xs font-bold text-ink shadow-sm transition-colors hover:border-line-strong hover:bg-surface-2"
        >
          <Icon name="plus" size={14} className="text-accent" />
          <span>Compra rápida</span>
        </button>

        <button
          type="button"
          onClick={onOpenAgenda}
          className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-2xl border border-line bg-surface px-3.5 py-2 text-xs font-bold text-ink shadow-sm transition-colors hover:border-line-strong hover:bg-surface-2"
        >
          <Icon name="calendar" size={14} className="text-accent-ink" />
          <span>Agenda</span>
        </button>

        <button
          type="button"
          onClick={onOpenNutrition}
          className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-2xl border border-line bg-surface px-3.5 py-2 text-xs font-bold text-ink shadow-sm transition-colors hover:border-line-strong hover:bg-surface-2"
        >
          <Icon name="chart" size={14} className="text-accent-ink" />
          <span>Nutrición</span>
        </button>

        <div className="rounded-2xl border border-line bg-surface px-4 py-2.5 shadow-sm">
          <div className="flex items-center justify-between gap-4">
            <span className="text-[0.68rem] font-bold uppercase tracking-wider text-muted">
              Liquidez real del mes
            </span>
            {summary.monthlyInstallments > 0 && (
              <span className="text-[0.65rem] font-semibold text-muted tabular-nums">
                -{fmt(summary.monthlyInstallments)} cuotas
              </span>
            )}
          </div>
          <p
            className={`mt-0.5 text-xl font-extrabold tabular-nums ${
              summary.realLiquidity < 0 ? 'text-danger' : 'text-accent-ink'
            }`}
          >
            {accountsCount === 0 ? '—' : fmt(summary.realLiquidity)}
          </p>
          <p className="text-[0.62rem] font-medium text-muted">
            {accountsCount === 0
              ? 'Agregá una cuenta para calcularla'
              : 'Saldo líquido menos cuotas activas del mes'}
          </p>
        </div>
      </div>
    </header>
  );
}
