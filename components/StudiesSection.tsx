'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useStudies, useTasks, useToast, useUI } from '@/state/AppProvider';
import { loadNotes, normalizeNote, saveNotes } from '@/lib/notesStorage';
import {
  formatStudyMinutes,
  getCourseLastActivityAt,
  getMonthlyMinutes,
  getOverallAverageProgress,
  getTrackAverageProgress,
  localStudyDateKey,
  STUDY_MODALITY_LABELS,
  STUDY_PROVIDER_LABELS,
  STUDY_PROVIDER_TAGS,
} from '@/lib/studyCourses';
import type {
  Note,
  StudyCheckpoint,
  StudyCourse,
  StudyCoursesData,
} from '@/lib/types';
import { FocusTimer } from './FocusTimer';
import { Icon } from './Icon';
import { StudyLibrarySection } from './StudyLibrarySection';
import { CheckpointTaskButton } from './studies/CheckpointTaskButton';
import { CourseCard } from './studies/CourseCard';
import { CourseDrawer } from './studies/CourseDrawer';
import { CourseFormModal, type CourseFormPayload } from './studies/CourseFormModal';
import { SessionFormModal, type SessionFormPayload } from './studies/SessionFormModal';
import { TrackFormModal, type TrackFormPayload } from './studies/TrackFormModal';
import {
  GHOST_BUTTON,
  INPUT_CLASS,
  LABEL_CLASS,
  PRIMARY_BUTTON,
  ProviderBadge,
  SECONDARY_BUTTON,
  formatDateKey,
  stampId,
  type StudiesTab,
} from './studies/studyUi';

const TABS: Array<{ id: StudiesTab; label: string; icon: string }> = [
  { id: 'cursos', label: 'Cursos y Rutas', icon: 'globe' },
  { id: 'sesiones', label: 'Sesiones', icon: 'history' },
  { id: 'checkpoints', label: 'Checkpoints', icon: 'check' },
  { id: 'biblioteca', label: 'Apuntes y Universidad', icon: 'archive' },
];

interface SessionModalState {
  courseId: string;
  checkpointId?: string;
  minutes?: number;
  summary?: string;
}

