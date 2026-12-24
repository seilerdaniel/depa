'use client';

import { useMemo, useState } from 'react';
import { useFinance, usePrefs } from '@/state/AppProvider';
import { moneyWithCurrency, toArs } from '@/lib/utils';
import type { SavingsGoal } from '@/lib/types';
import { Icon } from '../Icon';
import {
  SavingsGoalFormModal,
  type SavingsGoalDraft,
} from './SavingsGoalFormModal';
import { SavingsGoalContributionModal } from './SavingsGoalContributionModal';

function formatDeadlineLabel(deadline: string): string {
  const [year, month] = deadline.split('-');
  if (!year || !month) return deadline;
  return `${month}/${year}`;
}

function goalProgress(goal: SavingsGoal): number {
  const target = goal.targetAmount ?? 0;
  if (target <= 0) return 0;
  const current = Math.max(0, goal.currentAmount ?? 0);
  return Math.min(100, Math.max(0, Math.round((current / target) * 100)));
}

export function SavingsGoalsSection() {
  const {
    accounts,
    savingsGoals,
    addSavingsGoal,
    updateSavingsGoal,
    deleteSavingsGoal,
    contributeToGoal,
  } = useFinance();
  const { prefs } = usePrefs();
  const usdRate = prefs.usdRate ?? undefined;

  const [formState, setFormState] = useState<{ goal: SavingsGoal | null } | null>(
    null,
  );
  const [contributionGoal, setContributionGoal] = useState<SavingsGoal | null>(
    null,
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const stats = useMemo(() => {
    let savedArs = 0;
    let targetArs = 0;
    let activeCount = 0;
    let completedCount = 0;

    for (const goal of savingsGoals) {
      const currency = goal.currency ?? 'ARS';
      const current = goal.currentAmount ?? 0;
      const target = goal.targetAmount ?? 0;
      savedArs += toArs(current, currency, usdRate);
      targetArs += toArs(target, currency, usdRate);
      if (target > 0 && current >= target) completedCount += 1;
      else activeCount += 1;
    }

    const progress =
      targetArs > 0 ? Math.min(100, Math.round((savedArs / targetArs) * 100)) : 0;

    return { savedArs, targetArs, activeCount, completedCount, progress };
  }, [savingsGoals, usdRate]);

  const handleSave = (draft: SavingsGoalDraft) => {
    const ok = formState?.goal
      ? updateSavingsGoal({ ...formState.goal, ...draft })
      : addSavingsGoal(draft);
    if (ok) setFormState(null);
    return ok;
  };

  const handleContribution = (
    signedAmount: number,
    accountId: string | null,
  ) => {
    if (!contributionGoal) return false;
    return contributeToGoal(contributionGoal.id, signedAmount, accountId);
  };

  return (
    <section className="rounded-3xl border border-line bg-surface shadow-soft">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line p-4 sm:px-6">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-bold text-ink">Metas de ahorro</h2>
            {savingsGoals.length > 0 && (
              <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[0.65rem] font-bold text-accent-ink">
                {stats.activeCount} {stats.activeCount === 1 ? 'activa' : 'activas'}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-muted">
            Objetivos en pesos o dólares con aportes vinculados a tus cuentas y
            seguimiento de progreso.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setFormState({ goal: null })}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-4 text-xs font-bold text-accent-on transition-colors hover:bg-accent-ink"
        >
          <Icon name="plus" size={14} /> Nueva meta
        </button>
      </header>

      <div className="p-4 sm:p-6">
        {savingsGoals.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line-strong bg-surface-2/30 px-4 py-10 text-center">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-accent-soft text-accent-ink">
              <Icon name="wallet" size={20} />
            </span>
            <p className="text-sm font-bold text-ink">
              Todavía no tenés metas de ahorro
            </p>
            <p className="max-w-md text-xs text-muted">
              Creá una meta en pesos o dólares, definí un objetivo y registrá tus
              aportes para ver el progreso acá.
            </p>
            <button
              type="button"
              onClick={() => setFormState({ goal: null })}
              className="mt-2 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-4 text-xs font-bold text-accent-on transition-colors hover:bg-accent-ink"
            >
              <Icon name="plus" size={14} /> Nueva meta
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-2 sm:grid-cols-3">
              <div className="rounded-2xl border border-line bg-surface-2/40 px-4 py-3">
                <p className="text-[0.68rem] font-bold uppercase tracking-wider text-muted">
                  Total ahorrado en metas
                </p>
                <p className="mt-1 text-lg font-bold tabular-nums text-ink">
                  {moneyWithCurrency(stats.savedArs, 'ARS')}
                </p>
                <p className="text-[0.68rem] text-muted">
                  Consolidado en ARS a la cotización de referencia.
                </p>
              </div>

              <div className="rounded-2xl border border-line bg-surface-2/40 px-4 py-3">
                <p className="text-[0.68rem] font-bold uppercase tracking-wider text-muted">
                  Metas activas
                </p>
                <p className="mt-1 text-lg font-bold tabular-nums text-ink">
                  {stats.activeCount}
                </p>
                <p className="text-[0.68rem] text-muted">
                  {stats.completedCount > 0
                    ? `${stats.completedCount} ${
                        stats.completedCount === 1 ? 'completada' : 'completadas'
                      } de ${savingsGoals.length}`
                    : `${savingsGoals.length} ${
                        savingsGoals.length === 1 ? 'meta en total' : 'metas en total'
                      }`}
                </p>
              </div>

              <div className="rounded-2xl border border-line bg-surface-2/40 px-4 py-3">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-[0.68rem] font-bold uppercase tracking-wider text-muted">
                    Progreso global
                  </p>
                  <p className="text-sm font-bold tabular-nums text-ink">
                    {stats.progress}%
                  </p>
                </div>
                <div
                  className="mt-2 h-2 overflow-hidden rounded-full bg-surface-3"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={stats.progress}
                  aria-label="Progreso global de metas de ahorro"
                >
                  <div
                    className="h-full rounded-full bg-accent"
                    style={{ width: `${stats.progress}%` }}
                  />
                </div>
                <p className="mt-1 text-[0.68rem] text-muted">
                  Objetivo total: {moneyWithCurrency(stats.targetArs, 'ARS')}
                </p>
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {savingsGoals.map((goal) => {
                const goalCurrency = goal.currency ?? 'ARS';
                const current = Math.max(0, goal.currentAmount ?? 0);
                const target = Math.max(0, goal.targetAmount ?? 0);
                const progress = goalProgress(goal);
                const complete = target > 0 && current >= target;

                return (
                  <article
                    key={goal.id}
                    className={`flex flex-col gap-3 rounded-2xl border p-4 ${
                      complete
                        ? 'border-low/50 bg-low-soft/25'
                        : 'border-line bg-surface-2/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="truncate text-sm font-bold text-ink">
                            {goal.name}
                          </h3>
                          <span className="rounded-full border border-line bg-surface px-2 py-0.5 text-[0.62rem] font-bold text-muted">
                            {goalCurrency}
                          </span>
                          {complete && (
                            <span className="rounded-full bg-low-soft px-2 py-0.5 text-[0.62rem] font-bold text-low">
                              Completada
                            </span>
                          )}
                        </div>
                        {goal.deadline && (
                          <p className="mt-1 inline-flex items-center gap-1 text-[0.68rem] font-semibold text-muted">
                            <Icon name="calendar" size={11} /> Límite{' '}
                            {formatDeadlineLabel(goal.deadline)}
                          </p>
                        )}
                      </div>
                      <span className="shrink-0 rounded-xl bg-surface px-2.5 py-1 text-xs font-bold tabular-nums text-ink shadow-xs">
                        {progress}%
                      </span>
                    </div>

                    <div>
                      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                        <p className="text-lg font-bold tabular-nums tracking-tight text-ink">
                          {moneyWithCurrency(current, goalCurrency)}
                        </p>
                        <p className="text-xs text-muted">
                          de {moneyWithCurrency(target, goalCurrency)}
                        </p>
                      </div>
                      <div
                        className="mt-2 h-2 overflow-hidden rounded-full bg-surface-3"
                        role="progressbar"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={progress}
                        aria-label={`Progreso de ${goal.name}`}
                      >
                        <div
                          className={`h-full rounded-full transition-all ${
                            complete ? 'bg-low' : 'bg-accent'
                          }`}
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                      {goalCurrency === 'USD' && (
                        <p className="mt-1.5 text-[0.65rem] text-muted">
                          ≈ {moneyWithCurrency(toArs(current, 'USD', usdRate), 'ARS')}{' '}
                          ahorrados
                        </p>
                      )}
                    </div>

                    {goal.notes && (
                      <p className="whitespace-pre-line break-words text-xs leading-relaxed text-muted">
                        {goal.notes}
                      </p>
                    )}

                    <div className="mt-auto flex flex-wrap items-center gap-1.5 border-t border-line/70 pt-3">
                      <button
                        type="button"
                        onClick={() => setContributionGoal(goal)}
                        className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg bg-ink px-2.5 text-[0.68rem] font-bold text-surface transition-colors hover:bg-ink/90"
                      >
                        <Icon name="plus" size={12} /> Aportar / Retirar
                      </button>
                      <button
                        type="button"
                        onClick={() => setFormState({ goal })}
                        className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg border border-line bg-surface px-2.5 text-[0.68rem] font-bold text-muted transition-colors hover:border-line-strong hover:text-ink"
                      >
                        <Icon name="edit" size={12} /> Editar
                      </button>
                      {confirmDeleteId === goal.id ? (
                        <button
                          type="button"
                          onClick={() => {
                            deleteSavingsGoal(goal.id);
                            setConfirmDeleteId(null);
                          }}
                          onBlur={() => setConfirmDeleteId(null)}
                          className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg bg-danger px-2.5 text-[0.68rem] font-bold text-white transition-opacity hover:opacity-90"
                        >
                          <Icon name="delete" size={12} /> Confirmar
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(goal.id)}
                          className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg border border-line bg-surface px-2.5 text-[0.68rem] font-bold text-muted transition-colors hover:border-danger/50 hover:bg-danger-soft hover:text-danger"
                        >
                          <Icon name="delete" size={12} /> Eliminar
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {formState && (
        <SavingsGoalFormModal
          key={formState.goal?.id ?? 'new'}
          goal={formState.goal}
          onClose={() => setFormState(null)}
          onSave={handleSave}
        />
      )}

      {contributionGoal && (
        <SavingsGoalContributionModal
          key={contributionGoal.id}
          goal={contributionGoal}
          accounts={accounts}
          usdRate={usdRate}
          onClose={() => setContributionGoal(null)}
          onConfirm={handleContribution}
        />
      )}
    </section>
  );
}
