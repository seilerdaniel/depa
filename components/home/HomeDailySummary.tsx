'use client';

export function HomeDailySummary({
  dueTodayOrOverdueCount,
  habitsCompletedToday,
  habitsTotal,
  pantryNeededCount,
  onOpenTasks,
  onOpenHabits,
  onOpenPantry,
}: {
  dueTodayOrOverdueCount: number;
  habitsCompletedToday: number;
  habitsTotal: number;
  pantryNeededCount: number;
  onOpenTasks: () => void;
  onOpenHabits: () => void;
  onOpenPantry: () => void;
}) {
  return (
    <section
      aria-label="Resumen rápido del día"
      className="mb-6 grid grid-cols-1 gap-2.5 sm:grid-cols-3"
    >
      <button
        type="button"
        onClick={onOpenTasks}
        className="flex cursor-pointer items-center justify-between rounded-2xl border border-line bg-surface-2/40 px-4 py-2.5 text-left transition-colors hover:border-line-strong hover:bg-surface"
      >
        <span className="text-xs font-semibold text-muted">Tareas hoy / vencidas</span>
        <span
          className={`text-sm font-bold tabular-nums ${
            dueTodayOrOverdueCount > 0 ? 'text-danger' : 'text-ink'
          }`}
        >
          {dueTodayOrOverdueCount}
        </span>
      </button>

      <button
        type="button"
        onClick={onOpenHabits}
        className="flex cursor-pointer items-center justify-between rounded-2xl border border-line bg-surface-2/40 px-4 py-2.5 text-left transition-colors hover:border-line-strong hover:bg-surface"
      >
        <span className="text-xs font-semibold text-muted">Hábitos completados hoy</span>
        <span className="text-sm font-bold text-ink tabular-nums">
          {habitsCompletedToday} / {habitsTotal}
        </span>
      </button>

      <button
        type="button"
        onClick={onOpenPantry}
        className="flex cursor-pointer items-center justify-between rounded-2xl border border-line bg-surface-2/40 px-4 py-2.5 text-left transition-colors hover:border-line-strong hover:bg-surface"
      >
        <span className="text-xs font-semibold text-muted">Súper por reponer</span>
        <span className="text-sm font-bold text-ink tabular-nums">
          {pantryNeededCount}
        </span>
      </button>
    </section>
  );
}
