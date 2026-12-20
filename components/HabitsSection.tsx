'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { useHabits, useUI } from '@/state/AppProvider';
import { CARD_COLOR_OPTIONS } from '@/lib/config';
import {
  HABIT_SKIP_REASON_OPTIONS,
  HABIT_WINDOW_OPTIONS,
  computeHabitStats,
  formatHabitMinTarget,
  formatHabitShortDate,
  formatHabitSkipReason,
  getHabitDayMode,
  getHabitMissedAlert,
  getHabitSkipReason,
  getHabitWindowLabel,
  isHabitPausedToday,
  isHabitScheduledOnDate as isScheduledOnDate,
  toHabitDateKey as toLocalDateKey,
} from '@/lib/habits';
import { ACCENT_THEMES } from './homeCardTheme';
import type {
  CardAccentColor,
  HabitFrequencyMode,
  HabitItem,
  HabitWindowOfDay,
} from '@/lib/types';
import { FocusTimer } from './FocusTimer';
import { Icon } from './Icon';

const WEEKDAY_OPTIONS: { day: number; short: string; label: string }[] = [
  { day: 1, short: 'Lu', label: 'Lunes' },
  { day: 2, short: 'Ma', label: 'Martes' },
  { day: 3, short: 'Mi', label: 'Miércoles' },
  { day: 4, short: 'Ju', label: 'Jueves' },
  { day: 5, short: 'Vi', label: 'Viernes' },
  { day: 6, short: 'Sá', label: 'Sábado' },
  { day: 0, short: 'Do', label: 'Domingo' },
];

const WEEKDAY_HEADERS = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'] as const;
const WEEKDAY_SHORT_BY_INDEX = ['Do', 'Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá'] as const;

const SWATCH_BG: Record<CardAccentColor, string> = {
  accent: 'bg-accent',
  high: 'bg-high',
  medium: 'bg-medium',
  low: 'bg-low',
  urgent: 'bg-urgent',
  neutral: 'bg-ink-3',
  indigo: 'bg-indigo-500',
  emerald: 'bg-emerald-500',
  amber: 'bg-amber-500',
  rose: 'bg-rose-500',
  sky: 'bg-sky-500',
  violet: 'bg-violet-500',
  slate: 'bg-slate-500',
};

const ACTIVE_CHECK_TONE: Record<CardAccentColor, string> = {
  accent: 'border-accent bg-accent text-white',
  high: 'border-high bg-high text-white',
  medium: 'border-medium bg-medium text-white',
  low: 'border-low bg-low text-white',
  urgent: 'border-urgent bg-urgent text-white',
  neutral: 'border-ink-2 bg-ink-2 text-surface',
  indigo: 'border-indigo-500 bg-indigo-500 text-white',
  emerald: 'border-emerald-500 bg-emerald-500 text-white',
  amber: 'border-amber-500 bg-amber-500 text-white',
  rose: 'border-rose-500 bg-rose-500 text-white',
  sky: 'border-sky-500 bg-sky-500 text-white',
  violet: 'border-violet-500 bg-violet-500 text-white',
  slate: 'border-slate-500 bg-slate-500 text-white',
};

type CalendarRangeMode = 'month' | 'quarter';

interface CalendarMonthCell {
  key: string;
  date: Date;
  label: string;
  isFuture: boolean;
  isToday: boolean;
  isScheduled: boolean;
}

interface CalendarMonthGrid {
  monthId: string;
  title: string;
  cells: (CalendarMonthCell | null)[];
  elapsedScheduledDays: number;
}

function buildHabitMonths(
  habit: HabitItem,
  today: Date,
  todayKey: string,
  monthCount: number,
): CalendarMonthGrid[] {
  const result: CalendarMonthGrid[] = [];

  for (let monthOffset = monthCount - 1; monthOffset >= 0; monthOffset--) {
    const targetMonthDate = new Date(
      today.getFullYear(),
      today.getMonth() - monthOffset,
      1,
    );
    const year = targetMonthDate.getFullYear();
    const month = targetMonthDate.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const rawTitle = targetMonthDate.toLocaleDateString('es-AR', {
      month: 'long',
      year: 'numeric',
    });
    const title = rawTitle.charAt(0).toUpperCase() + rawTitle.slice(1);

    const firstWeekdayMondayBased = (targetMonthDate.getDay() + 6) % 7;
    const cells: (CalendarMonthCell | null)[] = Array.from(
      { length: firstWeekdayMondayBased },
      () => null,
    );

    let elapsedScheduledDays = 0;
    for (let dayNum = 1; dayNum <= daysInMonth; dayNum++) {
      const date = new Date(year, month, dayNum);
      const key = toLocalDateKey(date);
      const isFuture = key > todayKey;
      const isToday = key === todayKey;
      const scheduled = isScheduledOnDate(habit, date);

      if (!isFuture && scheduled) {
        elapsedScheduledDays += 1;
      }

      cells.push({
        key,
        date,
        label: date.toLocaleDateString('es-AR', {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
        }),
        isFuture,
        isToday,
        isScheduled: scheduled,
      });
    }

    result.push({
      monthId: `${year}-${String(month + 1).padStart(2, '0')}`,
      title,
      cells,
      elapsedScheduledDays: Math.max(1, elapsedScheduledDays),
    });
  }

  return result;
}

