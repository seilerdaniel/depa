'use client';

import { useMemo, useState } from 'react';
import { useFinance, usePrefs } from '@/state/AppProvider';
import { DEFAULT_USD_RATE } from '@/lib/config';
import { moneyWithCurrency, toArs } from '@/lib/utils';
import type { TransactionType } from '@/lib/types';
import { Icon } from './Icon';

const TX_LABEL: Record<TransactionType, string> = {
  ingreso: 'Ingreso',
  gasto: 'Gasto',
  transferencia: 'Transferencia',
};

const monthFormatter = new Intl.DateTimeFormat('es-AR', {
  month: 'long',
  year: 'numeric',
});

const dayFormatter = new Intl.DateTimeFormat('es-AR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

const currentMonthInput = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};

const parseMonthInput = (value: string): { year: number; month: number } | null => {
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  if (!Number.isInteger(year) || month < 0 || month > 11) return null;
  return { year, month };
};

const csvCell = (value: string | number): string =>
  `"${String(value).replace(/"/g, '""')}"`;

const downloadCsv = (filename: string, rows: Array<Array<string | number>>) => {
  const csv =
    '\uFEFF' +
    rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

export function FinanceMonthClose() {
  const { accounts, transactions } = useFinance();
  const { prefs } = usePrefs();
  const usdRate = prefs.usdRate ?? DEFAULT_USD_RATE;

  const [month, setMonth] = useState(currentMonthInput);

  const accountCurrency = useMemo(
    () => new Map(accounts.map((account) => [account.id, account.currency ?? 'ARS'] as const)),
    [accounts],
  );

  const accountName = useMemo(
    () => new Map(accounts.map((account) => [account.id, account.name] as const)),
    [accounts],
  );

  const monthTransactions = useMemo(() => {
    const parsed = parseMonthInput(month);
    if (!parsed) return [];
    return transactions
      .filter((transaction) => {
        const date = new Date(transaction.date);
        return date.getFullYear() === parsed.year && date.getMonth() === parsed.month;
      })
      .sort((a, b) => a.date - b.date);
  }, [transactions, month]);

  const totals = useMemo(() => {
    let income = 0;
    let expenses = 0;
    let transfers = 0;

    for (const transaction of monthTransactions) {
      const currency = accountCurrency.get(transaction.accountId) ?? 'ARS';
      const amountArs = toArs(transaction.amount, currency, usdRate);
      if (transaction.type === 'ingreso') income += amountArs;
      else if (transaction.type === 'gasto') expenses += amountArs;
      else transfers += amountArs;
    }

    return {
      income,
      expenses,
      transfers,
      net: income - expenses,
    };
  }, [monthTransactions, accountCurrency, usdRate]);

  const categories = useMemo(() => {
    const byCategory = new Map<string, number>();
    for (const transaction of monthTransactions) {
      if (transaction.type !== 'gasto') continue;
      const key = transaction.category.trim() || 'Sin categoría';
      const currency = accountCurrency.get(transaction.accountId) ?? 'ARS';
      const amountArs = toArs(transaction.amount, currency, usdRate);
      byCategory.set(key, (byCategory.get(key) ?? 0) + amountArs);
    }
    return Array.from(byCategory.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [monthTransactions, accountCurrency, usdRate]);

  const maxCategory = categories[0]?.[1] ?? 0;
  const parsedMonth = parseMonthInput(month);
  const monthLabel = parsedMonth
    ? monthFormatter.format(new Date(parsedMonth.year, parsedMonth.month, 1))
    : 'Mes inválido';

  const exportCsv = () => {
    if (monthTransactions.length === 0) return;

    const header = [
      'Fecha',
      'Tipo',
      'Categoría',
      'Descripción',
      'Cuenta',
      'Cuenta destino',
      'Monto',
      'Moneda',
      'Monto ARS',
    ];

    const rows = monthTransactions.map((transaction) => {
      const currency = accountCurrency.get(transaction.accountId) ?? 'ARS';
      return [
        dayFormatter.format(new Date(transaction.date)),
        TX_LABEL[transaction.type],
        transaction.category,
        transaction.notes,
        accountName.get(transaction.accountId) ?? 'Cuenta eliminada',
        transaction.destinationAccountId
          ? accountName.get(transaction.destinationAccountId) ?? 'Cuenta eliminada'
          : '',
        transaction.amount,
        currency,
        toArs(transaction.amount, currency, usdRate),
      ];
    });

    downloadCsv(`depa-cierre-${month}.csv`, [header, ...rows]);
  };

  return (
    <section className="rounded-3xl border border-line bg-surface p-5 shadow-soft">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-ink">Cierre mensual</h2>
          <p className="mt-0.5 text-xs text-muted">
            Resumen del mes y exportación a CSV para archivar o compartir.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="finance-close-month" className="sr-only">
            Mes del cierre
          </label>
          <input
            id="finance-close-month"
            type="month"
            value={month}
            onChange={(event) => setMonth(event.target.value)}
            className="h-9 rounded-xl border border-line bg-surface-2 px-3 text-xs font-semibold text-ink outline-none focus:border-accent"
          />
          <button
            type="button"
            onClick={exportCsv}
            disabled={monthTransactions.length === 0}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-xs font-bold text-ink transition-colors hover:border-accent disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Icon name="download" size={14} /> Exportar CSV
          </button>
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <article className="rounded-2xl border border-line bg-surface-2/50 p-4">
          <p className="text-[0.65rem] font-bold uppercase tracking-wider text-muted">
            Ingresos
          </p>
          <p className="mt-1 text-xl font-bold tabular-nums text-low">
            {moneyWithCurrency(totals.income, 'ARS')}
          </p>
        </article>
        <article className="rounded-2xl border border-line bg-surface-2/50 p-4">
          <p className="text-[0.65rem] font-bold uppercase tracking-wider text-muted">
            Gastos
          </p>
          <p className="mt-1 text-xl font-bold tabular-nums text-danger">
            {moneyWithCurrency(totals.expenses, 'ARS')}
          </p>
        </article>
        <article className="rounded-2xl border border-line bg-surface-2/50 p-4">
          <p className="text-[0.65rem] font-bold uppercase tracking-wider text-muted">
            Balance del mes
          </p>
          <p
            className={`mt-1 text-xl font-bold tabular-nums ${
              totals.net < 0 ? 'text-danger' : 'text-accent-ink'
            }`}
          >
            {moneyWithCurrency(totals.net, 'ARS')}
          </p>
        </article>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-line bg-surface-2/30 p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase tracking-wider text-muted">
              Gastos por categoría
            </p>
            <span className="text-[0.7rem] font-semibold capitalize text-muted">
              {monthLabel}
            </span>
          </div>

          {categories.length === 0 ? (
            <p className="mt-3 text-sm text-muted">
              {monthTransactions.length === 0
                ? 'No hay movimientos en el mes seleccionado.'
                : 'No hay gastos registrados en el mes seleccionado.'}
            </p>
          ) : (
            <ul className="mt-3 space-y-2.5">
              {categories.map(([category, amount]) => (
                <li key={category}>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-semibold text-ink">{category}</span>
                    <span className="shrink-0 font-bold tabular-nums text-muted">
                      {moneyWithCurrency(amount, 'ARS')}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-3">
                    <span
                      className="block h-full rounded-full bg-accent"
                      style={{
                        width: `${maxCategory > 0 ? Math.max(4, (amount / maxCategory) * 100) : 0}%`,
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-2xl border border-line bg-surface-2/30 p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-muted">
            Detalle del cierre
          </p>
          <dl className="mt-3 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted">Movimientos</dt>
              <dd className="font-bold tabular-nums text-ink">{monthTransactions.length}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted">Transferencias</dt>
              <dd className="font-bold tabular-nums text-ink">
                {moneyWithCurrency(totals.transfers, 'ARS')}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted">Cuentas incluidas</dt>
              <dd className="font-bold tabular-nums text-ink">{accounts.length}</dd>
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-line pt-2">
              <dt className="text-muted">Cotización usada</dt>
              <dd className="font-bold tabular-nums text-ink">
                $ {usdRate.toLocaleString('es-AR')}
              </dd>
            </div>
          </dl>
          <p className="mt-3 text-[0.7rem] leading-relaxed text-muted">
            El CSV incluye fecha, tipo, categoría, descripción, cuentas, monto original y el
            equivalente en pesos. Los totales consolidados convierten las cuentas en USD.
          </p>
        </div>
      </div>
    </section>
  );
}
