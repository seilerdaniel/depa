'use client';

import { useMemo, useState } from 'react';
import { useWorkout } from '@/state/AppProvider';
import type {
  EffortLevel,
  ExerciseSetLog,
  WorkoutFocus,
  WorkoutRoutine,
  WorkoutRoutineTemplateExercise,
  WorkoutSession,
} from '@/lib/types';
import { Icon } from './Icon';

type WorkoutTab = 'routines' | 'sessions' | 'progress';

const FOCUS_META: Record<WorkoutFocus, { label: string; badge: string }> = {
  fuerza: { label: 'Fuerza', badge: 'bg-accent-soft text-accent-ink' },
  movilidad: { label: 'Movilidad', badge: 'bg-medium-soft text-medium' },
  cardio: { label: 'Cardio', badge: 'bg-urgent-soft text-urgent' },
  full_body: { label: 'Full Body', badge: 'bg-low-soft text-low' },
};

const EFFORT_META: Record<EffortLevel, { label: string; badge: string }> = {
  suave: { label: 'Suave', badge: 'bg-low-soft text-low' },
  moderado: { label: 'Moderado', badge: 'bg-medium-soft text-medium' },
  intenso: { label: 'Intenso', badge: 'bg-danger-soft text-danger' },
};

function getTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function formatShortDate(isoDate: string): string {
  const parsed = Date.parse(`${isoDate}T12:00:00`);
  if (!Number.isFinite(parsed)) return isoDate;
  return new Intl.DateTimeFormat('es-AR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(parsed));
}

function makeLocalId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

interface DraftRoutineExercise {
  id: string;
  name: string;
  muscleGroup: string;
  targetSets: number;
  targetRepsOrTime: string;
  notes: string;
}

interface DraftSessionExercise {
  id: string;
  name: string;
  muscleGroup: string;
  notes: string;
  sets: ExerciseSetLog[];
}

export function WorkoutSection() {
  const {
    routines,
    sessions,
    isLoading,
    addRoutine,
    updateRoutine,
    deleteRoutine,
    toggleArchiveRoutine,
    addSession,
    updateSession,
    deleteSession,
    startSessionFromRoutine,
  } = useWorkout();

  const [tab, setTab] = useState<WorkoutTab>('routines');
  const [showArchived, setShowArchived] = useState(false);

  // Modal de Rutina
  const [routineModalOpen, setRoutineModalOpen] = useState(false);
  const [editingRoutineId, setEditingRoutineId] = useState<string | null>(null);
  const [routineName, setRoutineName] = useState('');
  const [routineFocus, setRoutineFocus] = useState<WorkoutFocus>('full_body');
  const [routineMinutes, setRoutineMinutes] = useState('45');
  const [routineEquipment, setRoutineEquipment] = useState('');
  const [routineExercises, setRoutineExercises] = useState<DraftRoutineExercise[]>([]);

  // Modal de Sesión
  const [sessionModalOpen, setSessionModalOpen] = useState(false);
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [sessionRoutineId, setSessionRoutineId] = useState<string | null>(null);
  const [sessionTitle, setSessionTitle] = useState('');
  const [sessionDate, setSessionDate] = useState(getTodayIso());
  const [sessionDuration, setSessionDuration] = useState('45');
  const [sessionEffort, setSessionEffort] = useState<EffortLevel>('moderado');
  const [sessionNotes, setSessionNotes] = useState('');
  const [sessionExercises, setSessionExercises] = useState<DraftSessionExercise[]>([]);

  const visibleRoutines = useMemo(
    () => routines.filter((r) => (showArchived ? true : !r.archived)),
    [routines, showArchived],
  );

  const sortedSessions = useMemo(
    () =>
      [...sessions].sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return b.createdAt - a.createdAt;
      }),
    [sessions],
  );

  const stats = useMemo(() => {
    const now = new Date();
    const sevenDaysAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6)
      .toISOString()
      .slice(0, 10);
    const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    const last7Sessions = sessions.filter((s) => s.date >= sevenDaysAgo);
    const monthSessions = sessions.filter((s) => s.date.startsWith(monthPrefix));
    const monthMinutes = monthSessions.reduce((acc, s) => acc + s.durationMinutes, 0);

    const muscleCounts = new Map<string, number>();
    for (const s of monthSessions) {
      for (const ex of s.exercises) {
        const key = ex.muscleGroup || 'General';
        muscleCounts.set(key, (muscleCounts.get(key) ?? 0) + 1);
      }
    }
    const topMuscles = Array.from(muscleCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    return {
      totalSessions: sessions.length,
      last7Count: last7Sessions.length,
      monthCount: monthSessions.length,
      monthMinutes,
      topMuscles,
    };
  }, [sessions]);

  // Helpers modal Rutina
  const openNewRoutineModal = () => {
    setEditingRoutineId(null);
    setRoutineName('');
    setRoutineFocus('full_body');
    setRoutineMinutes('45');
    setRoutineEquipment('');
    setRoutineExercises([
      {
        id: makeLocalId('rex'),
        name: '',
        muscleGroup: 'Full Body',
        targetSets: 3,
        targetRepsOrTime: '10-12 reps',
        notes: '',
      },
    ]);
    setRoutineModalOpen(true);
  };

  const openEditRoutineModal = (routine: WorkoutRoutine) => {
    setEditingRoutineId(routine.id);
    setRoutineName(routine.name);
    setRoutineFocus(routine.focus);
    setRoutineMinutes(String(routine.estimatedMinutes));
    setRoutineEquipment(routine.equipment.join(', '));
    setRoutineExercises(
      routine.exercises.length > 0
        ? routine.exercises.map((ex: WorkoutRoutineTemplateExercise) => ({ ...ex }))
        : [
            {
              id: makeLocalId('rex'),
              name: '',
              muscleGroup: 'General',
              targetSets: 3,
              targetRepsOrTime: '10-12 reps',
              notes: '',
            },
          ],
    );
    setRoutineModalOpen(true);
  };

  const handleSaveRoutine = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      name: routineName,
      focus: routineFocus,
      estimatedMinutes: Number(routineMinutes) || 45,
      equipment: routineEquipment
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
      exercises: routineExercises.map(({ name, muscleGroup, targetSets, targetRepsOrTime, notes }) => ({
        name,
        muscleGroup,
        targetSets,
        targetRepsOrTime,
        notes,
      })),
    };

    if (editingRoutineId) {
      updateRoutine(editingRoutineId, payload);
      setRoutineModalOpen(false);
      return;
    }

    const created = addRoutine(payload);
    if (created) setRoutineModalOpen(false);
  };

  // Helpers modal Sesión
  const openNewFreeSessionModal = () => {
    setEditingSessionId(null);
    setSessionRoutineId(null);
    setSessionTitle('');
    setSessionDate(getTodayIso());
    setSessionDuration('40');
    setSessionEffort('moderado');
    setSessionNotes('');
    setSessionExercises([
      {
        id: makeLocalId('sex'),
        name: '',
        muscleGroup: 'General',
        notes: '',
        sets: [{ id: makeLocalId('set'), reps: 10, completed: true }],
      },
    ]);
    setSessionModalOpen(true);
  };

  const openEditSessionModal = (session: WorkoutSession) => {
    setEditingSessionId(session.id);
    setSessionRoutineId(session.routineId);
    setSessionTitle(session.title);
    setSessionDate(session.date);
    setSessionDuration(String(session.durationMinutes));
    setSessionEffort(session.effort);
    setSessionNotes(session.notes);
    setSessionExercises(
      session.exercises.map((ex) => ({
        id: ex.id,
        name: ex.name,
        muscleGroup: ex.muscleGroup,
        notes: ex.notes,
        sets: ex.sets.map((st) => ({ ...st })),
      })),
    );
    setSessionModalOpen(true);
  };

  const handleStartRoutine = (routineId: string) => {
    const created = startSessionFromRoutine(routineId);
    if (created) {
      setTab('sessions');
      openEditSessionModal(created);
    }
  };

  const handleSaveSession = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      routineId: sessionRoutineId,
      title: sessionTitle,
      date: sessionDate,
      durationMinutes: Number(sessionDuration) || 40,
      effort: sessionEffort,
      notes: sessionNotes,
      exercises: sessionExercises.map((ex) => ({
        id: ex.id,
        name: ex.name,
        muscleGroup: ex.muscleGroup,
        notes: ex.notes,
        sets: ex.sets.map(({ id, reps, seconds, weightKg, completed }) => ({
          id,
          reps,
          seconds,
          weightKg,
          completed,
        })),
      })),
    };

    if (editingSessionId) {
      updateSession(editingSessionId, payload);
      setSessionModalOpen(false);
      return;
    }

    const created = addSession(payload);
    if (created) {
      setSessionModalOpen(false);
      setTab('sessions');
    }
  };

  if (isLoading) {
    return (
      <div className="rounded-3xl border border-line bg-surface p-8 text-center">
        <p className="animate-pulse text-sm font-medium text-muted">
          Cargando rutinas y entrenamientos...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* RESUMEN RÁPIDO */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-line bg-surface p-4 shadow-soft">
          <p className="text-[0.68rem] font-bold uppercase tracking-wider text-muted">
            Últimos 7 días
          </p>
          <p className="mt-1 text-2xl font-extrabold text-ink tabular-nums">
            {stats.last7Count} {stats.last7Count === 1 ? 'sesión' : 'sesiones'}
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4 shadow-soft">
          <p className="text-[0.68rem] font-bold uppercase tracking-wider text-muted">
            Sesiones este mes
          </p>
          <p className="mt-1 text-2xl font-extrabold text-accent-ink tabular-nums">
            {stats.monthCount}
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4 shadow-soft">
          <p className="text-[0.68rem] font-bold uppercase tracking-wider text-muted">
            Tiempo mensual
          </p>
          <p className="mt-1 text-2xl font-extrabold text-ink tabular-nums">
            {stats.monthMinutes} min
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4 shadow-soft">
          <p className="text-[0.68rem] font-bold uppercase tracking-wider text-muted">
            Rutinas activas
          </p>
          <p className="mt-1 text-2xl font-extrabold text-ink tabular-nums">
            {routines.filter((r) => !r.archived).length}
          </p>
        </div>
      </div>

      {/* BARRA DE PESTAÑAS + ACCIONES */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Vistas de entrenamiento" className="flex gap-1.5">
          {(
            [
              { id: 'routines', label: 'Mis Rutinas' },
              { id: 'sessions', label: `Historial (${sessions.length})` },
              { id: 'progress', label: 'Constancia' },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
                  active
                    ? 'bg-accent text-accent-on shadow-sm'
                    : 'border border-line bg-surface text-muted hover:border-line-strong hover:text-ink'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openNewFreeSessionModal}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-bold text-ink transition-colors hover:border-line-strong hover:bg-surface-2"
          >
            <Icon name="plus" size={14} className="text-accent" />
            Registrar sesión libre
          </button>

          <button
            type="button"
            onClick={openNewRoutineModal}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-bold text-accent-on shadow-sm transition-all hover:brightness-110"
          >
            <Icon name="plus" size={14} />
            Nueva rutina
          </button>
        </div>
      </div>

      {/* PESTAÑA 1: RUTINAS */}
      {tab === 'routines' && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
              Plantillas de entrenamiento ({visibleRoutines.length})
            </h3>
            {routines.some((r) => r.archived) && (
              <button
                type="button"
                onClick={() => setShowArchived((v) => !v)}
                className="cursor-pointer text-xs font-semibold text-accent-ink hover:underline"
              >
                {showArchived ? 'Ocultar archivadas' : 'Ver archivadas'}
              </button>
            )}
          </div>

          {visibleRoutines.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-line-strong bg-surface p-10 text-center">
              <p className="text-sm font-bold text-ink">Todavía no creaste rutinas en casa</p>
              <p className="mx-auto mt-1 max-w-md text-xs text-muted">
                Armá tus plantillas (Fuerza, Movilidad, Full Body o Cardio) con tus ejercicios y
                elementos disponibles en el departamento.
              </p>
              <button
                type="button"
                onClick={openNewRoutineModal}
                className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-bold text-accent-on"
              >
                <Icon name="plus" size={14} />
                Crear primera rutina
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {visibleRoutines.map((routine) => {
                const focusMeta = FOCUS_META[routine.focus];
                return (
                  <article
                    key={routine.id}
                    className={`flex flex-col justify-between rounded-3xl border border-line bg-surface p-5 shadow-soft ${
                      routine.archived ? 'opacity-65' : ''
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[0.62rem] font-bold uppercase ${focusMeta.badge}`}
                            >
                              {focusMeta.label}
                            </span>
                            <span className="text-xs font-semibold text-muted tabular-nums">
                              ~{routine.estimatedMinutes} min
                            </span>
                            {routine.archived && (
                              <span className="rounded-full bg-surface-3 px-2 py-0.5 text-[0.6rem] font-bold uppercase text-muted">
                                Archivada
                              </span>
                            )}
                          </div>
                          <h4 className="mt-2 text-lg font-bold text-ink">{routine.name}</h4>
                        </div>
                      </div>

                      {routine.equipment.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {routine.equipment.map((eq) => (
                            <span
                              key={eq}
                              className="rounded-lg border border-line bg-surface-2/60 px-2 py-0.5 text-[0.68rem] font-medium text-muted"
                            >
                              {eq}
                            </span>
                          ))}
                        </div>
                      )}

                      {routine.exercises.length > 0 && (
                        <ul className="mt-4 space-y-1.5 border-t border-line pt-3 text-xs">
                          {routine.exercises.map((ex) => (
                            <li
                              key={ex.id}
                              className="flex items-center justify-between gap-2 text-ink"
                            >
                              <span className="truncate font-medium">{ex.name}</span>
                              <span className="shrink-0 font-mono text-[0.7rem] text-muted">
                                {ex.targetSets} × {ex.targetRepsOrTime}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3.5">
                      <button
                        type="button"
                        onClick={() => handleStartRoutine(routine.id)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-3.5 py-2 text-xs font-bold text-accent-on transition-all hover:brightness-110"
                      >
                        <Icon name="check" size={14} />
                        Iniciar sesión hoy
                      </button>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditRoutineModal(routine)}
                          className="cursor-pointer rounded-xl border border-line bg-surface-2/60 px-2.5 py-1.5 text-xs font-semibold text-ink hover:border-line-strong"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleArchiveRoutine(routine.id)}
                          className="cursor-pointer rounded-xl border border-line bg-surface-2/60 px-2.5 py-1.5 text-xs font-semibold text-muted hover:text-ink"
                        >
                          {routine.archived ? 'Activar' : 'Archivar'}
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteRoutine(routine.id)}
                          aria-label={`Eliminar ${routine.name}`}
                          className="cursor-pointer rounded-xl border border-line bg-surface-2/60 px-2.5 py-1.5 text-xs font-semibold text-danger hover:bg-danger-soft/50"
                        >
                          Borrar
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* PESTAÑA 2: HISTORIAL DE SESIONES */}
      {tab === 'sessions' && (
        <section className="space-y-3">
          {sortedSessions.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-line-strong bg-surface p-10 text-center">
              <p className="text-sm font-bold text-ink">Aún no registraste sesiones</p>
              <p className="mt-1 text-xs text-muted">
                Iniciá una sesión desde tus rutinas o anotá un entrenamiento libre.
              </p>
            </div>
          ) : (
            sortedSessions.map((session) => {
              const effortMeta = EFFORT_META[session.effort];
              const completedSets = session.exercises.reduce(
                (acc, ex) => acc + ex.sets.filter((s) => s.completed).length,
                0,
              );
              const totalSets = session.exercises.reduce((acc, ex) => acc + ex.sets.length, 0);

              return (
                <article
                  key={session.id}
                  className="rounded-2xl border border-line bg-surface p-4 shadow-soft"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-muted tabular-nums">
                          {formatShortDate(session.date)}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[0.6rem] font-bold uppercase ${effortMeta.badge}`}
                        >
                          Esfuerzo {effortMeta.label}
                        </span>
                        <span className="text-xs font-semibold text-muted tabular-nums">
                          {session.durationMinutes} min
                        </span>
                        {totalSets > 0 && (
                          <span className="text-xs font-semibold text-accent-ink tabular-nums">
                            {completedSets}/{totalSets} series
                          </span>
                        )}
                      </div>
                      <h4 className="mt-1 text-base font-bold text-ink">{session.title}</h4>
                      {session.notes && (
                        <p className="mt-1 text-xs text-muted">{session.notes}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditSessionModal(session)}
                        className="cursor-pointer rounded-xl border border-line bg-surface-2/60 px-3 py-1.5 text-xs font-semibold text-ink hover:border-line-strong"
                      >
                        Detalle / Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteSession(session.id)}
                        className="cursor-pointer rounded-xl border border-line bg-surface-2/60 px-2.5 py-1.5 text-xs font-semibold text-danger hover:bg-danger-soft/50"
                      >
                        Borrar
                      </button>
                    </div>
                  </div>

                  {session.exercises.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
                      {session.exercises.map((ex) => {
                        const doneCount = ex.sets.filter((s) => s.completed).length;
                        return (
                          <span
                            key={ex.id}
                            className="rounded-xl border border-line bg-surface-2/40 px-2.5 py-1 text-[0.7rem] font-medium text-ink"
                          >
                            {ex.name}{' '}
                            <strong className="font-mono text-muted">
                              ({doneCount}/{ex.sets.length})
                            </strong>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </section>
      )}

      {/* PESTAÑA 3: CONSTANCIA Y DISTRIBUCIÓN */}
      {tab === 'progress' && (
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-3xl border border-line bg-surface p-5 shadow-soft">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
              Grupos trabajados este mes
            </h3>
            {stats.topMuscles.length === 0 ? (
              <p className="mt-4 text-xs text-muted">
                Registrá sesiones este mes para ver qué grupos musculares trabajaste más.
              </p>
            ) : (
              <ul className="mt-4 space-y-3">
                {stats.topMuscles.map(([group, count]) => {
                  const max = stats.topMuscles[0][1] || 1;
                  const pct = Math.round((count / max) * 100);
                  return (
                    <li key={group}>
                      <div className="flex justify-between text-xs font-bold text-ink">
                        <span>{group}</span>
                        <span className="tabular-nums text-muted">
                          {count} {count === 1 ? 'ejercicio' : 'ejercicios'}
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-surface-3">
                        <div
                          className="h-full rounded-full bg-accent"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="rounded-3xl border border-line bg-surface p-5 shadow-soft">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
              Resumen acumulado
            </h3>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between border-b border-line pb-2">
                <dt className="text-muted">Total histórico de sesiones</dt>
                <dd className="font-bold text-ink tabular-nums">{stats.totalSessions}</dd>
              </div>
              <div className="flex justify-between border-b border-line pb-2">
                <dt className="text-muted">Sesiones en últimos 7 días</dt>
                <dd className="font-bold text-low tabular-nums">{stats.last7Count}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Minutos acumulados en el mes</dt>
                <dd className="font-bold text-ink tabular-nums">{stats.monthMinutes} min</dd>
              </div>
            </dl>
          </div>
        </section>
      )}

      {/* MODAL CREAR / EDITAR RUTINA */}
      {routineModalOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
          onClick={() => setRoutineModalOpen(false)}
        >
          <form
            onSubmit={handleSaveRoutine}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <h3 className="text-base font-bold text-ink">
                {editingRoutineId ? 'Editar rutina' : 'Nueva rutina en casa'}
              </h3>
              <button
                type="button"
                onClick={() => setRoutineModalOpen(false)}
                className="grid h-8 w-8 cursor-pointer place-items-center rounded-full border border-line bg-surface-2 text-muted hover:text-ink"
              >
                <Icon name="cancel" size={15} />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-muted">
                    Nombre de la rutina
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Fuerza Tren Superior + Core"
                    value={routineName}
                    onChange={(e) => setRoutineName(e.target.value)}
                    className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2 text-sm font-semibold text-ink outline-none focus:border-accent"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-muted">Enfoque</label>
                  <select
                    value={routineFocus}
                    onChange={(e) => setRoutineFocus(e.target.value as WorkoutFocus)}
                    className="w-full rounded-xl border border-line bg-surface-2/50 px-3 py-2 text-sm font-semibold text-ink outline-none focus:border-accent"
                  >
                    {Object.entries(FOCUS_META).map(([key, meta]) => (
                      <option key={key} value={key}>
                        {meta.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-muted">
                    Duración estimada (min)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={240}
                    value={routineMinutes}
                    onChange={(e) => setRoutineMinutes(e.target.value)}
                    className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2 text-sm font-bold text-ink tabular-nums outline-none focus:border-accent"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-muted">
                    Equipamiento (separado por coma)
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. Colchoneta, Mancuernas, Banda elástica"
                    value={routineEquipment}
                    onChange={(e) => setRoutineEquipment(e.target.value)}
                    className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2 text-sm text-ink outline-none focus:border-accent"
                  />
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-muted">
                    Ejercicios de la plantilla
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setRoutineExercises((prev) => [
                        ...prev,
                        {
                          id: makeLocalId('rex'),
                          name: '',
                          muscleGroup: 'General',
                          targetSets: 3,
                          targetRepsOrTime: '10-12 reps',
                          notes: '',
                        },
                      ])
                    }
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-accent-soft px-2.5 py-1 text-xs font-bold text-accent-ink"
                  >
                    <Icon name="plus" size={13} />
                    Agregar ejercicio
                  </button>
                </div>

                {routineExercises.map((ex, idx) => (
                  <div
                    key={ex.id}
                    className="grid grid-cols-1 gap-2 rounded-2xl border border-line bg-surface-2/35 p-3 sm:grid-cols-12"
                  >
                    <input
                      type="text"
                      placeholder={`Ejercicio ${idx + 1} (ej. Flexiones)`}
                      value={ex.name}
                      onChange={(e) =>
                        setRoutineExercises((prev) =>
                          prev.map((item) =>
                            item.id === ex.id ? { ...item, name: e.target.value } : item,
                          ),
                        )
                      }
                      className="rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink sm:col-span-5"
                    />
                    <input
                      type="text"
                      placeholder="Zona (Pecho, Piernas...)"
                      value={ex.muscleGroup}
                      onChange={(e) =>
                        setRoutineExercises((prev) =>
                          prev.map((item) =>
                            item.id === ex.id ? { ...item, muscleGroup: e.target.value } : item,
                          ),
                        )
                      }
                      className="rounded-xl border border-line bg-surface px-3 py-1.5 text-xs text-ink sm:col-span-3"
                    />
                    <input
                      type="number"
                      min={1}
                      max={15}
                      value={ex.targetSets}
                      onChange={(e) =>
                        setRoutineExercises((prev) =>
                          prev.map((item) =>
                            item.id === ex.id
                              ? { ...item, targetSets: Number(e.target.value) || 1 }
                              : item,
                          ),
                        )
                      }
                      className="rounded-xl border border-line bg-surface px-2.5 py-1.5 text-xs font-bold text-ink tabular-nums sm:col-span-1"
                    />
                    <input
                      type="text"
                      placeholder="10-12 reps"
                      value={ex.targetRepsOrTime}
                      onChange={(e) =>
                        setRoutineExercises((prev) =>
                          prev.map((item) =>
                            item.id === ex.id
                              ? { ...item, targetRepsOrTime: e.target.value }
                              : item,
                          ),
                        )
                      }
                      className="rounded-xl border border-line bg-surface px-2.5 py-1.5 text-xs text-ink sm:col-span-2"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setRoutineExercises((prev) => prev.filter((item) => item.id !== ex.id))
                      }
                      aria-label="Quitar ejercicio"
                      className="grid place-items-center rounded-xl border border-line bg-surface px-2 py-1.5 text-xs font-bold text-danger sm:col-span-1"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-line px-5 py-3.5">
              <button
                type="button"
                onClick={() => setRoutineModalOpen(false)}
                className="cursor-pointer rounded-xl border border-line bg-surface px-4 py-2 text-xs font-bold text-muted hover:text-ink"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="cursor-pointer rounded-xl bg-accent px-4 py-2 text-xs font-bold text-accent-on hover:brightness-110"
              >
                Guardar rutina
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL REGISTRAR / EDITAR SESIÓN */}
      {sessionModalOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
          onClick={() => setSessionModalOpen(false)}
        >
          <form
            onSubmit={handleSaveSession}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <h3 className="text-base font-bold text-ink">
                {editingSessionId ? 'Detalle de sesión' : 'Registrar sesión de entrenamiento'}
              </h3>
              <button
                type="button"
                onClick={() => setSessionModalOpen(false)}
                className="grid h-8 w-8 cursor-pointer place-items-center rounded-full border border-line bg-surface-2 text-muted hover:text-ink"
              >
                <Icon name="cancel" size={15} />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-muted">Título</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Circuito Full Body en casa"
                    value={sessionTitle}
                    onChange={(e) => setSessionTitle(e.target.value)}
                    className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2 text-sm font-semibold text-ink outline-none focus:border-accent"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-muted">Fecha</label>
                  <input
                    type="date"
                    value={sessionDate}
                    onChange={(e) => setSessionDate(e.target.value)}
                    className="w-full rounded-xl border border-line bg-surface-2/50 px-3 py-2 text-sm font-semibold text-ink outline-none focus:border-accent"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-muted">
                    Duración (minutos)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={300}
                    value={sessionDuration}
                    onChange={(e) => setSessionDuration(e.target.value)}
                    className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2 text-sm font-bold text-ink tabular-nums outline-none focus:border-accent"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-muted">
                    Sensación de esfuerzo
                  </label>
                  <select
                    value={sessionEffort}
                    onChange={(e) => setSessionEffort(e.target.value as EffortLevel)}
                    className="w-full rounded-xl border border-line bg-surface-2/50 px-3 py-2 text-sm font-semibold text-ink outline-none focus:border-accent"
                  >
                    {Object.entries(EFFORT_META).map(([key, meta]) => (
                      <option key={key} value={key}>
                        {meta.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-muted">
                  Notas de la sesión (opcional)
                </label>
                <input
                  type="text"
                  placeholder="Cómo te sentiste, molestias, ajustes..."
                  value={sessionNotes}
                  onChange={(e) => setSessionNotes(e.target.value)}
                  className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2 text-sm text-ink outline-none focus:border-accent"
                />
              </div>

              {/* EJERCICIOS Y SERIES */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-muted">
                    Ejercicios y series
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setSessionExercises((prev) => [
                        ...prev,
                        {
                          id: makeLocalId('sex'),
                          name: '',
                          muscleGroup: 'General',
                          notes: '',
                          sets: [{ id: makeLocalId('set'), reps: 10, completed: true }],
                        },
                      ])
                    }
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-accent-soft px-2.5 py-1 text-xs font-bold text-accent-ink"
                  >
                    <Icon name="plus" size={13} />
                    Sumar ejercicio
                  </button>
                </div>

                {sessionExercises.map((ex, idx) => (
                  <div
                    key={ex.id}
                    className="space-y-2.5 rounded-2xl border border-line bg-surface-2/35 p-3.5"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        placeholder={`Ejercicio ${idx + 1}`}
                        value={ex.name}
                        onChange={(e) =>
                          setSessionExercises((prev) =>
                            prev.map((item) =>
                              item.id === ex.id ? { ...item, name: e.target.value } : item,
                            ),
                          )
                        }
                        className="min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-bold text-ink"
                      />
                      <input
                        type="text"
                        placeholder="Grupo"
                        value={ex.muscleGroup}
                        onChange={(e) =>
                          setSessionExercises((prev) =>
                            prev.map((item) =>
                              item.id === ex.id ? { ...item, muscleGroup: e.target.value } : item,
                            ),
                          )
                        }
                        className="w-28 rounded-xl border border-line bg-surface px-2.5 py-1.5 text-xs text-ink"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setSessionExercises((prev) => prev.filter((item) => item.id !== ex.id))
                        }
                        className="cursor-pointer rounded-xl border border-line bg-surface px-2.5 py-1.5 text-xs font-bold text-danger"
                      >
                        Quitar
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      {ex.sets.map((st, sIdx) => (
                        <div key={st.id} className="flex flex-wrap items-center gap-2 text-xs">
                          <input
                            type="checkbox"
                            checked={st.completed}
                            onChange={(e) =>
                              setSessionExercises((prev) =>
                                prev.map((item) =>
                                  item.id === ex.id
                                    ? {
                                        ...item,
                                        sets: item.sets.map((s) =>
                                          s.id === st.id
                                            ? { ...s, completed: e.target.checked }
                                            : s,
                                        ),
                                      }
                                    : item,
                                ),
                              )
                            }
                            className="h-4 w-4 accent-accent"
                          />
                          <span className="w-12 font-semibold text-muted">Serie {sIdx + 1}</span>
                          <input
                            type="number"
                            placeholder="Reps"
                            value={st.reps ?? ''}
                            onChange={(e) =>
                              setSessionExercises((prev) =>
                                prev.map((item) =>
                                  item.id === ex.id
                                    ? {
                                        ...item,
                                        sets: item.sets.map((s) =>
                                          s.id === st.id
                                            ? {
                                                ...s,
                                                reps: e.target.value
                                                  ? Number(e.target.value)
                                                  : undefined,
                                              }
                                            : s,
                                        ),
                                      }
                                    : item,
                                ),
                              )
                            }
                            className="w-20 rounded-lg border border-line bg-surface px-2 py-1 text-ink tabular-nums"
                          />
                          <input
                            type="number"
                            placeholder="Seg"
                            value={st.seconds ?? ''}
                            onChange={(e) =>
                              setSessionExercises((prev) =>
                                prev.map((item) =>
                                  item.id === ex.id
                                    ? {
                                        ...item,
                                        sets: item.sets.map((s) =>
                                          s.id === st.id
                                            ? {
                                                ...s,
                                                seconds: e.target.value
                                                  ? Number(e.target.value)
                                                  : undefined,
                                              }
                                            : s,
                                        ),
                                      }
                                    : item,
                                ),
                              )
                            }
                            className="w-20 rounded-lg border border-line bg-surface px-2 py-1 text-ink tabular-nums"
                          />
                          <input
                            type="number"
                            step="0.5"
                            placeholder="Kg"
                            value={st.weightKg ?? ''}
                            onChange={(e) =>
                              setSessionExercises((prev) =>
                                prev.map((item) =>
                                  item.id === ex.id
                                    ? {
                                        ...item,
                                        sets: item.sets.map((s) =>
                                          s.id === st.id
                                            ? {
                                                ...s,
                                                weightKg: e.target.value
                                                  ? Number(e.target.value)
                                                  : undefined,
                                              }
                                            : s,
                                        ),
                                      }
                                    : item,
                                ),
                              )
                            }
                            className="w-20 rounded-lg border border-line bg-surface px-2 py-1 text-ink tabular-nums"
                          />
                        </div>
                      ))}

                      <button
                        type="button"
                        onClick={() =>
                          setSessionExercises((prev) =>
                            prev.map((item) =>
                              item.id === ex.id
                                ? {
                                    ...item,
                                    sets: [
                                      ...item.sets,
                                      {
                                        id: makeLocalId('set'),
                                        reps: item.sets.at(-1)?.reps,
                                        seconds: item.sets.at(-1)?.seconds,
                                        weightKg: item.sets.at(-1)?.weightKg,
                                        completed: true,
                                      },
                                    ],
                                  }
                                : item,
                            ),
                          )
                        }
                        className="cursor-pointer text-[0.7rem] font-bold text-accent-ink hover:underline"
                      >
                        + Añadir serie
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-line px-5 py-3.5">
              <button
                type="button"
                onClick={() => setSessionModalOpen(false)}
                className="cursor-pointer rounded-xl border border-line bg-surface px-4 py-2 text-xs font-bold text-muted hover:text-ink"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="cursor-pointer rounded-xl bg-accent px-4 py-2 text-xs font-bold text-accent-on hover:brightness-110"
              >
                Guardar sesión
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}