function formatFrequencyLabel(habit: HabitItem): string {
  if (habit.frequencyMode === 'daily') return 'Diario';
  if (habit.frequencyMode === 'weekly_target') {
    return `Meta: ${habit.weeklyTarget}x / semana`;
  }
  const labels = habit.daysOfWeek
    .map((d) => WEEKDAY_SHORT_BY_INDEX[d] ?? '')
    .filter(Boolean);
  return labels.length > 0 ? `Días: ${labels.join(', ')}` : 'Días específicos';
}

interface HabitFormState {
  name: string;
  description: string;
  color: CardAccentColor;
  frequencyMode: HabitFrequencyMode;
  daysOfWeek: number[];
  weeklyTarget: number;
  minTarget: string;
  minUnit: string;
  windowOfDay: HabitWindowOfDay;
  anchorHint: string;
  pausedUntil: string;
  transitionNote: string;
}

const EMPTY_FORM: HabitFormState = {
  name: '',
  description: '',
  color: 'accent',
  frequencyMode: 'daily',
  daysOfWeek: [1, 2, 3, 4, 5],
  weeklyTarget: 4,
  minTarget: '',
  minUnit: 'min',
  windowOfDay: 'anytime',
  anchorHint: '',
  pausedUntil: '',
  transitionNote: '',
};

