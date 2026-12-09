'use client';

import { useMemo, useState } from 'react';
import { useData, usePrefs, useUI } from '@/state/AppProvider';
import { money, parsePrice, pluralize, currentMonthKey, summarizePurchases } from '@/lib/utils';
import { Icon } from './Icon';
import { ViewTabs } from './ViewTabs';
import { QuickCategoryAdd } from './QuickCategoryAdd';

const budgetFormatter = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 });
const formatBudget = (value: number) => budgetFormatter.format(value);

export function PurchasesPanel() {
  const { items } = useData();
  const { prefs, setPrefs } = usePrefs();
  const { setView } = useUI();

  const budget = prefs.budget;

  const [budgetDraft, setBudgetDraft] = useState<string | null>(null);
  const displayedBudget =
    budgetDraft ?? (budget === null ? '' : formatBudget(budget));

  const summary = useMemo(
    () => summarizePurchases(items, currentMonthKey(), prefs.usdRate ?? undefined),
    [items, prefs.usdRate],
  );

  const diff = budget === null ? 0 : budget - summary.boughtTotal;
  const over = budget !== null && diff < 0;
  const warning = budget !== null && !over && diff <= budget * 0.2;
  const percent =
    budget === null
      ? 0
      : budget > 0
        ? Math.min((summary.boughtTotal / budget) * 100, 100)
        : summary.boughtTotal > 0
          ? 100
          : 0;

  const installmentsMeta =
    summary.activeInstallments === 0
      ? 'Sin cuotas activas'
      : pluralize(summary.activeInstallments, 'compra en cuotas', 'compras en cuotas');

  const commitBudget = (raw: string) => {
    const trimmed = raw.trim();

    if (!trimmed) {
      setPrefs({ budget: null });
      setBudgetDraft(null);
      return;
    }

    const parsed = parsePrice(trimmed);
    if (!Number.isFinite(parsed) || parsed < 0) {
      setBudgetDraft(null);
      return;
    }

    setPrefs({ budget: parsed });
    setBudgetDraft(null);
  };

  const startNewPurchase = () => {
    setView('list');
    window.setTimeout(() => {
      document.getElementById('item-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      document.querySelector<HTMLInputElement>('[data-item-form-name]')?.focus();
    }, 80);
  };

  return (
    <section className="overflow-hidden rounded-3xl border border-line bg-surface shadow-soft">
      {/* MÉTRICAS */}
      <div className="grid grid-cols-2 divide-y divide-line sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <Stat
          label="Pendiente"
          value={money(summary.pendingTotal)}
          meta={pluralize(summary.pendingCount, 'artículo', 'artículos')}
          tone="accent"
        />
        <Stat
          label="Comprado"
          value={money(summary.boughtTotal)}
          meta={pluralize(summary.boughtCount, 'artículo', 'artículos')}
        />
        <Stat
          label="Total estimado"
          value={money(summary.grand)}
          meta="Pendiente + comprado"
        />
        <Stat
          label="Cuotas (Mensual)"
          value={money(summary.monthlyAmount)}
          meta={installmentsMeta}
          tone="medium"
        />
      </div>

      {/* BARRA DE PRESUPUESTO */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line bg-surface-2/50 px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-bold uppercase tracking-wider text-muted">
            Presupuesto:
          </span>
          <div className="flex items-center rounded-xl border border-line bg-surface px-3 py-1.5 focus-within:border-accent focus-within:ring-1 focus-within:ring-accent transition-all">
            <span className="text-sm font-bold text-muted mr-1">$</span>
            <input
              id="purchases-budget"
              type="text"
              inputMode="decimal"
              maxLength={20}
              placeholder="Sin límite"
              value={displayedBudget}
              onChange={(event) => setBudgetDraft(event.target.value)}
              onBlur={(event) => commitBudget(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  event.currentTarget.blur();
                }
              }}
              className="w-28 bg-transparent text-sm font-bold tabular-nums text-ink outline-none placeholder:font-normal"
            />
          </div>
          <p
            className={`text-xs font-semibold ${budget === null
                ? 'text-muted'
                : over
                  ? 'text-danger'
                  : warning
                    ? 'text-medium'
                    : 'text-accent-ink'
              }`}
          >
            {budget === null
              ? 'Definí un límite'
              : over
                ? `Excedido por ${money(Math.abs(diff))}`
                : `Margen: ${money(diff)}`}
          </p>
        </div>

        {budget !== null && (
          <div className="flex w-full min-w-[150px] items-center gap-3 sm:w-auto">
            <div
              role="progressbar"
              className="relative h-2 flex-1 overflow-hidden rounded-full bg-surface-3"
            >
              <span
                className={`absolute inset-y-0 left-0 rounded-full transition-[width] duration-300 ${over ? 'bg-danger' : warning ? 'bg-medium' : 'bg-accent'
                  }`}
                style={{ width: `${percent}%` }}
              />
            </div>
            <p
              className={`text-xs font-bold tabular-nums ${over ? 'text-danger' : warning ? 'text-medium' : 'text-muted'
                }`}
            >
              {Math.round(percent)}%
            </p>
          </div>
        )}
      </div>

      {/* TABS Y BOTÓN NUEVA COMPRA */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface px-4 py-3">
        <ViewTabs />
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <QuickCategoryAdd
            onCreated={(name) => {
              setPrefs({ category: name, subcategory: 'todas' });
              setView('list');
            }}
          />
          <button
            type="button"
            onClick={startNewPurchase}
            className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-bold text-accent-on shadow-sm transition-all hover:brightness-110 active:scale-[0.99] sm:flex-none"
          >
            <Icon name="plus" size={17} />
            Nueva compra
          </button>
        </div>
      </div>
    </section>
  );
}

function Stat({ label, value, meta, tone }: { label: string; value: string; meta: string; tone?: 'accent' | 'medium' }) {
  const toneText = tone === 'accent' ? 'text-accent' : tone === 'medium' ? 'text-medium' : 'text-ink';
  return (
    <article className="flex flex-col justify-center p-4 sm:p-5">
      <p className="text-[0.65rem] font-bold uppercase tracking-wider text-muted">{label}</p>
      <p className={`mt-1 text-xl font-bold tabular-nums tracking-tight sm:text-2xl ${toneText}`}>
        {value}
      </p>
      <p className="mt-0.5 text-[0.7rem] text-muted">{meta}</p>
    </article>
  );
}