export function StudiesSection() {
  const {
    studies,
    isLoading,
    tracks,
    courses,
    checkpoints,
    sessions,
    addTrack,
    updateTrack,
    deleteTrack,
    addCourse,
    updateCourse,
    deleteCourse,
    addCheckpoint,
    addCheckpoints,
    updateCheckpoint,
    deleteCheckpoint,
    addSession,
    deleteSession,
  } = useStudies();
  const { tasks, addTask } = useTasks();
  const { showToast } = useToast();
  const { setView } = useUI();

  const [tab, setTab] = useState<StudiesTab>('cursos');
  const [query, setQuery] = useState('');
  const [trackFilter, setTrackFilter] = useState<string>('all');
  const [detailCourseId, setDetailCourseId] = useState<string | null>(null);
  const [courseModal, setCourseModal] = useState<{
    mode: 'create' | 'edit';
    courseId?: string;
    initialTrackId?: string;
  } | null>(null);
  const [trackModal, setTrackModal] = useState<{
    mode: 'create' | 'edit';
    trackId?: string;
  } | null>(null);
  const [sessionModal, setSessionModal] = useState<SessionModalState | null>(null);
  const [sessionCourseFilter, setSessionCourseFilter] = useState<string>('all');
  const [sessionDateFilter, setSessionDateFilter] = useState<string>('');

  const [notes, setNotes] = useState<Note[]>([]);

  useEffect(() => {
    let active = true;
    void loadNotes().then((loaded) => {
      if (active) setNotes(loaded);
    });
    const reload = () => {
      void loadNotes().then((loaded) => setNotes(loaded));
    };
    window.addEventListener('depa:restore-lifestyle-modules', reload);
    return () => {
      active = false;
      window.removeEventListener('depa:restore-lifestyle-modules', reload);
    };
  }, []);

  const data = useMemo<StudyCoursesData>(
    () => ({ tracks, courses, checkpoints, sessions }),
    [tracks, courses, checkpoints, sessions],
  );

  const currentMonthKey = useMemo(() => localStudyDateKey().slice(0, 7), []);
  const activeCourses = useMemo(
    () => courses.filter((course) => course.status === 'active').length,
    [courses],
  );
  const monthMinutes = useMemo(
    () => getMonthlyMinutes(data, currentMonthKey),
    [data, currentMonthKey],
  );

  const lastCourse = useMemo(() => {
    if (courses.length === 0) return null;
    const preferred = courses.filter((course) => course.status !== 'completed');
    const pool = preferred.length > 0 ? preferred : courses;
    return [...pool].sort(
      (a, b) => getCourseLastActivityAt(data, b) - getCourseLastActivityAt(data, a),
    )[0];
  }, [courses, data]);

  const courseTrackMap = useMemo(
    () => new Map(tracks.map((track) => [track.id, track])),
    [tracks],
  );

  const overallAverageProgress = useMemo(() => getOverallAverageProgress(data), [data]);

  const hasUntrackedCourses = useMemo(
    () => courses.some((course) => !course.trackId),
    [courses],
  );

  const activeTrackFilter = useMemo(() => {
    if (trackFilter === 'all' || trackFilter === 'none') return trackFilter;
    return tracks.some((track) => track.id === trackFilter) ? trackFilter : 'all';
  }, [trackFilter, tracks]);

  const filteredCourses = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase('es');
    return courses
      .filter((course) => {
        if (activeTrackFilter === 'all') return true;
        if (activeTrackFilter === 'none') return !course.trackId;
        return course.trackId === activeTrackFilter;
      })
      .filter((course) => {
        if (!needle) return true;
        const track = course.trackId ? courseTrackMap.get(course.trackId) : undefined;
        const blob = [
          course.title,
          course.scheduleHint ?? '',
          STUDY_PROVIDER_LABELS[course.provider],
          STUDY_MODALITY_LABELS[course.modality],
          track?.title ?? '',
        ]
          .join(' ')
          .toLocaleLowerCase('es');
        return blob.includes(needle);
      })
      .sort((a, b) => getCourseLastActivityAt(data, b) - getCourseLastActivityAt(data, a));
  }, [courses, activeTrackFilter, query, courseTrackMap, data]);

  const pendingCheckpoints = useMemo(
    () => checkpoints.filter((checkpoint) => !checkpoint.completed),
    [checkpoints],
  );

  const filteredSessions = useMemo(() => {
    return sessions
      .filter((session) => {
        if (sessionCourseFilter !== 'all' && session.courseId !== sessionCourseFilter) {
          return false;
        }
        if (sessionDateFilter && session.date !== sessionDateFilter) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [sessions, sessionCourseFilter, sessionDateFilter]);

  const detailCourse = detailCourseId
    ? courses.find((course) => course.id === detailCourseId) ?? null
    : null;
  const editingCourse =
    courseModal?.mode === 'edit' && courseModal.courseId
      ? courses.find((course) => course.id === courseModal.courseId) ?? null
      : null;
  const editingTrack =
    trackModal?.mode === 'edit' && trackModal.trackId
      ? tracks.find((track) => track.id === trackModal.trackId) ?? null
      : null;

  const persistNotes = useCallback(
    async (next: Note[]) => {
      setNotes(next);
      await saveNotes(next);
    },
    [],
  );

  const createTaskFromCheckpoint = useCallback(
    (checkpoint: StudyCheckpoint, course: StudyCourse) => {
      const existingTask = checkpoint.linkedTaskId
        ? tasks.find((task) => task.id === checkpoint.linkedTaskId)
        : undefined;
      if (existingTask) {
        setView('tareas');
        return;
      }
      const created = addTask({
        title: `[${course.title}] ${checkpoint.title}`,
        notes: `Checkpoint ${checkpoint.order} de ${course.title}${
          course.scheduleHint ? ` · ${course.scheduleHint}` : ''
        }`,
        dueDate: null,
        important: false,
      });
      updateCheckpoint(checkpoint.id, { linkedTaskId: created.id });
      showToast('Tarea creada y vinculada al checkpoint', {
        actionLabel: 'Ver tareas',
        onAction: () => setView('tareas'),
      });
    },
    [addTask, showToast, setView, tasks, updateCheckpoint],
  );

  const toggleCheckpointCompletion = useCallback(
    (checkpoint: StudyCheckpoint, completed: boolean) => {
      updateCheckpoint(checkpoint.id, { completed });
      const course = courses.find((item) => item.id === checkpoint.courseId);
      if (!course) return;
      const nextCheckpoints = checkpoints
        .filter((item) => item.courseId === checkpoint.courseId)
        .map((item) => (item.id === checkpoint.id ? { ...item, completed } : item));
      const allDone =
        nextCheckpoints.length > 0 && nextCheckpoints.every((item) => item.completed);
      if (allDone && course.status !== 'completed') {
        updateCourse(course.id, { status: 'completed' });
      } else if (!allDone && course.status === 'completed') {
        updateCourse(course.id, { status: 'active' });
      }
    },
    [courses, checkpoints, updateCheckpoint, updateCourse],
  );

  const handleCourseSubmit = (payload: CourseFormPayload) => {
    const base = {
      title: payload.title,
      ...(payload.trackId ? { trackId: payload.trackId } : {}),
      provider: payload.provider,
      modality: payload.modality,
      status: payload.status,
      ...(payload.scheduleHint ? { scheduleHint: payload.scheduleHint } : {}),
      ...(payload.manualProgress !== undefined
        ? { manualProgress: payload.manualProgress }
        : {}),
    };
    if (courseModal?.mode === 'edit' && courseModal.courseId) {
      updateCourse(courseModal.courseId, {
        ...base,
        trackId: payload.trackId ?? '',
        scheduleHint: payload.scheduleHint ?? '',
        manualProgress: payload.manualProgress,
      });
      if (payload.checkpointLines.length > 0) {
        addCheckpoints(courseModal.courseId, payload.checkpointLines);
      }
      showToast('Curso actualizado');
    } else {
      const created = addCourse(base);
      if (payload.checkpointLines.length > 0) {
        addCheckpoints(created.id, payload.checkpointLines);
      }
      showToast('Curso creado');
    }
    setCourseModal(null);
  };

  const handleTrackSubmit = (payload: TrackFormPayload) => {
    if (trackModal?.mode === 'edit' && trackModal.trackId) {
      updateTrack(trackModal.trackId, {
        title: payload.title,
        description: payload.description ?? '',
        status: payload.status,
        targetDate: payload.targetDate,
      });
      showToast('Ruta actualizada');
    } else {
      const created = addTrack(payload);
      setTrackFilter(created.id);
      showToast('Ruta creada');
    }
    setTrackModal(null);
  };

  const handleSessionSubmit = (payload: SessionFormPayload) => {
    const course = courses.find((item) => item.id === payload.courseId);
    if (!course) return;
    addSession({
      courseId: payload.courseId,
      ...(payload.checkpointId ? { checkpointId: payload.checkpointId } : {}),
      date: payload.date,
      minutes: payload.minutes,
      summary: payload.summary,
      ...(payload.nextStep ? { nextStep: payload.nextStep } : {}),
      ...(payload.linkedNoteId ? { linkedNoteId: payload.linkedNoteId } : {}),
    });
    if (payload.markCheckpoint && payload.checkpointId) {
      const checkpoint = checkpoints.find((item) => item.id === payload.checkpointId);
      if (checkpoint && !checkpoint.completed) {
        toggleCheckpointCompletion(checkpoint, true);
      }
    }
    if (payload.createTask) {
      const fallbackTitle = `Repasar ${course.title}`;
      const taskTitle =
        payload.nextStep ||
        (payload.summary ? `Repasar: ${payload.summary.slice(0, 80)}` : fallbackTitle);
      addTask({
        title: taskTitle,
        notes: `Próximo paso de una sesión de ${course.title}${
          payload.summary ? ` · ${payload.summary.slice(0, 200)}` : ''
        }`,
        dueDate: null,
        important: false,
      });
    }
    showToast('Sesión registrada');
    setSessionModal(null);
  };

  const handleCreateNote = async (
    course: StudyCourse,
    input: { title: string; content: string },
  ) => {
    const now = Date.now();
    const providerTag = STUDY_PROVIDER_TAGS[course.provider];
    const created = normalizeNote({
      id: stampId('note'),
      title: input.title.trim() || `Notas de ${course.title}`,
      content: input.content,
      checklist: [],
      isChecklist: false,
      color: 'default',
      pinned: false,
      archived: false,
      tags: [providerTag],
      createdAt: now,
      updatedAt: now,
    });
    if (!created) return;
    await persistNotes([created, ...notes]);
    showToast(`Nota creada con #${providerTag}`);
  };

  const handleLinkNote = async (course: StudyCourse, noteId: string) => {
    const note = notes.find((item) => item.id === noteId);
    if (!note) return;
    const providerTag = STUDY_PROVIDER_TAGS[course.provider];
    if (note.tags.some((tag) => tag.toLocaleLowerCase('es') === providerTag.toLocaleLowerCase('es'))) {
      return;
    }
    const next = notes.map((item) =>
      item.id === noteId
        ? {
            ...item,
            tags: [...item.tags, providerTag].slice(0, 10),
            updatedAt: Date.now(),
          }
        : item,
    );
    await persistNotes(next);
    showToast(`Nota vinculada con #${providerTag}`);
  };

  const openSessionModal = (options?: { courseId?: string; checkpointId?: string; summary?: string }) => {
    const targetCourseId =
      options?.courseId ??
      (activeCourses > 0
        ? courses.find((course) => course.status === 'active')?.id
        : courses[0]?.id) ??
      '';
    if (!targetCourseId) {
      showToast('Primero creá un curso para registrar sesiones');
      setCourseModal({ mode: 'create' });
      return;
    }
    setSessionModal({
      courseId: targetCourseId,
      ...(options?.checkpointId ? { checkpointId: options.checkpointId } : {}),
      ...(options?.summary ? { summary: options.summary } : {}),
    });
  };

  const tabCounts: Record<StudiesTab, number | null> = {
    cursos: courses.length,
    sesiones: sessions.length,
    checkpoints: pendingCheckpoints.length,
    biblioteca: studies.filter((study) => study.kind !== 'course').length,
  };

  return (
    <section className="space-y-5">
      <header className="rounded-2xl border border-line bg-surface p-4 shadow-soft">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-[0.68rem] font-bold uppercase tracking-wider text-accent-ink">
              Cursos y Rutas
            </p>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-ink">
              Tu estudio, con foco y continuidad
            </h2>
            <p className="mt-1 text-xs text-muted">
              Organizá cursos por rutas, marcá checkpoints, registrá sesiones y conectá el próximo
              paso con tus tareas y notas.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!lastCourse) return;
              setDetailCourseId(lastCourse.id);
            }}
            disabled={!lastCourse}
            className={`${PRIMARY_BUTTON} min-h-[42px] shrink-0`}
          >
            <Icon name="activity" size={15} />
            Continuar último curso
          </button>
        </div>

        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          <div className="rounded-xl border border-line bg-surface-2/50 p-3">
            <p className="text-[0.62rem] font-bold uppercase tracking-wider text-muted">
              Cursos activos
            </p>
            <p className="mt-1 text-lg font-bold tabular-nums text-ink">{activeCourses}</p>
          </div>
          <div className="rounded-xl border border-line bg-surface-2/50 p-3">
            <p className="text-[0.62rem] font-bold uppercase tracking-wider text-muted">
              Horas este mes
            </p>
            <p className="mt-1 text-lg font-bold tabular-nums text-ink">
              {formatStudyMinutes(monthMinutes)}
            </p>
          </div>
          <div className="rounded-xl border border-line bg-surface-2/50 p-3">
            <p className="text-[0.62rem] font-bold uppercase tracking-wider text-muted">
              Checkpoints pendientes
            </p>
            <p className="mt-1 text-lg font-bold tabular-nums text-ink">
              {pendingCheckpoints.length}
            </p>
          </div>
        </div>
      </header>

      <FocusTimer variant="panel" />

      <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-3 shadow-soft">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div role="tablist" aria-label="Vistas de Mis Estudios" className="flex flex-wrap gap-1.5">
            {TABS.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(item.id)}
                  className={`inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition-colors ${
                    active
                      ? 'bg-accent text-accent-on shadow-sm'
                      : 'bg-surface-2 text-muted hover:text-ink'
                  }`}
                >
                  <Icon name={item.icon} size={14} />
                  {item.label}
                  {tabCounts[item.id] !== null && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[0.6rem] tabular-nums ${
                        active ? 'bg-accent-on/20' : 'bg-surface-3 text-muted'
                      }`}
                    >
                      {tabCounts[item.id]}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {tab === 'cursos' && (
            <div className="flex flex-wrap items-center gap-2">
              <label className="relative flex-1 sm:w-52 sm:flex-none">
                <span className="sr-only">Buscar cursos</span>
                <Icon
                  name="search"
                  size={14}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Buscar cursos..."
                  className="h-[38px] w-full rounded-xl border border-line bg-surface-2 pl-8 pr-3 text-xs text-ink placeholder:text-muted outline-none focus:border-accent focus:ring-4 focus:ring-accent/20"
                />
              </label>
              <button
                type="button"
                onClick={() => setCourseModal({ mode: 'create', initialTrackId: activeTrackFilter !== 'all' && activeTrackFilter !== 'none' ? activeTrackFilter : undefined })}
                className={PRIMARY_BUTTON}
              >
                <Icon name="plus" size={14} />
                Nuevo curso
              </button>
            </div>
          )}

          {tab === 'sesiones' && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openSessionModal()}
                disabled={courses.length === 0}
                className={PRIMARY_BUTTON}
              >
                <Icon name="plus" size={14} />
                Registrar sesión
              </button>
            </div>
          )}
        </div>

        {tab === 'cursos' && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-line pt-3">
            <span className="mr-1 text-[0.62rem] font-bold uppercase tracking-wider text-muted">
              Rutas
            </span>
            <button
              type="button"
              onClick={() => setTrackFilter('all')}
              className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[0.68rem] font-bold transition-colors ${
                activeTrackFilter === 'all'
                  ? 'border-accent bg-accent text-accent-on'
                  : 'border-line bg-surface-2 text-muted hover:border-line-strong hover:text-ink'
              }`}
            >
              Todas
              <span className="tabular-nums opacity-80">{overallAverageProgress}%</span>
            </button>
            {tracks.map((track) => {
              const active = activeTrackFilter === track.id;
              return (
                <button
                  key={track.id}
                  type="button"
                  onClick={() => setTrackFilter(track.id)}
                  className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[0.68rem] font-bold transition-colors ${
                    active
                      ? 'border-accent bg-accent text-accent-on'
                      : 'border-line bg-surface-2 text-muted hover:border-line-strong hover:text-ink'
                  }`}
                >
                  {track.title}
                  <span className="tabular-nums opacity-80">
                    {getTrackAverageProgress(data, track.id)}%
                  </span>
                </button>
              );
            })}
            {hasUntrackedCourses && (
              <button
                type="button"
                onClick={() => setTrackFilter('none')}
                className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[0.68rem] font-bold transition-colors ${
                  activeTrackFilter === 'none'
                    ? 'border-accent bg-accent text-accent-on'
                    : 'border-line bg-surface-2 text-muted hover:border-line-strong hover:text-ink'
                }`}
              >
                Sin ruta
              </button>
            )}
            <button
              type="button"
              onClick={() => setTrackModal({ mode: 'create' })}
              className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-full border border-dashed border-line-strong px-3 text-[0.68rem] font-bold text-muted transition-colors hover:border-accent hover:text-accent-ink"
            >
              <Icon name="plus" size={12} />
              Nueva ruta
            </button>
            {activeTrackFilter !== 'all' && activeTrackFilter !== 'none' && (
              <button
                type="button"
                onClick={() => setTrackModal({ mode: 'edit', trackId: activeTrackFilter })}
                className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-full px-2.5 text-[0.68rem] font-bold text-accent-ink transition-colors hover:bg-accent-soft"
              >
                <Icon name="edit" size={12} />
                Editar ruta
              </button>
            )}
          </div>
        )}
      </div>

      {tab === 'cursos' && (
        <div className="space-y-4">
          {isLoading ? (
            <p className="animate-pulse rounded-2xl border border-line bg-surface p-8 text-center text-sm text-muted">
              Cargando cursos y rutas...
            </p>
          ) : courses.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line bg-surface-2/30 p-8 text-center">
              <p className="text-sm font-bold text-ink">Todavía no tenés cursos ni rutas</p>
              <p className="mx-auto mt-1 max-w-md text-xs text-muted">
                Creá tu primer curso (por ejemplo, un Live MAX de CodigoFacilito o una práctica de
                violín) y armá una ruta para agrupar tu avance.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setCourseModal({ mode: 'create' })}
                  className={PRIMARY_BUTTON}
                >
                  <Icon name="plus" size={14} />
                  Crear primer curso
                </button>
                <button
                  type="button"
                  onClick={() => setTrackModal({ mode: 'create' })}
                  className={SECONDARY_BUTTON}
                >
                  <Icon name="grid" size={13} />
                  Crear ruta
                </button>
              </div>
            </div>
          ) : filteredCourses.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line bg-surface-2/30 p-8 text-center">
              <p className="text-sm font-bold text-ink">No hay cursos con ese filtro</p>
              <p className="mt-1 text-xs text-muted">
                Probá con otra búsqueda o mirá todas las rutas.
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setTrackFilter('all');
                }}
                className={`${SECONDARY_BUTTON} mt-3`}
              >
                Limpiar filtros
              </button>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {filteredCourses.map((course) => (
                <CourseCard
                  key={course.id}
                  data={data}
                  course={course}
                  track={course.trackId ? courseTrackMap.get(course.trackId) : undefined}
                  onOpen={() => setDetailCourseId(course.id)}
                  onEdit={() => setCourseModal({ mode: 'edit', courseId: course.id })}
                  onRegisterSession={() => openSessionModal({ courseId: course.id })}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'sesiones' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-3 shadow-soft sm:flex-row sm:items-end">
            <label className="flex-1">
              <span className={LABEL_CLASS}>Filtrar por curso</span>
              <select
                value={sessionCourseFilter}
                onChange={(event) => setSessionCourseFilter(event.target.value)}
                className={INPUT_CLASS}
              >
                <option value="all">Todos los cursos</option>
                {courses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="sm:w-52">
              <span className={LABEL_CLASS}>Fecha exacta</span>
              <input
                type="date"
                value={sessionDateFilter}
                onChange={(event) => setSessionDateFilter(event.target.value)}
                className={INPUT_CLASS}
              />
            </label>
            {(sessionCourseFilter !== 'all' || sessionDateFilter) && (
              <button
                type="button"
                onClick={() => {
                  setSessionCourseFilter('all');
                  setSessionDateFilter('');
                }}
                className={`${SECONDARY_BUTTON} shrink-0`}
              >
                Limpiar
              </button>
            )}
          </div>

          {sessions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line bg-surface-2/30 p-8 text-center">
              <p className="text-sm font-bold text-ink">Todavía no registraste sesiones</p>
              <p className="mt-1 text-xs text-muted">
                Cada sesión suma minutos, deja registro del foco y puede completar un checkpoint o
                crear una tarea.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => openSessionModal()}
                  disabled={courses.length === 0}
                  className={PRIMARY_BUTTON}
                >
                  <Icon name="plus" size={14} />
                  Registrar sesión
                </button>
                {courses.length === 0 && (
                  <button
                    type="button"
                    onClick={() => setCourseModal({ mode: 'create' })}
                    className={SECONDARY_BUTTON}
                  >
                    Crear curso primero
                  </button>
                )}
              </div>
            </div>
          ) : filteredSessions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line bg-surface-2/30 p-8 text-center">
              <p className="text-sm font-bold text-ink">No hay sesiones con esos filtros</p>
              <button
                type="button"
                onClick={() => {
                  setSessionCourseFilter('all');
                  setSessionDateFilter('');
                }}
                className={`${SECONDARY_BUTTON} mt-3`}
              >
                Limpiar filtros
              </button>
            </div>
          ) : (
            <>
              <p className="text-xs text-muted">
                {filteredSessions.length}{' '}
                {filteredSessions.length === 1 ? 'sesión' : 'sesiones'} ·{' '}
                {formatStudyMinutes(
                  filteredSessions.reduce((sum, session) => sum + session.minutes, 0),
                )}
              </p>
              <ul className="space-y-2">
                {filteredSessions.map((session) => {
                  const course = courses.find((item) => item.id === session.courseId);
                  const checkpoint = session.checkpointId
                    ? checkpoints.find((item) => item.id === session.checkpointId)
                    : undefined;
                  const note = session.linkedNoteId
                    ? notes.find((item) => item.id === session.linkedNoteId)
                    : undefined;
                  return (
                    <li
                      key={session.id}
                      className="rounded-2xl border border-line bg-surface p-4 shadow-soft"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-bold text-ink">
                              {course?.title ?? 'Curso eliminado'}
                            </span>
                            {course && <ProviderBadge provider={course.provider} />}
                            <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[0.62rem] font-bold text-muted">
                              {formatDateKey(session.date)}
                            </span>
                            <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[0.62rem] font-bold text-accent-ink">
                              {formatStudyMinutes(session.minutes)}
                            </span>
                          </div>
                          {checkpoint && (
                            <p className="mt-1 text-[0.68rem] font-semibold text-muted">
                              Checkpoint: {checkpoint.order}. {checkpoint.title}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            deleteSession(session.id);
                            showToast('Sesión eliminada');
                          }}
                          aria-label="Eliminar sesión"
                          className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted transition-colors hover:bg-danger-soft hover:text-danger"
                        >
                          <Icon name="delete" size={13} />
                        </button>
                      </div>
                      {session.summary && (
                        <p className="mt-2 whitespace-pre-line text-xs text-ink/85">
                          {session.summary}
                        </p>
                      )}
                      {session.nextStep && (
                        <p className="mt-1.5 text-xs text-accent-ink">
                          <strong>Próximo paso:</strong> {session.nextStep}
                        </p>
                      )}
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        {note && (
                          <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[0.62rem] font-semibold text-muted">
                            Nota: {note.title || 'Nota sin título'}
                          </span>
                        )}
                        {course && (
                          <button
                            type="button"
                            onClick={() => setDetailCourseId(course.id)}
                            className={GHOST_BUTTON}
                          >
                            Abrir curso
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      )}

      {tab === 'checkpoints' && (
        <div className="space-y-4">
          {pendingCheckpoints.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line bg-surface-2/30 p-8 text-center">
              <p className="text-sm font-bold text-ink">
                {courses.length === 0
                  ? 'Creá un curso para empezar a cargar checkpoints'
                  : 'No hay checkpoints pendientes'}
              </p>
              <p className="mt-1 text-xs text-muted">
                {courses.length === 0
                  ? 'Los checkpoints te permiten dividir un curso en pasos concretos y vincular tareas.'
                  : 'Podés agregar nuevos checkpoints desde el detalle de cualquier curso.'}
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {courses.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => setCourseModal({ mode: 'create' })}
                    className={PRIMARY_BUTTON}
                  >
                    <Icon name="plus" size={14} />
                    Crear curso
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setTab('cursos')}
                      className={PRIMARY_BUTTON}
                    >
                      Ver cursos
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailCourseId(courses[0].id)}
                      className={SECONDARY_BUTTON}
                    >
                      Abrir primer curso
                    </button>
                  </>
                )}
              </div>
            </div>
          ) : (
            <ul className="space-y-2">
              {pendingCheckpoints
                .map((checkpoint) => ({
                  checkpoint,
                  course: courses.find((course) => course.id === checkpoint.courseId),
                }))
                .filter(
                  (entry): entry is { checkpoint: StudyCheckpoint; course: StudyCourse } =>
                    Boolean(entry.course),
                )
                .sort(
                  (a, b) =>
                    a.course.title.localeCompare(b.course.title, 'es') ||
                    a.checkpoint.order - b.checkpoint.order,
                )
                .map(({ checkpoint, course }) => (
                  <li
                    key={checkpoint.id}
                    className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-4 shadow-soft sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      <button
                        type="button"
                        onClick={() => toggleCheckpointCompletion(checkpoint, true)}
                        aria-label={`Completar ${checkpoint.title}`}
                        className="mt-0.5 grid h-5 w-5 shrink-0 cursor-pointer place-items-center rounded-full border border-line-strong bg-surface text-muted transition-colors hover:border-accent hover:text-accent"
                      >
                        <Icon name="check" size={11} />
                      </button>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-ink">
                          {checkpoint.order}. {checkpoint.title}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span className="text-[0.65rem] font-semibold text-muted">
                            {course.title}
                          </span>
                          <ProviderBadge provider={course.provider} />
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:justify-end">
                      <CheckpointTaskButton
                        checkpoint={checkpoint}
                        course={course}
                        tasks={tasks}
                        onCreateTask={createTaskFromCheckpoint}
                        onOpenTasks={() => setView('tareas')}
                      />
                      <button
                        type="button"
                        onClick={() => setDetailCourseId(course.id)}
                        className={GHOST_BUTTON}
                      >
                        Abrir curso
                      </button>
                    </div>
                  </li>
                ))}
            </ul>
          )}
        </div>
      )}

      {tab === 'biblioteca' && (
        <div className="space-y-3">
          <p className="text-xs text-muted">
            Apuntes y materias de universidad se conservan en la biblioteca y siguen incluidos en
            los respaldos.
          </p>
          <StudyLibrarySection />
        </div>
      )}

      {detailCourse && (
        <CourseDrawer
          course={detailCourse}
          tracks={tracks}
          checkpoints={checkpoints}
          sessions={sessions}
          notes={notes}
          tasks={tasks}
          onClose={() => setDetailCourseId(null)}
          onEdit={() => setCourseModal({ mode: 'edit', courseId: detailCourse.id })}
          onDeleteCourse={() => {
            deleteCourse(detailCourse.id);
            setDetailCourseId(null);
            showToast('Curso eliminado');
          }}
          onRegisterSession={(options) =>
            openSessionModal({
              courseId: detailCourse.id,
              ...(options?.checkpointId ? { checkpointId: options.checkpointId } : {}),
              ...(options?.summary ? { summary: options.summary } : {}),
            })
          }
          onToggleCheckpoint={toggleCheckpointCompletion}
          onCreateTask={(checkpoint) => createTaskFromCheckpoint(checkpoint, detailCourse)}
          onAddCheckpoint={(title) => {
            if (!detailCourse) return;
            addCheckpoint(detailCourse.id, { title });
          }}
          onDeleteCheckpoint={deleteCheckpoint}
          onOpenTasks={() => setView('tareas')}
          onOpenNotes={() => setView('notes')}
          onCreateNote={(input) => {
            void handleCreateNote(detailCourse, input);
          }}
          onLinkNote={(noteId) => {
            void handleLinkNote(detailCourse, noteId);
          }}
          onCloneFocus={(session) => {
            setSessionModal({
              courseId: detailCourse.id,
              ...(session.checkpointId ? { checkpointId: session.checkpointId } : {}),
              minutes: session.minutes,
              summary: session.nextStep || session.summary,
            });
          }}
          escapeEnabled={!courseModal && !trackModal && !sessionModal}
        />
      )}

      {courseModal && (
        <CourseFormModal
          key={`${courseModal.mode}-${courseModal.courseId ?? 'new'}`}
          mode={courseModal.mode}
          course={editingCourse ?? undefined}
          tracks={tracks}
          initialTrackId={courseModal.initialTrackId}
          onClose={() => setCourseModal(null)}
          onSubmit={handleCourseSubmit}
        />
      )}

      {trackModal && (
        <TrackFormModal
          key={`${trackModal.mode}-${trackModal.trackId ?? 'new'}`}
          mode={trackModal.mode}
          track={editingTrack ?? undefined}
          onClose={() => setTrackModal(null)}
          onSubmit={handleTrackSubmit}
          onDelete={
            trackModal.mode === 'edit' && trackModal.trackId
              ? () => {
                  const deletingId = trackModal.trackId;
                  if (!deletingId) return;
                  deleteTrack(deletingId);
                  if (trackFilter === deletingId) setTrackFilter('all');
                  setTrackModal(null);
                  showToast('Ruta eliminada');
                }
              : undefined
          }
        />
      )}

      {sessionModal && (
        <SessionFormModal
          key={`${sessionModal.courseId}-${sessionModal.checkpointId ?? 'none'}-${
            sessionModal.minutes ?? 'default'
          }-${sessionModal.summary ?? ''}`}
          courses={courses}
          checkpoints={checkpoints}
          notes={notes}
          initialCourseId={sessionModal.courseId}
          initialCheckpointId={sessionModal.checkpointId}
          initialMinutes={sessionModal.minutes}
          initialSummary={sessionModal.summary}
          onClose={() => setSessionModal(null)}
          onSubmit={handleSessionSubmit}
        />
      )}
    </section>
  );
}
