'use client';

import { formatHabitMinTarget, getHabitWindowLabel } from '@/lib/habits';
import type { HabitItem } from '@/lib/types';
import { Icon } from '../Icon';
import type { ContextualHabits } from './homeMetrics';

export function HomeHabitsSection({
  contextualHabits,
  onComplete,
  onUndo,
  onView,
}: {
  contextualHabits: ContextualHabits;
  onComplete: (habit: HabitItem, mode: 'full' | 'minimum') => void;
  onUndo: (habit: HabitItem) => void;
  onView: () => void;
}) {
  return (
    <section
      aria-label={`Hábitos de la franja: ${getHabitWindowLabel(contextualHabits.window)}`}
      className="mb-7 rounded-3xl border border-line bg-surface p-4 shadow-soft"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[0.68rem] font-bold uppercase tracking-wider text-muted">
            Hábitos de la franja · {getHabitWindowLabel(contextualHabits.window)}
          </h3>
          <p className="mt-0.5 text-xs font-semibold text-ink">
            {contextualHabits.done.length} de{' '}
            {contextualHabits.pending.length + contextualHabits.done.length}{' '}
            completados hoy
          </p>
        </div>
        <button
          type="button"
          onClick={onView}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-surface-2/40 px-3 py-1.5 text-xs font-semibold text-muted transition-colors hover:border-line-strong hover:text-ink"
        >
          Ver todos
          <Icon name="chevron" size={14} className="-rotate-90" />
        </button>
      </div>

      {contextualHabits.pending.length > 0 ? (
        <ul className="mt-3 space-y-2">
          {contextualHabits.pending.map(({ habit, stats, alert }) => {
            const minLabel = formatHabitMinTarget(habit);
            return (
              <li
                key={habit.id}
                className="rounded-2xl border border-line bg-surface-2/35 px-3.5 py-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-ink">
                      {habit.name}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.66rem] font-semibold text-muted tabular-nums">
                      {minLabel && (
                        <span className="rounded-full bg-medium-soft px-2 py-0.5 text-medium">
                          Mínimo: {minLabel}
                        </span>
                      )}
                      <span>14d {stats.last14Rate}%</span>
                      <span>30d {stats.last30Rate}%</span>
                      <span>Racha {stats.currentStreak}d</span>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onComplete(habit, 'full')}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-bold text-ink transition-colors hover:border-line-strong hover:bg-surface-2"
                    >
                      <Icon name="check" size={14} />
                      Cumplido
                    </button>
                    <button
                      type="button"
                      onClick={() => onComplete(habit, 'minimum')}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-medium/40 bg-medium-soft/60 px-3 py-1.5 text-xs font-bold text-medium transition-colors hover:bg-medium-soft"
                    >
                      <Icon name="sparkles" size={13} />
                      Mínimo viable
                    </button>
                  </div>
                </div>
                {alert && (
                  <p
                    className={`mt-2 flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[0.66rem] font-semibold ${
                      alert.tone === 'red'
                        ? 'border-danger/40 bg-danger-soft/50 text-danger'
                        : 'border-medium/40 bg-medium-soft/50 text-medium'
                    }`}
                  >
                    <Icon name="bell" size={12} />
                    {alert.label} · {alert.detail}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-3 rounded-2xl border border-dashed border-line/70 px-3.5 py-2.5 text-xs font-semibold text-muted">
          Todo listo en esta franja. Podés revisar los hábitos de otro momento del día.
        </p>
      )}

      {contextualHabits.done.length > 0 && (
        <details className="group mt-3">
          <summary className="flex cursor-pointer list-none items-center justify-between rounded-xl border border-line bg-surface-2/30 px-3 py-2 text-xs font-bold text-muted transition-colors hover:text-ink">
            <span>Completados ({contextualHabits.done.length})</span>
            <Icon
              name="chevron"
              size={14}
              className="transition-transform group-open:rotate-90"
            />
          </summary>
          <ul className="mt-2 space-y-1.5">
            {contextualHabits.done.map(({ habit, mode, stats }) => (
              <li
                key={habit.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line/70 bg-surface-2/20 px-3.5 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-ink">{habit.name}</p>
                  <p className="mt-0.5 text-[0.64rem] font-semibold text-muted tabular-nums">
                    {mode === 'minimum' ? 'Mínimo viable' : 'Cumplido'} · 14d{' '}
                    {stats.last14Rate}% · 30d {stats.last30Rate}%
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onUndo(habit)}
                  className="cursor-pointer rounded-xl border border-line bg-surface px-2.5 py-1 text-[0.66rem] font-bold text-muted transition-colors hover:border-line-strong hover:text-ink"
                >
                  Deshacer
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
