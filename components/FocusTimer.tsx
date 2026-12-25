'use client';

import {
  useEffect,
  useId,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';
import { useHabits, useStudies, useToast } from '@/state/AppProvider';
import {
  formatHabitMinTarget,
  getHabitDayMode,
  isHabitPausedToday,
  isHabitScheduledOnDate,
  toHabitDateKey,
} from '@/lib/habits';
import {
  POMODORO_PRESETS,
  formatPomodoroClock,
  getPomodoroPreset,
  getPomodoroProgress,
  type PomodoroHabitMode,
  type PomodoroTimerState,
} from '@/lib/pomodoro';
import {
  dismissPomodoroCompletion,
  getPomodoroServerSnapshot,
  getPomodoroSnapshot,
  markPomodoroHabit,
  markPomodoroSessionLogged,
  pausePomodoro,
  resetPomodoro,
  selectPomodoroPreset,
  setPomodoroSoundEnabled,
  skipPomodoroBreak,
  startPomodoro,
  subscribePomodoro,
  updatePomodoroLinks,
} from '@/lib/pomodoroStore';
import { Icon } from './Icon';

const PRIMARY_BUTTON =
  'inline-flex min-h-[36px] cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-accent px-3.5 text-xs font-bold text-accent-on shadow-sm transition-all hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40';
const SECONDARY_BUTTON =
  'inline-flex min-h-[34px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink transition-colors hover:border-line-strong hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40';
const HABIT_BUTTON =
  'inline-flex min-h-[32px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-line bg-surface-2/60 px-2.5 text-[0.68rem] font-bold text-ink transition-colors hover:border-line-strong hover:bg-surface-2';
const HABIT_FULL_BUTTON =
  'inline-flex min-h-[32px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-low bg-low px-2.5 text-[0.68rem] font-bold text-white shadow-sm transition-all';
const HABIT_MINIMUM_BUTTON =
  'inline-flex min-h-[32px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-medium bg-medium-soft px-2.5 text-[0.68rem] font-bold text-medium transition-all';
const SELECT_CLASS =
  'min-h-[34px] w-full cursor-pointer rounded-xl border border-line bg-surface-2/60 px-2.5 text-xs font-semibold text-ink outline-none transition-colors focus:border-accent focus:ring-4 focus:ring-accent/20 disabled:cursor-not-allowed disabled:opacity-50';

function formatCompletedTime(timestamp: number): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('es-AR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getStatusLabel(timer: PomodoroTimerState): string {
  if (timer.phase === 'break') {
    if (timer.status === 'running') return 'Descanso en curso';
    if (timer.status === 'paused') return 'Descanso en pausa';
    return 'Descanso listo';
  }
  if (timer.status === 'running') return 'Enfoque en curso';
  if (timer.status === 'paused') return 'Enfoque en pausa';
  return 'Enfoque listo';
}

function getPrimaryLabel(timer: PomodoroTimerState): string {
  if (timer.status === 'running') return 'Pausar';
  if (timer.status === 'paused') return 'Reanudar';
  return timer.phase === 'break' ? 'Iniciar descanso' : 'Iniciar';
}

export interface FocusTimerProps {
  variant?: 'panel' | 'compact';
  defaultExpanded?: boolean;
  className?: string;
}

export function FocusTimer({
  variant = 'panel',
  defaultExpanded = false,
  className = '',
}: FocusTimerProps) {
  const snapshot = useSyncExternalStore(
    subscribePomodoro,
    getPomodoroSnapshot,
    getPomodoroServerSnapshot,
  );
  const { timer, remainingSec, completion, lastSession, soundEnabled } = snapshot;
  const { courses, checkpoints, addSession } = useStudies();
  const { habits, setHabitCompletion, clearHabitCompletion } = useHabits();
  const { showToast } = useToast();

  const [expanded, setExpanded] = useState(defaultExpanded);
  const bodyId = useId();
  const todayKey = toHabitDateKey(new Date());

  const activeHabits = useMemo(
    () => habits.filter((habit) => !habit.archived),
    [habits],
  );

  const preset = getPomodoroPreset(timer.presetId);
  const progress = getPomodoroProgress(timer, remainingSec);
  const isRunning = timer.status === 'running';

  useEffect(() => {
    const linkedStillActive =
      timer.linkedHabitId &&
      activeHabits.some((habit) => habit.id === timer.linkedHabitId);

    if (linkedStillActive) return;

    if (activeHabits.length === 0) {
      if (timer.linkedHabitId) updatePomodoroLinks({ linkedHabitId: null });
      return;
    }

    const now = new Date();
    const today = toHabitDateKey(now);
    const preferred =
      activeHabits.find(
        (habit) =>
          isHabitScheduledOnDate(habit, now) &&
          !isHabitPausedToday(habit, now) &&
          getHabitDayMode(habit, today) === null,
      ) ??
      activeHabits.find(
        (habit) => getHabitDayMode(habit, today) === null,
      ) ??
      activeHabits[0];

    updatePomodoroLinks({ linkedHabitId: preferred.id });
  }, [activeHabits, timer.linkedHabitId]);

  const linkedCourse = courses.find(
    (course) => course.id === timer.linkedCourseId,
  );
  const linkedCheckpoint = checkpoints.find(
    (checkpoint) =>
      checkpoint.id === timer.linkedCheckpointId &&
      (!linkedCourse || checkpoint.courseId === linkedCourse.id),
  );
  const selectedCourseId = linkedCourse?.id ?? '';
  const selectedCheckpointId = linkedCheckpoint?.id ?? '';
  const courseCheckpoints = checkpoints.filter(
    (checkpoint) => checkpoint.courseId === selectedCourseId,
  );
  const selectedHabit = activeHabits.find(
    (habit) => habit.id === timer.linkedHabitId,
  );
  const selectedHabitMode = selectedHabit
    ? getHabitDayMode(selectedHabit, todayKey)
    : null;

  const completionCourse = completion?.courseId
    ? courses.find((course) => course.id === completion.courseId)
    : undefined;
  const completionCheckpoints = completionCourse
    ? checkpoints.filter(
        (checkpoint) => checkpoint.courseId === completionCourse.id,
      )
    : [];
  const completionCheckpoint =
    completion && completionCourse
      ? completionCheckpoints.find(
          (checkpoint) => checkpoint.id === completion.checkpointId,
        )
      : undefined;
  const completionHabitId = (() => {
    const candidate = completion?.habitId ?? timer.linkedHabitId;
    if (candidate && activeHabits.some((habit) => habit.id === candidate)) {
      return candidate;
    }
    const fallbackLinked = activeHabits.find(
      (habit) => habit.id === timer.linkedHabitId,
    );
    return fallbackLinked?.id ?? activeHabits[0]?.id ?? '';
  })();
  const completionHabit = activeHabits.find(
    (habit) => habit.id === completionHabitId,
  );
  const completionHabitMode = completionHabit
    ? getHabitDayMode(completionHabit, todayKey)
    : null;

  const handlePrimary = () => {
    if (isRunning) pausePomodoro();
    else startPomodoro();
  };

  const handleCourseChange = (value: string) => {
    const nextCheckpoints = value
      ? checkpoints.filter((checkpoint) => checkpoint.courseId === value)
      : [];
    const keepCheckpoint =
      timer.linkedCheckpointId &&
      nextCheckpoints.some(
        (checkpoint) => checkpoint.id === timer.linkedCheckpointId,
      )
        ? timer.linkedCheckpointId
        : null;
    updatePomodoroLinks({
      linkedCourseId: value || null,
      linkedCheckpointId: keepCheckpoint,
    });
  };

  const handleCheckpointChange = (value: string) => {
    updatePomodoroLinks({ linkedCheckpointId: value || null });
  };

  const handleHabitChange = (value: string) => {
    updatePomodoroLinks({ linkedHabitId: value || null });
  };

  const handleRegisterSession = () => {
    if (!completion || !completionCourse || completion.sessionLogged) return;
    addSession({
      courseId: completionCourse.id,
      ...(completionCheckpoint
        ? { checkpointId: completionCheckpoint.id }
        : {}),
      minutes: completion.focusMinutes,
      summary: `Bloque de enfoque Pomodoro de ${completion.focusMinutes} min.`,
    });
    markPomodoroSessionLogged();
    showToast(
      `Sesión de ${completion.focusMinutes} min registrada en Mis Estudios`,
    );
  };

  const handleMarkHabit = (mode: PomodoroHabitMode) => {
    if (!completionHabit) return;
    if (completionHabitMode === mode) {
      clearHabitCompletion(completionHabit.id, todayKey);
      markPomodoroHabit(completionHabit.id, null);
      showToast(`Hábito desmarcado: ${completionHabit.name}`);
      return;
    }
    setHabitCompletion(completionHabit.id, todayKey, mode);
    markPomodoroHabit(completionHabit.id, mode);
    showToast(
      mode === 'full'
        ? `Hábito cumplido: ${completionHabit.name}`
        : `Mínimo viable registrado: ${completionHabit.name}`,
    );
  };

  const breakTone = timer.phase === 'break';
  const phaseAccent = breakTone ? 'text-low' : 'text-accent-ink';
  const phaseBar = breakTone ? 'bg-low' : 'bg-accent';

  return (
    <section
      aria-label="Temporizador de enfoque Pomodoro"
      className={`${
        variant === 'panel'
          ? 'rounded-2xl border border-line bg-surface p-3 shadow-soft'
          : 'rounded-2xl border border-line bg-surface-2/40 px-3 py-2 shadow-sm'
      } ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
              breakTone
                ? 'bg-low-soft text-low'
                : 'bg-accent-soft text-accent-ink'
            }`}
          >
            <Icon name={breakTone ? 'sun' : 'clock'} size={16} />
          </span>
          <div className="min-w-0">
            <p className="text-[0.62rem] font-bold uppercase tracking-wider text-muted">
              {variant === 'panel' ? 'Enfoque Pomodoro' : 'Pomodoro'}
            </p>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="text-xs font-bold text-ink">
                {getStatusLabel(timer)}
              </span>
              <span className="text-[0.62rem] font-semibold text-muted">
                {preset.label} · {preset.focusMinutes}/{preset.breakMinutes} min
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <span
            role="timer"
            aria-live="off"
            className={`font-mono text-xl font-extrabold tracking-tight tabular-nums ${
              isRunning ? phaseAccent : 'text-ink'
            }`}
          >
            {formatPomodoroClock(remainingSec)}
          </span>
          <button
            type="button"
            onClick={handlePrimary}
            className={PRIMARY_BUTTON}
          >
            <Icon name={isRunning ? 'pause' : 'play'} size={13} />
            {getPrimaryLabel(timer)}
          </button>
          <button
            type="button"
            onClick={() => setExpanded((value) => !value)}
            aria-expanded={expanded}
            aria-controls={bodyId}
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-line bg-surface text-muted transition-colors hover:border-line-strong hover:text-ink"
          >
            <Icon
              name="chevron"
              size={15}
              className={`transition-transform ${expanded ? 'rotate-180' : ''}`}
            />
            <span className="sr-only">
              {expanded
                ? 'Ocultar controles del Pomodoro'
                : 'Mostrar controles del Pomodoro'}
            </span>
          </button>
        </div>
      </div>

      {(variant === 'panel' || expanded || isRunning) && (
        <div
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2"
          aria-hidden="true"
        >
          <div
            className={`h-full rounded-full transition-[width] duration-500 ${phaseBar}`}
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        </div>
      )}

      {completion && (
        <div
          role="status"
          aria-live="polite"
          className="mt-3 rounded-2xl border border-accent/30 bg-accent-soft/70 p-3"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[0.62rem] font-bold uppercase tracking-wider text-accent-ink">
                Bloque de enfoque completado
              </p>
              <p className="mt-0.5 text-sm font-bold text-ink">
                {completion.focusMinutes} min de foco ·{' '}
                {formatCompletedTime(completion.completedAt)}
              </p>
              <p className="mt-0.5 text-[0.66rem] font-medium text-muted">
                Registrá la sesión en Mis Estudios, marcá tu hábito o tomá el
                descanso.
              </p>
            </div>
            <button
              type="button"
              onClick={dismissPomodoroCompletion}
              aria-label="Ocultar aviso de bloque completado"
              className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-ink"
            >
              <Icon name="cancel" size={13} />
            </button>
          </div>

          <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
            <div className="rounded-xl border border-line bg-surface/85 p-2.5">
              <p className="text-[0.6rem] font-bold uppercase tracking-wider text-muted">
                Mis Estudios
              </p>
              {completionCourse ? (
                <>
                  <p className="mt-0.5 truncate text-xs font-bold text-ink">
                    {completionCourse.title}
                  </p>
                  {!completion.sessionLogged &&
                    completionCheckpoints.length > 0 && (
                      <select
                        aria-label="Checkpoint para la sesión de enfoque"
                        value={completionCheckpoint?.id ?? ''}
                        onChange={(event) =>
                          handleCheckpointChange(event.target.value)
                        }
                        className={`${SELECT_CLASS} mt-1`}
                      >
                        <option value="">Sin checkpoint</option>
                        {completionCheckpoints.map((checkpoint) => (
                          <option key={checkpoint.id} value={checkpoint.id}>
                            {checkpoint.completed ? '✓ ' : ''}
                            {checkpoint.order}. {checkpoint.title}
                          </option>
                        ))}
                      </select>
                    )}
                  {completion.sessionLogged && completionCheckpoint && (
                    <p className="mt-0.5 truncate text-[0.62rem] font-semibold text-muted">
                      Checkpoint: {completionCheckpoint.title}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={handleRegisterSession}
                    disabled={Boolean(completion.sessionLogged)}
                    className={`${SECONDARY_BUTTON} mt-1.5 w-full`}
                  >
                    <Icon
                      name={completion.sessionLogged ? 'check' : 'plus'}
                      size={13}
                    />
                    {completion.sessionLogged
                      ? 'Sesión registrada'
                      : `Registrar sesión (${completion.focusMinutes} min)`}
                  </button>
                </>
              ) : courses.length > 0 ? (
                <select
                  aria-label="Curso para vincular la sesión de enfoque"
                  value={selectedCourseId}
                  onChange={(event) => handleCourseChange(event.target.value)}
                  className={`${SELECT_CLASS} mt-1`}
                >
                  <option value="">Elegir curso...</option>
                  {courses.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.title}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="mt-1 text-[0.68rem] text-muted">
                  Creá un curso en Mis Estudios para registrar sesiones de
                  enfoque.
                </p>
              )}
            </div>

            <div className="rounded-xl border border-line bg-surface/85 p-2.5">
              <p className="text-[0.6rem] font-bold uppercase tracking-wider text-muted">
                Hábito activo
              </p>
              {completionHabit ? (
                <>
                  <p className="mt-0.5 truncate text-xs font-bold text-ink">
                    {completionHabit.name}
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleMarkHabit('full')}
                      aria-pressed={completionHabitMode === 'full'}
                      className={
                        completionHabitMode === 'full'
                          ? HABIT_FULL_BUTTON
                          : HABIT_BUTTON
                      }
                    >
                      <Icon name="check" size={12} />
                      Cumplido
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMarkHabit('minimum')}
                      aria-pressed={completionHabitMode === 'minimum'}
                      className={
                        completionHabitMode === 'minimum'
                          ? HABIT_MINIMUM_BUTTON
                          : HABIT_BUTTON
                      }
                    >
                      Mínimo viable
                    </button>
                  </div>
                </>
              ) : (
                <p className="mt-1 text-[0.68rem] text-muted">
                  Creá un hábito activo para vincularlo a tu bloque de enfoque.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {expanded && (
        <div
          id={bodyId}
          className="mt-3 space-y-3 border-t border-line pt-3"
        >
          <div className="space-y-1.5">
            <p className="text-[0.62rem] font-bold uppercase tracking-wider text-muted">
              Preset de enfoque
            </p>
            <div className="flex flex-wrap gap-1.5">
              {POMODORO_PRESETS.map((item) => {
                const active = item.id === timer.presetId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectPomodoroPreset(item.id)}
                    aria-pressed={active}
                    title={item.description}
                    className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-[0.68rem] font-bold transition-colors ${
                      active
                        ? 'border-accent bg-accent text-accent-on'
                        : 'border-line bg-surface-2/50 text-muted hover:border-line-strong hover:text-ink'
                    }`}
                  >
                    <span>{item.label}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[0.6rem] tabular-nums ${
                        active
                          ? 'bg-accent-on/20'
                          : 'bg-surface-3 text-muted'
                      }`}
                    >
                      {item.shortLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={resetPomodoro}
              className={SECONDARY_BUTTON}
            >
              <Icon name="refresh" size={13} />
              Reiniciar
            </button>
            {timer.phase === 'break' && (
              <button
                type="button"
                onClick={skipPomodoroBreak}
                className={SECONDARY_BUTTON}
              >
                <Icon name="chevron" size={13} className="-rotate-90" />
                Saltar descanso
              </button>
            )}
            <button
              type="button"
              onClick={() => setPomodoroSoundEnabled(!soundEnabled)}
              aria-pressed={soundEnabled}
              className={SECONDARY_BUTTON}
            >
              <Icon name={soundEnabled ? 'bell' : 'cancel'} size={13} />
              Aviso sonoro: {soundEnabled ? 'Sí' : 'No'}
            </button>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <div className="rounded-xl border border-line bg-surface-2/35 p-2.5">
              <p className="text-[0.62rem] font-bold uppercase tracking-wider text-muted">
                Mis Estudios
              </p>
              {courses.length === 0 ? (
                <p className="mt-1 text-[0.68rem] text-muted">
                  Creá un curso para vincular y registrar sesiones de enfoque.
                </p>
              ) : (
                <div className="mt-1.5 space-y-1.5">
                  <label className="block">
                    <span className="sr-only">Curso vinculado</span>
                    <select
                      value={selectedCourseId}
                      onChange={(event) =>
                        handleCourseChange(event.target.value)
                      }
                      className={SELECT_CLASS}
                    >
                      <option value="">Sin curso vinculado</option>
                      {courses.map((course) => (
                        <option key={course.id} value={course.id}>
                          {course.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  {selectedCourseId && (
                    <label className="block">
                      <span className="sr-only">Checkpoint vinculado</span>
                      <select
                        value={selectedCheckpointId}
                        onChange={(event) =>
                          handleCheckpointChange(event.target.value)
                        }
                        className={SELECT_CLASS}
                      >
                        <option value="">Sin checkpoint</option>
                        {courseCheckpoints.map((checkpoint) => (
                          <option key={checkpoint.id} value={checkpoint.id}>
                            {checkpoint.completed ? '✓ ' : ''}
                            {checkpoint.order}. {checkpoint.title}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-line bg-surface-2/35 p-2.5">
              <p className="text-[0.62rem] font-bold uppercase tracking-wider text-muted">
                Hábito activo
              </p>
              {activeHabits.length === 0 ? (
                <p className="mt-1 text-[0.68rem] text-muted">
                  No hay hábitos activos para vincular.
                </p>
              ) : (
                <div className="mt-1.5 space-y-1.5">
                  <label className="block">
                    <span className="sr-only">Hábito vinculado</span>
                    <select
                      value={selectedHabit?.id ?? ''}
                      onChange={(event) =>
                        handleHabitChange(event.target.value)
                      }
                      className={SELECT_CLASS}
                    >
                      {!selectedHabit && (
                        <option value="">Elegir hábito...</option>
                      )}
                      {activeHabits.map((habit) => (
                        <option key={habit.id} value={habit.id}>
                          {habit.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  {selectedHabit && (
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.62rem] font-semibold text-muted">
                      {formatHabitMinTarget(selectedHabit) && (
                        <span>
                          Mínimo: {formatHabitMinTarget(selectedHabit)}
                        </span>
                      )}
                      {selectedHabitMode && (
                        <span
                          className={
                            selectedHabitMode === 'full'
                              ? 'text-low'
                              : 'text-medium'
                          }
                        >
                          Hoy:{' '}
                          {selectedHabitMode === 'full'
                            ? 'Cumplido'
                            : 'Mínimo viable'}
                        </span>
                      )}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          {lastSession && !completion && (
            <p className="text-[0.65rem] font-semibold text-muted">
              Último bloque: {lastSession.focusMinutes} min ·{' '}
              {formatCompletedTime(lastSession.completedAt)}
              {lastSession.sessionLogged ? ' · Sesión registrada' : ''}
              {lastSession.habitMode
                ? ` · Hábito ${
                    lastSession.habitMode === 'full'
                      ? 'cumplido'
                      : 'mínimo viable'
                  }`
                : ''}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
