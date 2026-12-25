'use client';

import { formatCurrencyValue } from './homeUi';
import type { HomeSummary } from './homeMetrics';

export function HomePulse({
  summary,
  accountsCount,
  fmt,
  onOpenSavings,
}: {
  summary: HomeSummary;
  accountsCount: number;
  fmt: (amount: number) => string;
  onOpenSavings: () => void;
}) {
  const hasActiveGoals = summary.savingsActiveCount > 0;
  const fmtArs = (amount: number) => formatCurrencyValue(amount, 'ARS');

  return (
    <section
      aria-label="Pulso del mes"
      className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2"
    >
      <div className="rounded-2xl border border-line bg-surface px-4 py-3 shadow-sm">
        <div className="flex items-center justify-between gap-4">
          <span className="text-[0.68rem] font-bold uppercase tracking-wider text-muted">
            Liquidez real del mes
          </span>
          {summary.monthlyInstallments > 0 && (
            <span className="text-[0.65rem] font-semibold tabular-nums text-muted">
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

      <button
        type="button"
        onClick={onOpenSavings}
        className="cursor-pointer rounded-2xl border border-line bg-surface px-4 py-3 text-left shadow-sm transition-colors hover:border-line-strong hover:bg-surface-2/40"
        title="Ver metas de ahorro en Mis Finanzas"
      >
        <span className="flex items-center justify-between gap-4">
          <span className="text-[0.68rem] font-bold uppercase tracking-wider text-muted">
            Metas de ahorro
          </span>
          {hasActiveGoals && (
            <span className="text-[0.65rem] font-semibold tabular-nums text-accent-ink">
              {summary.savingsActiveProgress}%
            </span>
          )}
        </span>
        <span
          className={`mt-0.5 block text-xl font-extrabold tabular-nums ${
            summary.savedTotal > 0 ? 'text-ink' : 'text-muted'
          }`}
        >
          {summary.savingsGoalsCount === 0 ? '—' : fmtArs(summary.savedTotal)}
        </span>
        {hasActiveGoals ? (
          <>
            <span
              aria-hidden="true"
              className="mt-1.5 block h-1.5 w-full overflow-hidden rounded-full bg-surface-3"
            >
              <span
                className="block h-full rounded-full bg-accent transition-all duration-300"
                style={{ width: `${summary.savingsActiveProgress}%` }}
              />
            </span>
            <span className="mt-1 block text-[0.62rem] font-medium text-muted">
              {summary.savingsActiveProgress}% hacia{' '}
              {summary.savingsActiveCount === 1
                ? '1 meta activa'
                : `${summary.savingsActiveCount} metas activas`}
              {summary.savingsActiveTargetArs > 0 &&
                ` · ${fmtArs(summary.savingsActiveTargetArs)}`}
            </span>
          </>
        ) : (
          <span className="block text-[0.62rem] font-medium text-muted">
            {summary.savingsGoalsCount > 0
              ? 'Todas tus metas están completas'
              : 'Creá una meta en Mis Finanzas'}
          </span>
        )}
      </button>
    </section>
  );
}