export function HabitsSection() {
  const {
    habits,
    addHabit,
    updateHabit,
    deleteHabit,
    toggleHabitDate,
    setHabitCompletion,
    clearHabitCompletion,
    toggleHabitArchived,
    loadStarterHabits,
    dismissStarterHabits,
    starterHabitsDismissed,
  } = useHabits();
  const { setView } = useUI();

  const [formOpen, setFormOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<HabitItem | null>(null);
  const [form, setForm] = useState<HabitFormState>(EMPTY_FORM);
  const [showArchived, setShowArchived] = useState(false);
  const [expandedHabitId, setExpandedHabitId] = useState<string | null>(null);
  const [rangeByHabit, setRangeByHabit] = useState<Record<string, CalendarRangeMode>>({});
  const [skipPickerId, setSkipPickerId] = useState<string | null>(null);

  const todayKey = toLocalDateKey(new Date());
  const today = useMemo(() => {
    const [y, m, d] = todayKey.split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
  }, [todayKey]);

  const activeHabits = useMemo(
    () => habits.filter((h) => !h.archived),
    [habits],
  );
  const archivedHabits = useMemo(
    () => habits.filter((h) => h.archived),
    [habits],
  );
  const visibleHabits = showArchived ? archivedHabits : activeHabits;

  const summary = useMemo(() => {
    const doneToday = activeHabits.filter((h) => {
      const mode = getHabitDayMode(h, todayKey);
      return mode === 'full' || mode === 'minimum';
    }).length;
    const minimumToday = activeHabits.filter(
      (h) => getHabitDayMode(h, todayKey) === 'minimum',
    ).length;
    const statsList = activeHabits.map((h) => computeHabitStats(h, today));
    const maxCurrentStreak = statsList.reduce(
      (acc, st) => Math.max(acc, st.currentStreak),
      0,
    );
    const avgRate =
      statsList.length > 0
        ? Math.round(
            statsList.reduce((acc, st) => acc + st.last30Rate, 0) /
              statsList.length,
          )
        : 0;
    const avgRate14 =
      statsList.length > 0
        ? Math.round(
            statsList.reduce((acc, st) => acc + st.last14Rate, 0) /
              statsList.length,
          )
        : 0;
    const floorAvg =
      statsList.length > 0
        ? Math.round(
            statsList.reduce((acc, st) => acc + st.floorRate30, 0) /
              statsList.length,
          )
        : 0;
    const missedCount = statsList.filter((st) => st.missedDays > 0).length;
    return {
      totalActive: activeHabits.length,
      doneToday,
      minimumToday,
      maxCurrentStreak,
      avgRate,
      avgRate14,
      floorAvg,
      missedCount,
    };
  }, [activeHabits, today, todayKey]);

  const openCreateForm = () => {
    setEditingHabit(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  };

  const openEditForm = (habit: HabitItem) => {
    setEditingHabit(habit);
    setForm({
      name: habit.name,
      description: habit.description,
      color: habit.color,
      frequencyMode: habit.frequencyMode,
      daysOfWeek:
        habit.daysOfWeek.length > 0 ? habit.daysOfWeek : [1, 2, 3, 4, 5],
      weeklyTarget: habit.weeklyTarget || 3,
      minTarget: habit.minTarget ? String(habit.minTarget) : '',
      minUnit: habit.minUnit ?? 'min',
      windowOfDay: habit.windowOfDay ?? 'anytime',
      anchorHint: habit.anchorHint ?? '',
      pausedUntil: habit.pausedUntil ?? '',
      transitionNote: habit.transitionNote ?? '',
    });
    setFormOpen(true);
  };

  const toggleFormDay = (day: number) => {
    setForm((prev) => {
      const exists = prev.daysOfWeek.includes(day);
      const nextDays = exists
        ? prev.daysOfWeek.filter((d) => d !== day)
        : [...prev.daysOfWeek, day];
      return {
        ...prev,
        daysOfWeek: nextDays.length > 0 ? nextDays : [day],
      };
    });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = form.name.trim();
    if (!cleanName) return;

    const parsedMinTarget = Number(form.minTarget.replace(',', '.'));
    const minTarget =
      form.minTarget.trim() && Number.isFinite(parsedMinTarget) && parsedMinTarget > 0
        ? parsedMinTarget
        : undefined;
    const payload: Partial<HabitItem> & { name: string } = {
      name: cleanName,
      description: form.description.trim(),
      color: form.color,
      frequencyMode: form.frequencyMode,
      daysOfWeek: form.daysOfWeek,
      weeklyTarget:
        form.frequencyMode === 'weekly_days'
          ? form.daysOfWeek.length
          : form.weeklyTarget,
      minTarget,
      minUnit: form.minUnit.trim() || undefined,
      windowOfDay: form.windowOfDay,
      anchorHint: form.anchorHint.trim() || undefined,
      pausedUntil: form.pausedUntil || undefined,
      transitionNote: form.transitionNote.trim() || undefined,
    };

    if (editingHabit) {
      updateHabit(editingHabit.id, payload);
      setFormOpen(false);
      setEditingHabit(null);
      setForm(EMPTY_FORM);
      return;
    }

    addHabit(payload);

    setFormOpen(false);
    setForm(EMPTY_FORM);
  };

  const getDefaultRangeForHabit = (habit: HabitItem): CalendarRangeMode => {
    const currentMonthPrefix = todayKey.slice(0, 7);
    const hasOlderHistory = habit.completedDates.some(
      (d) => d.slice(0, 7) < currentMonthPrefix,
    );
    const createdDate = new Date(habit.createdAt);
    const createdBeforeThisMonth =
      createdDate.getFullYear() < today.getFullYear() ||
      (createdDate.getFullYear() === today.getFullYear() &&
        createdDate.getMonth() < today.getMonth());

    return hasOlderHistory || createdBeforeThisMonth ? 'quarter' : 'month';
  };

  return (
    <section className="mx-auto w-full space-y-6 pb-10">
      {/* RESUMEN SUPERIOR */}
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
        <div className="rounded-2xl border border-line bg-surface p-4 shadow-soft">
          <p className="text-[0.68rem] font-bold uppercase tracking-wider text-muted">
            Completados hoy
          </p>
          <p className="mt-1.5 text-2xl font-bold text-ink tabular-nums">
            {summary.doneToday}
            <span className="text-sm font-semibold text-muted">
              {' '}
              / {summary.totalActive}
            </span>
          </p>
          <p className="mt-0.5 text-[0.65rem] font-semibold text-medium">
            Con mínimo viable: {summary.minimumToday}
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4 shadow-soft">
          <p className="text-[0.68rem] font-bold uppercase tracking-wider text-muted">
            Mejor racha activa
          </p>
          <p className="mt-1.5 text-2xl font-bold text-ink tabular-nums">
            {summary.maxCurrentStreak}{' '}
            <span className="text-sm font-semibold text-muted">
              {summary.maxCurrentStreak === 1 ? 'día' : 'días'}
            </span>
          </p>
          {summary.missedCount > 0 && (
            <p className="mt-0.5 text-[0.65rem] font-semibold text-danger">
              {summary.missedCount} con alerta preventiva
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4 shadow-soft">
          <p className="text-[0.68rem] font-bold uppercase tracking-wider text-muted">
            Adherencia 14d / 30d
          </p>
          <p className="mt-1.5 text-2xl font-bold text-ink tabular-nums">
            {summary.avgRate14}%
            <span className="text-sm font-semibold text-muted">
              {' '}
              / {summary.avgRate}%
            </span>
          </p>
          <p className="mt-0.5 text-[0.65rem] font-semibold text-medium">
            Piso por mínimos (30d): {summary.floorAvg}%
          </p>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-line bg-surface p-4 shadow-soft">
          <div>
            <p className="text-[0.68rem] font-bold uppercase tracking-wider text-muted">
              Nuevo hábito
            </p>
            <p className="mt-1 text-xs text-muted">Sumá una rutina</p>
          </div>
          <button
            type="button"
            onClick={formOpen ? () => setFormOpen(false) : openCreateForm}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-3.5 py-2 text-xs font-bold text-accent-on shadow-sm transition-all hover:brightness-110"
          >
            <Icon name={formOpen ? 'cancel' : 'plus'} size={15} />
            {formOpen ? 'Cerrar' : 'Crear'}
          </button>
        </div>
      </div>

      <FocusTimer variant="compact" />

      {/* FORMULARIO DE ALTA / EDICIÓN */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-3xl border border-line bg-surface p-5 shadow-soft"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-ink">
              {editingHabit ? 'Editar hábito' : 'Nuevo hábito'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                setEditingHabit(null);
              }}
              className="cursor-pointer text-xs font-semibold text-muted hover:text-ink"
            >
              Cancelar
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold text-ink">
                Nombre del hábito
              </label>
              <input
                type="text"
                maxLength={80}
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="Ej. Leer 20 páginas, Entrenar, Tomar 2L de agua"
                className="mt-1.5 w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2 text-sm text-ink outline-none focus:border-accent"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-ink">
                Descripción corta (opcional)
              </label>
              <input
                type="text"
                maxLength={240}
                value={form.description}
                onChange={(e) =>
                  setForm((p) => ({ ...p, description: e.target.value }))
                }
                placeholder="Ej. Antes de dormir sin pantalla"
                className="mt-1.5 w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2 text-sm text-ink outline-none focus:border-accent"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <span className="block text-xs font-bold text-ink">Frecuencia</span>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {(
                  [
                    { id: 'daily', label: 'Todos los días' },
                    { id: 'weekly_days', label: 'Días específicos' },
                    { id: 'weekly_target', label: 'Meta semanal' },
                  ] as const
                ).map((mode) => {
                  const active = form.frequencyMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() =>
                        setForm((p) => ({ ...p, frequencyMode: mode.id }))
                      }
                      className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${active
                          ? 'border-accent bg-accent-soft text-accent-ink'
                          : 'border-line bg-surface-2/40 text-muted hover:text-ink'
                        }`}
                    >
                      {mode.label}
                    </button>
                  );
                })}
              </div>

              {form.frequencyMode === 'weekly_days' && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {WEEKDAY_OPTIONS.map((wd) => {
                    const selected = form.daysOfWeek.includes(wd.day);
                    return (
                      <button
                        key={wd.day}
                        type="button"
                        onClick={() => toggleFormDay(wd.day)}
                        title={wd.label}
                        className={`h-8 w-9 cursor-pointer rounded-lg border text-xs font-bold transition-colors ${selected
                            ? 'border-accent bg-accent text-accent-on'
                            : 'border-line bg-surface-2/40 text-muted hover:text-ink'
                          }`}
                      >
                        {wd.short}
                      </button>
                    );
                  })}
                </div>
              )}

              {form.frequencyMode === 'weekly_target' && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="text-xs text-muted">Veces por semana:</span>
                  <div className="flex gap-1.5">
                    {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, weeklyTarget: n }))}
                        className={`h-8 w-8 cursor-pointer rounded-lg border text-xs font-bold tabular-nums transition-colors ${form.weeklyTarget === n
                            ? 'border-accent bg-accent text-accent-on'
                            : 'border-line bg-surface-2/40 text-muted hover:text-ink'
                          }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div>
              <span className="block text-xs font-bold text-ink">Color</span>
              <div className="mt-2 flex flex-wrap gap-2.5">
                {CARD_COLOR_OPTIONS.map((opt) => {
                  const selected = form.color === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, color: opt.id }))}
                      title={opt.label}
                      aria-label={`Color ${opt.label}`}
                      className={`grid h-8 w-8 cursor-pointer place-items-center rounded-full transition-transform ${SWATCH_BG[opt.id]
                        } ${selected
                          ? 'scale-110 ring-2 ring-ink ring-offset-2 ring-offset-surface'
                          : 'hover:scale-105'
                        }`}
                    >
                      {selected && (
                        <Icon
                          name="check"
                          size={14}
                          className={ACCENT_THEMES[opt.id].onSwatch}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 rounded-2xl border border-line/70 bg-surface-2/30 p-4 md:grid-cols-2">
            <div>
              <label className="block text-xs font-bold text-ink">
                Mínimo viable (piso)
              </label>
              <div className="mt-1.5 flex gap-2">
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={form.minTarget}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, minTarget: e.target.value }))
                  }
                  placeholder="Ej. 10"
                  className="w-24 rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-accent"
                />
                <input
                  type="text"
                  maxLength={24}
                  value={form.minUnit}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, minUnit: e.target.value }))
                  }
                  placeholder="min"
                  className="w-24 rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-accent"
                />
              </div>
              <p className="mt-1 text-[0.65rem] text-muted">
                Se registra como piso válido y cuenta para la adherencia.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-ink">
                Ventana horaria sugerida
              </label>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {HABIT_WINDOW_OPTIONS.map((option) => {
                  const active = form.windowOfDay === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() =>
                        setForm((p) => ({ ...p, windowOfDay: option.id }))
                      }
                      title={option.hint}
                      className={`cursor-pointer rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                        active
                          ? 'border-medium bg-medium-soft text-medium'
                          : 'border-line bg-surface text-muted hover:text-ink'
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-ink">
                Ancla o recordatorio
              </label>
              <input
                type="text"
                maxLength={140}
                value={form.anchorHint}
                onChange={(e) =>
                  setForm((p) => ({ ...p, anchorHint: e.target.value }))
                }
                placeholder="Ej. Después de cenar, con el libro a mano"
                className="mt-1.5 w-full rounded-xl border border-line bg-surface px-3.5 py-2 text-sm text-ink outline-none focus:border-accent"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-ink">
                  Nota de transición
                </label>
                <input
                  type="text"
                  maxLength={180}
                  value={form.transitionNote}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, transitionNote: e.target.value }))
                  }
                  placeholder="Ej. Hasta suscripción de gimnasio"
                  className="mt-1.5 w-full rounded-xl border border-line bg-surface px-3.5 py-2 text-sm text-ink outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-ink">
                  Pausar hasta
                </label>
                <input
                  type="date"
                  value={form.pausedUntil}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, pausedUntil: e.target.value }))
                  }
                  className="mt-1.5 w-full rounded-xl border border-line bg-surface px-3.5 py-2 text-sm text-ink outline-none focus:border-accent"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="submit"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-5 py-2 text-xs font-bold text-accent-on shadow-sm transition-all hover:brightness-110"
            >
              <Icon name="check" size={15} />
              {editingHabit ? 'Guardar cambios' : 'Crear hábito'}
            </button>
          </div>
        </form>
      )}

      {/* FILTRO ACTIVO / ARCHIVADOS + ENLACES RÁPIDOS A OTROS MÓDULOS */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setShowArchived(false)}
            className={`cursor-pointer rounded-xl px-3.5 py-1.5 text-xs font-bold transition-colors ${!showArchived
                ? 'bg-accent text-accent-on'
                : 'border border-line bg-surface text-muted hover:text-ink'
              }`}
          >
            Activos ({activeHabits.length})
          </button>
          <button
            type="button"
            onClick={() => setShowArchived(true)}
            className={`cursor-pointer rounded-xl px-3.5 py-1.5 text-xs font-bold transition-colors ${showArchived
                ? 'bg-accent text-accent-on'
                : 'border border-line bg-surface text-muted hover:text-ink'
              }`}
          >
            Archivados ({archivedHabits.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setView('tareas')}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-1.5 font-semibold text-muted transition hover:bg-surface-2 hover:text-ink"
          >
            <Icon name="check" size={14} />
            <span>Ir a Mis Tareas</span>
          </button>
          <button
            type="button"
            onClick={() => setView('finance')}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-1.5 font-semibold text-muted transition hover:bg-surface-2 hover:text-ink"
          >
            <Icon name="wallet" size={14} />
            <span>Ir a Mis Finanzas</span>
          </button>
          <button
            type="button"
            onClick={() => setView('hogar')}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-1.5 font-semibold text-muted transition hover:bg-surface-2 hover:text-ink"
          >
            <Icon name="home" size={14} />
            <span>Ir a Mi Hogar</span>
          </button>
        </div>
      </div>

      {/* LISTADO DE HÁBITOS */}
      {visibleHabits.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-line bg-surface/60 p-10 text-center">
          <p className="text-sm font-bold text-ink">
            {showArchived
              ? 'No tenés hábitos archivados.'
              : 'Todavía no cargaste hábitos.'}
          </p>
          <p className="mt-1 text-xs text-muted">
            {showArchived
              ? 'Los hábitos que archives aparecerán acá para poder restaurarlos.'
              : 'Creá tu primer hábito diario o semanal para empezar a registrar rachas.'}
          </p>
          {!showArchived && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={openCreateForm}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-bold text-accent-on"
              >
                <Icon name="check" size={15} />
                Crear primer hábito
              </button>
              {!starterHabitsDismissed && habits.length === 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => loadStarterHabits()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-surface px-4 py-2 text-xs font-bold text-ink transition-colors hover:bg-surface-2"
                  >
                    <Icon name="sparkles" size={15} className="text-accent" />
                    Cargar hábitos base
                  </button>
                  <button
                    type="button"
                    onClick={dismissStarterHabits}
                    className="cursor-pointer rounded-xl px-3 py-2 text-xs font-semibold text-muted hover:text-ink"
                  >
                    Descartar sugerencia
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {visibleHabits.map((habit) => {
            const stats = computeHabitStats(habit, today);
            const accent = ACCENT_THEMES[habit.color];
            const isExpanded = expandedHabitId === habit.id;
            const completedSet = new Set(habit.completedDates);
            const createdKey = toLocalDateKey(new Date(habit.createdAt));
            const modeToday = getHabitDayMode(habit, todayKey);
            const skipReasonToday =
              modeToday === 'skipped' ? getHabitSkipReason(habit, todayKey) : null;
            const missedAlert = getHabitMissedAlert(habit, today);
            const pausedToday = isHabitPausedToday(habit, today);
            const minLabel = formatHabitMinTarget(habit);

            const rangeMode: CalendarRangeMode =
              rangeByHabit[habit.id] ?? getDefaultRangeForHabit(habit);
            const months = buildHabitMonths(
              habit,
              today,
              todayKey,
              rangeMode === 'quarter' ? 3 : 1,
            );

            return (
              <article
                key={habit.id}
                className="flex flex-col justify-between gap-4 rounded-3xl border border-line bg-surface p-5 shadow-soft"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      aria-hidden="true"
                      className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl ${accent.tile}`}
                    >
                      <Icon name="calendar" size={18} />
                    </span>
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-bold text-ink">
                        {habit.name}
                      </h3>
                      {habit.description && (
                        <p className="mt-0.5 text-xs text-muted">
                          {habit.description}
                        </p>
                      )}
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-[0.68rem] font-semibold text-muted">
                        <span className="rounded-full bg-surface-2 px-2.5 py-0.5">
                          {formatFrequencyLabel(habit)}
                        </span>
                        <span className="rounded-full bg-surface-2 px-2.5 py-0.5">
                          Ventana: {getHabitWindowLabel(habit.windowOfDay)}
                        </span>
                        {minLabel && (
                          <span className="rounded-full bg-medium-soft px-2.5 py-0.5 text-medium">
                            Mínimo viable: {minLabel}
                          </span>
                        )}
                        <span className="rounded-full bg-surface-2 px-2.5 py-0.5 tabular-nums">
                          Semana: {stats.weeklyProgress?.done ?? 0}/
                          {stats.weeklyProgress?.target ?? 7}
                        </span>
                        <span className="rounded-full bg-surface-2 px-2.5 py-0.5 tabular-nums">
                          Racha actual: {stats.currentStreak}d
                        </span>
                        <span className="rounded-full bg-surface-2 px-2.5 py-0.5 tabular-nums">
                          Mejor: {stats.bestStreak}d
                        </span>
                        <span className="rounded-full bg-surface-2 px-2.5 py-0.5 tabular-nums">
                          14d: {stats.last14Rate}% · piso {stats.floorRate14}%
                        </span>
                        <span className="rounded-full bg-surface-2 px-2.5 py-0.5 tabular-nums">
                          30d: {stats.last30Rate}% · piso {stats.floorRate30}%
                        </span>
                        {pausedToday && (
                          <button
                            type="button"
                            onClick={() =>
                              updateHabit(habit.id, {
                                pausedUntil: undefined,
                                pausedFrom: undefined,
                              })
                            }
                            className="cursor-pointer rounded-full bg-medium-soft px-2.5 py-0.5 text-medium transition hover:brightness-95"
                          >
                            En pausa hasta {formatHabitShortDate(habit.pausedUntil ?? '')} · Reanudar
                          </button>
                        )}
                      </div>
                      {habit.anchorHint && (
                        <p className="mt-1.5 text-[0.68rem] text-muted">
                          Ancla: {habit.anchorHint}
                        </p>
                      )}
                      {habit.transitionNote && (
                        <p className="mt-1 text-[0.68rem] font-semibold text-medium">
                          {habit.transitionNote}
                        </p>
                      )}
                    </div>
                  </div>

                  {!habit.archived && (
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (modeToday === 'full') {
                            clearHabitCompletion(habit.id, todayKey);
                          } else {
                            setHabitCompletion(habit.id, todayKey, 'full');
                          }
                        }}
                        aria-pressed={modeToday === 'full'}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-2xl border px-3.5 py-2 text-xs font-bold transition-all ${modeToday === 'full'
                            ? ACTIVE_CHECK_TONE[habit.color]
                            : 'border-line bg-surface-2/60 text-ink hover:border-line-strong'
                          }`}
                      >
                        <Icon name="check" size={15} />
                        Cumplido
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (modeToday === 'minimum') {
                            clearHabitCompletion(habit.id, todayKey);
                          } else {
                            setHabitCompletion(habit.id, todayKey, 'minimum');
                          }
                        }}
                        aria-pressed={modeToday === 'minimum'}
                        title={minLabel ? `Piso: ${minLabel}` : 'Registrar mínimo viable'}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-2xl border px-3.5 py-2 text-xs font-bold transition-all ${modeToday === 'minimum'
                            ? 'border-medium bg-medium-soft text-medium'
                            : 'border-line bg-surface-2/60 text-ink hover:border-line-strong'
                          }`}
                      >
                        <Icon name="sparkles" size={14} />
                        Mínimo viable
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSkipPickerId(skipPickerId === habit.id ? null : habit.id)
                        }
                        aria-expanded={skipPickerId === habit.id}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-2xl border px-3 py-2 text-xs font-bold transition-all ${modeToday === 'skipped'
                            ? 'border-danger/40 bg-danger-soft/60 text-danger'
                            : 'border-line bg-surface-2/60 text-muted hover:border-line-strong hover:text-ink'
                          }`}
                      >
                        <Icon name="cancel" size={14} />
                        {modeToday === 'skipped' ? 'Omitido hoy' : 'Omitir hoy'}
                      </button>
                    </div>
                  )}
                </div>

                {!habit.archived && missedAlert && (
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3.5 py-2 text-xs font-semibold ${missedAlert.tone === 'red'
                        ? 'border-danger/40 bg-danger-soft/50 text-danger'
                        : 'border-medium/40 bg-medium-soft/50 text-medium'
                      }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Icon name="bell" size={14} />
                      {missedAlert.label} · {missedAlert.detail}
                    </span>
                    {modeToday !== 'full' && modeToday !== 'minimum' && (
                      <button
                        type="button"
                        onClick={() =>
                          setHabitCompletion(habit.id, todayKey, 'minimum')
                        }
                        className="cursor-pointer rounded-xl border border-current/30 bg-surface px-3 py-1 text-[0.68rem] font-bold text-ink transition hover:bg-surface-2"
                      >
                        Hacer mínimo viable
                      </button>
                    )}
                  </div>
                )}

                {!habit.archived && modeToday === 'skipped' && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-danger/30 bg-danger-soft/35 px-3.5 py-2 text-xs font-semibold text-danger">
                    <span>
                      Hoy se omitió · Motivo: {formatHabitSkipReason(skipReasonToday)}
                    </span>
                    <button
                      type="button"
                      onClick={() => clearHabitCompletion(habit.id, todayKey)}
                      className="cursor-pointer rounded-xl border border-danger/30 bg-surface px-3 py-1 text-[0.68rem] font-bold text-ink transition hover:bg-surface-2"
                    >
                      Deshacer
                    </button>
                  </div>
                )}

                {!habit.archived && skipPickerId === habit.id && (
                  <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-surface-2/40 px-3.5 py-2.5 text-xs">
                    <span className="font-bold text-ink">Motivo al omitir hoy:</span>
                    {HABIT_SKIP_REASON_OPTIONS.map((reason) => (
                      <button
                        key={reason.id}
                        type="button"
                        onClick={() => {
                          setHabitCompletion(habit.id, todayKey, 'skipped', reason.id);
                          setSkipPickerId(null);
                        }}
                        className="cursor-pointer rounded-xl border border-line bg-surface px-2.5 py-1 text-[0.68rem] font-semibold text-muted transition hover:border-line-strong hover:text-ink"
                      >
                        {reason.label}
                      </button>
                    ))}
                  </div>
                )}

                {/* BARRA DE ACCIONES + CALENDARIO CON CHECKBOXES */}
                <div className="border-t border-line/70 pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedHabitId(isExpanded ? null : habit.id)
                        }
                        className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-muted hover:text-ink"
                      >
                        <Icon
                          name="chevron"
                          size={14}
                          className={`transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                        />
                        {isExpanded ? 'Ocultar calendario' : 'Ver calendario'}
                      </button>

                      {isExpanded && (
                        <div className="ml-1 inline-flex rounded-lg border border-line bg-surface-2/50 p-0.5 text-[0.68rem]">
                          <button
                            type="button"
                            onClick={() =>
                              setRangeByHabit((prev) => ({
                                ...prev,
                                [habit.id]: 'month',
                              }))
                            }
                            className={`cursor-pointer rounded-md px-2 py-0.5 font-semibold transition-colors ${rangeMode === 'month'
                                ? 'bg-surface text-ink shadow-xs'
                                : 'text-muted hover:text-ink'
                              }`}
                          >
                            Mes actual
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setRangeByHabit((prev) => ({
                                ...prev,
                                [habit.id]: 'quarter',
                              }))
                            }
                            className={`cursor-pointer rounded-md px-2 py-0.5 font-semibold transition-colors ${rangeMode === 'quarter'
                                ? 'bg-surface text-ink shadow-xs'
                                : 'text-muted hover:text-ink'
                              }`}
                          >
                            Trimestre (3m)
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditForm(habit)}
                        className="cursor-pointer rounded-lg px-2 py-1 text-xs font-semibold text-muted hover:bg-surface-2 hover:text-ink"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleHabitArchived(habit.id)}
                        className="cursor-pointer rounded-lg px-2 py-1 text-xs font-semibold text-muted hover:bg-surface-2 hover:text-ink"
                      >
                        {habit.archived ? 'Restaurar' : 'Archivar'}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteHabit(habit.id)}
                        className="cursor-pointer rounded-lg px-2 py-1 text-xs font-semibold text-danger hover:bg-danger-soft"
                      >
                        Eliminar
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="mt-3.5 space-y-2.5">
                      <div
                        className={`grid grid-cols-1 gap-3 ${rangeMode === 'quarter'
                            ? 'md:grid-cols-3'
                            : 'max-w-md'
                          }`}
                      >
                        {months.map((month) => {
                          const completedInMonth = month.cells.filter(
                            (c) => c && !c.isFuture && completedSet.has(c.key),
                          ).length;
                          const minimumInMonth = month.cells.filter((c) => {
                            if (!c || c.isFuture) return false;
                            return getHabitDayMode(habit, c.key) === 'minimum';
                          }).length;
                          const monthTarget =
                            habit.frequencyMode === 'weekly_target'
                              ? Math.max(
                                1,
                                Math.round(
                                  (habit.weeklyTarget / 7) *
                                  month.elapsedScheduledDays,
                                ),
                              )
                              : month.elapsedScheduledDays;
                          const monthRate = Math.min(
                            100,
                            Math.round((completedInMonth / monthTarget) * 100),
                          );

                          return (
                            <div
                              key={month.monthId}
                              className="flex flex-col justify-between rounded-2xl border border-line bg-surface-2/30 p-3"
                            >
                              <div>
                                <div className="mb-2 flex items-center justify-between gap-2">
                                  <h4 className="text-xs font-bold text-ink">
                                    {month.title}
                                  </h4>
                                  <span className="text-[0.65rem] font-bold text-muted tabular-nums">
                                    {monthRate}%
                                  </span>
                                </div>

                                <div className="mb-1.5 grid grid-cols-7 gap-1 text-center">
                                  {WEEKDAY_HEADERS.map((wd) => (
                                    <span
                                      key={wd}
                                      className="text-[0.6rem] font-bold text-muted"
                                    >
                                      {wd}
                                    </span>
                                  ))}
                                </div>

                                <div className="grid grid-cols-7 gap-1">
                                  {month.cells.map((cell, idx) => {
                                    if (!cell) {
                                      return (
                                        <span
                                          key={`empty-${month.monthId}-${idx}`}
                                          aria-hidden="true"
                                          className="h-6"
                                        />
                                      );
                                    }

                                    const dayMode = getHabitDayMode(habit, cell.key);
                                    const done = dayMode === 'full' || dayMode === 'minimum';
                                    const isMinimum = dayMode === 'minimum';
                                    const isSkipped = dayMode === 'skipped';
                                    const beforeCreation =
                                      cell.key < createdKey && !done && !isSkipped;
                                    const disabled =
                                      habit.archived ||
                                      cell.isFuture ||
                                      beforeCreation;

                                    const statusText = cell.isFuture
                                      ? 'Día futuro'
                                      : beforeCreation
                                        ? 'Anterior al inicio del hábito'
                                        : isSkipped
                                          ? `Omitido (${formatHabitSkipReason(
                                              getHabitSkipReason(habit, cell.key),
                                            )})`
                                          : done
                                            ? isMinimum
                                              ? 'Mínimo viable'
                                              : 'Completado'
                                            : cell.isScheduled
                                              ? 'Sin marcar'
                                              : 'Día libre';

                                    return (
                                      <button
                                        key={cell.key}
                                        type="button"
                                        disabled={disabled}
                                        onClick={() =>
                                          toggleHabitDate(habit.id, cell.key)
                                        }
                                        title={`${cell.isToday ? 'Hoy · ' : ''}${cell.label} · ${statusText}`}
                                        aria-label={`${cell.isToday ? 'Hoy, ' : ''}${cell.label}, ${statusText}`}
                                        aria-pressed={done}
                                        className={`flex h-6 items-center justify-center rounded-md border transition-all ${disabled
                                            ? 'cursor-default opacity-35'
                                            : 'cursor-pointer hover:scale-105'
                                          } ${done
                                            ? isMinimum
                                              ? 'border-medium bg-medium-soft text-medium ring-1 ring-medium/50'
                                              : ACTIVE_CHECK_TONE[habit.color]
                                            : isSkipped
                                              ? 'border-danger/40 bg-danger-soft/60 text-danger'
                                              : cell.isScheduled
                                                ? 'border-line bg-surface/80 text-muted hover:border-line-strong'
                                                : 'border-dashed border-line/60 bg-transparent text-muted/60'
                                          } ${cell.isToday
                                            ? 'ring-2 ring-ink ring-offset-1 ring-offset-surface'
                                            : ''
                                          }`}
                                      >
                                        {done ? (
                                          <Icon name="check" size={12} />
                                        ) : isSkipped ? (
                                          <Icon name="cancel" size={12} />
                                        ) : (
                                          <span
                                            aria-hidden="true"
                                            className="h-3 w-3 rounded-[3px] border border-current/45"
                                          />
                                        )}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              <p className="mt-2.5 border-t border-line/60 pt-2 text-[0.66rem] font-semibold text-muted tabular-nums">
                                Completado: {completedInMonth}/{monthTarget} · Piso:{' '}
                                {minimumInMonth}
                              </p>
                            </div>
                          );
                        })}
                      </div>

                      <p className="text-[0.65rem] text-muted">
                        {habit.archived
                          ? 'Restaurá el hábito para modificar días.'
                          : 'Tocá cualquier checkbox habilitado para alternar su check-in.'}
                      </p>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}