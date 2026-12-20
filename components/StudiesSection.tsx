'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useStudies, useTasks, useToast, useUI } from '@/state/AppProvider';
import { loadNotes, normalizeNote, saveNotes } from '@/lib/notesStorage';
import {
  STUDY_COURSE_MODALITIES,
  STUDY_COURSE_PROVIDERS,
  STUDY_COURSE_STATUSES,
  STUDY_COURSE_STATUS_LABELS,
  STUDY_MODALITY_LABELS,
  STUDY_PROVIDER_LABELS,
  STUDY_PROVIDER_TAGS,
  STUDY_TRACK_STATUSES,
  STUDY_TRACK_STATUS_LABELS,
  formatStudyMinutes,
  getCourseCheckpoints,
  getCourseLastActivityAt,
  getCourseMinutes,
  getCourseProgress,
  getCourseSessions,
  getLastCourseSession,
  getMonthlyMinutes,
  getOverallAverageProgress,
  getTrackAverageProgress,
  isStudyDateKey,
  localStudyDateKey,
  noteMatchesCourse,
} from '@/lib/studyCourses';
import type {
  Note,
  StudyCheckpoint,
  StudyCourse,
  StudyCourseModality,
  StudyCourseProvider,
  StudyCourseStatus,
  StudyCoursesData,
  StudySession,
  StudyTrack,
  StudyTrackStatus,
  TaskItem,
} from '@/lib/types';
import { FocusTimer } from './FocusTimer';
import { Icon } from './Icon';
import { StudyLibrarySection } from './StudyLibrarySection';

type StudiesTab = 'cursos' | 'sesiones' | 'checkpoints' | 'biblioteca';

const TABS: Array<{ id: StudiesTab; label: string; icon: string }> = [
  { id: 'cursos', label: 'Cursos y Rutas', icon: 'globe' },
  { id: 'sesiones', label: 'Sesiones', icon: 'history' },
  { id: 'checkpoints', label: 'Checkpoints', icon: 'check' },
  { id: 'biblioteca', label: 'Apuntes y Universidad', icon: 'archive' },
];

const INPUT_CLASS =
  'w-full min-h-[40px] rounded-xl border border-line bg-surface-2/60 px-3 text-sm text-ink placeholder:text-muted outline-none transition-colors focus:border-accent focus:ring-4 focus:ring-accent/20';
const TEXTAREA_CLASS = `${INPUT_CLASS} min-h-[92px] resize-y py-2`;
const LABEL_CLASS =
  'mb-1 block text-[0.68rem] font-bold uppercase tracking-wider text-muted';
const PRIMARY_BUTTON =
  'inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-accent px-3.5 text-xs font-bold text-accent-on shadow-sm transition-all hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40';
const SECONDARY_BUTTON =
  'inline-flex min-h-[36px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink transition-colors hover:border-line-strong hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40';
const GHOST_BUTTON =
  'inline-flex min-h-[32px] cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 text-[0.68rem] font-bold text-muted transition-colors hover:bg-surface-2 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40';

const COURSE_STATUS_STYLES: Record<StudyCourseStatus, string> = {
  active: 'border-accent/30 bg-accent/10 text-accent-ink',
  paused: 'border-medium/30 bg-medium/10 text-medium',
  completed: 'border-low/30 bg-low/10 text-low',
  pending: 'border-line bg-surface-2 text-muted',
};

const PROVIDER_STYLES: Record<StudyCourseProvider, string> = {
  codigofacilito: 'border-high/30 bg-high/10 text-high',
  lectura: 'border-accent/30 bg-accent/10 text-accent-ink',
  musica: 'border-medium/30 bg-medium/10 text-medium',
  otro: 'border-line bg-surface-2 text-muted',
};

const MODALITY_STYLES: Record<StudyCourseModality, string> = {
  live_max: 'border-urgent/30 bg-urgent/10 text-urgent',
  recorded: 'border-line bg-surface-2 text-muted',
  practice: 'border-low/30 bg-low/10 text-low',
};

const DATE_SHORT_FORMAT = new Intl.DateTimeFormat('es-AR', {
  day: '2-digit',
  month: 'short',
  year: '2-digit',
});

function stampId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function formatDateKey(key: string): string {
  if (!isStudyDateKey(key)) return key;
  const [year, month, day] = key.split('-').map(Number);
  const date = new Date(year, month - 1, day, 12, 0, 0, 0);
  if (Number.isNaN(date.getTime())) return key;
  return DATE_SHORT_FORMAT.format(date).replace('.', '');
}

function timestampToDateLabel(timestamp: number): string {
  if (!Number.isFinite(timestamp) || timestamp <= 0) return '—';
  return formatDateKey(localStudyDateKey(new Date(timestamp)));
}

function parseCheckpointLines(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function useEscapeClose(onClose: () => void, enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, enabled]);
}

function ProviderBadge({ provider }: { provider: StudyCourseProvider }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[0.62rem] font-bold ${PROVIDER_STYLES[provider]}`}
    >
      {STUDY_PROVIDER_LABELS[provider]}
    </span>
  );
}

function ModalityBadge({ modality }: { modality: StudyCourseModality }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[0.62rem] font-semibold ${MODALITY_STYLES[modality]}`}
    >
      {STUDY_MODALITY_LABELS[modality]}
    </span>
  );
}

// ==========================================
// MODAL: CURSO
// ==========================================

interface CourseFormPayload {
  title: string;
  trackId?: string;
  provider: StudyCourseProvider;
  modality: StudyCourseModality;
  status: StudyCourseStatus;
  scheduleHint?: string;
  manualProgress?: number;
  checkpointLines: string[];
}

function CourseFormModal({
  mode,
  course,
  tracks,
  initialTrackId,
  onClose,
  onSubmit,
}: {
  mode: 'create' | 'edit';
  course?: StudyCourse;
  tracks: StudyTrack[];
  initialTrackId?: string;
  onClose: () => void;
  onSubmit: (payload: CourseFormPayload) => void;
}) {
  const [title, setTitle] = useState(course?.title ?? '');
  const [trackId, setTrackId] = useState(course?.trackId ?? initialTrackId ?? '');
  const [provider, setProvider] = useState<StudyCourseProvider>(
    course?.provider ?? 'codigofacilito',
  );
  const [modality, setModality] = useState<StudyCourseModality>(
    course?.modality ?? 'live_max',
  );
  const [status, setStatus] = useState<StudyCourseStatus>(course?.status ?? 'active');
  const [scheduleHint, setScheduleHint] = useState(course?.scheduleHint ?? '');
  const [manualProgress, setManualProgress] = useState(
    course?.manualProgress !== undefined ? String(course.manualProgress) : '',
  );
  const [checkpointText, setCheckpointText] = useState('');
  const [error, setError] = useState('');

  useEscapeClose(onClose);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Escribí un título para el curso.');
      return;
    }
    let parsedProgress: number | undefined;
    if (manualProgress.trim() !== '') {
      const value = Number(manualProgress);
      if (!Number.isFinite(value) || value < 0 || value > 100) {
        setError('El progreso manual debe estar entre 0 y 100.');
        return;
      }
      parsedProgress = Math.round(value);
    }
    const rawTrack = trackId.trim();
    const cleanSchedule = scheduleHint.trim();
    onSubmit({
      title: cleanTitle,
      ...(rawTrack ? { trackId: rawTrack } : {}),
      provider,
      modality,
      status,
      ...(cleanSchedule ? { scheduleHint: cleanSchedule } : {}),
      ...(parsedProgress !== undefined ? { manualProgress: parsedProgress } : {}),
      checkpointLines: parseCheckpointLines(checkpointText),
    });
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm sm:p-5"
      onClick={onClose}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-label={mode === 'edit' ? 'Editar curso' : 'Nuevo curso'}
        onSubmit={handleSubmit}
        onClick={(event) => event.stopPropagation()}
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-line bg-surface p-4 shadow-soft sm:p-5"
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-ink">
              {mode === 'edit' ? 'Editar curso' : 'Nuevo curso'}
            </h3>
            <p className="mt-0.5 text-xs text-muted">
              Cargá el curso, su ruta y checkpoints iniciales si ya los tenés.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar formulario de curso"
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-muted transition-colors hover:bg-surface-2 hover:text-ink"
          >
            <Icon name="cancel" size={15} />
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="sm:col-span-2">
            <span className={LABEL_CLASS}>Título</span>
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={160}
              placeholder="Ej: Curso de Python desde cero"
              className={INPUT_CLASS}
              autoFocus
            />
          </label>

          <label>
            <span className={LABEL_CLASS}>Ruta de aprendizaje</span>
            <select
              value={trackId}
              onChange={(event) => setTrackId(event.target.value)}
              className={INPUT_CLASS}
            >
              <option value="">Sin ruta</option>
              {tracks.map((track) => (
                <option key={track.id} value={track.id}>
                  {track.title}
                </option>
              ))}
            </select>
          </label>

          <label>
            <span className={LABEL_CLASS}>Proveedor</span>
            <select
              value={provider}
              onChange={(event) => setProvider(event.target.value as StudyCourseProvider)}
              className={INPUT_CLASS}
            >
              {STUDY_COURSE_PROVIDERS.map((item) => (
                <option key={item} value={item}>
                  {STUDY_PROVIDER_LABELS[item]}
                </option>
              ))}
            </select>
          </label>

          <label>
            <span className={LABEL_CLASS}>Modalidad</span>
            <select
              value={modality}
              onChange={(event) => setModality(event.target.value as StudyCourseModality)}
              className={INPUT_CLASS}
            >
              {STUDY_COURSE_MODALITIES.map((item) => (
                <option key={item} value={item}>
                  {STUDY_MODALITY_LABELS[item]}
                </option>
              ))}
            </select>
          </label>

          <label>
            <span className={LABEL_CLASS}>Estado</span>
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value as StudyCourseStatus)}
              className={INPUT_CLASS}
            >
              {STUDY_COURSE_STATUSES.map((item) => (
                <option key={item} value={item}>
                  {STUDY_COURSE_STATUS_LABELS[item]}
                </option>
              ))}
            </select>
          </label>

          <label className="sm:col-span-2">
            <span className={LABEL_CLASS}>Horario / bloque sugerido</span>
            <input
              value={scheduleHint}
              onChange={(event) => setScheduleHint(event.target.value)}
              maxLength={180}
              placeholder="Ej: Martes y jueves 19:00 (Live MAX) · Sábados 30 min de violín"
              className={INPUT_CLASS}
            />
          </label>

          <label>
            <span className={LABEL_CLASS}>Progreso manual (%)</span>
            <input
              type="number"
              min={0}
              max={100}
              value={manualProgress}
              onChange={(event) => setManualProgress(event.target.value)}
              placeholder="Opcional si usás checkpoints"
              className={INPUT_CLASS}
            />
            <span className="mt-1 block text-[0.65rem] text-muted">
              Se usa solo si el curso no tiene checkpoints.
            </span>
          </label>

          <label className="sm:col-span-2">
            <span className={LABEL_CLASS}>
              {mode === 'edit'
                ? 'Agregar checkpoints nuevos (uno por línea)'
                : 'Checkpoints iniciales (uno por línea)'}
            </span>
            <textarea
              value={checkpointText}
              onChange={(event) => setCheckpointText(event.target.value)}
              rows={4}
              placeholder={'Módulo 1: Introducción\nMódulo 2: Práctica guiada\nMódulo 3: Proyecto final'}
              className={TEXTAREA_CLASS}
            />
          </label>
        </div>

        {error && (
          <p role="alert" className="mt-3 text-xs font-semibold text-danger">
            {error}
          </p>
        )}

        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onClose} className={SECONDARY_BUTTON}>
            Cancelar
          </button>
          <button type="submit" className={PRIMARY_BUTTON}>
            <Icon name="check" size={14} />
            {mode === 'edit' ? 'Guardar cambios' : 'Crear curso'}
          </button>
        </div>
      </form>
    </div>
  );
}

// ==========================================
// MODAL: RUTA
// ==========================================

interface TrackFormPayload {
  title: string;
  description?: string;
  status: StudyTrackStatus;
  targetDate?: string;
}

function TrackFormModal({
  mode,
  track,
  onClose,
  onSubmit,
  onDelete,
}: {
  mode: 'create' | 'edit';
  track?: StudyTrack;
  onClose: () => void;
  onSubmit: (payload: TrackFormPayload) => void;
  onDelete?: () => void;
}) {
  const [title, setTitle] = useState(track?.title ?? '');
  const [description, setDescription] = useState(track?.description ?? '');
  const [status, setStatus] = useState<StudyTrackStatus>(track?.status ?? 'active');
  const [targetDate, setTargetDate] = useState(track?.targetDate ?? '');
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEscapeClose(onClose);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Escribí un nombre para la ruta.');
      return;
    }
    const cleanDescription = description.trim();
    onSubmit({
      title: cleanTitle,
      ...(cleanDescription ? { description: cleanDescription } : {}),
      status,
      ...(isStudyDateKey(targetDate) ? { targetDate } : {}),
    });
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm sm:p-5"
      onClick={onClose}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-label={mode === 'edit' ? 'Editar ruta' : 'Nueva ruta'}
        onSubmit={handleSubmit}
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border border-line bg-surface p-4 shadow-soft sm:p-5"
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-ink">
              {mode === 'edit' ? 'Editar ruta de aprendizaje' : 'Nueva ruta de aprendizaje'}
            </h3>
            <p className="mt-0.5 text-xs text-muted">
              Agrupá cursos y seguí el promedio de avance de la ruta.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar formulario de ruta"
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-muted transition-colors hover:bg-surface-2 hover:text-ink"
          >
            <Icon name="cancel" size={15} />
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="sm:col-span-2">
            <span className={LABEL_CLASS}>Nombre de la ruta</span>
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={120}
              placeholder="Ej: Programación con Python · Violín inicial"
              className={INPUT_CLASS}
              autoFocus
            />
          </label>
          <label>
            <span className={LABEL_CLASS}>Estado</span>
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value as StudyTrackStatus)}
              className={INPUT_CLASS}
            >
              {STUDY_TRACK_STATUSES.map((item) => (
                <option key={item} value={item}>
                  {STUDY_TRACK_STATUS_LABELS[item]}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className={LABEL_CLASS}>Fecha objetivo</span>
            <input
              type="date"
              value={targetDate}
              onChange={(event) => setTargetDate(event.target.value)}
              className={INPUT_CLASS}
            />
          </label>
          <label className="sm:col-span-2">
            <span className={LABEL_CLASS}>Descripción</span>
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={3}
              maxLength={600}
              placeholder="Objetivo, temario o por qué querés completar esta ruta..."
              className={TEXTAREA_CLASS}
            />
          </label>
        </div>

        {error && (
          <p role="alert" className="mt-3 text-xs font-semibold text-danger">
            {error}
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            {mode === 'edit' && onDelete && (
              confirmDelete ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onDelete}
                    className="inline-flex min-h-[34px] cursor-pointer items-center rounded-lg bg-danger px-3 text-[0.68rem] font-bold text-white"
                  >
                    Confirmar eliminación
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className={GHOST_BUTTON}
                  >
                    No
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg px-2 text-[0.68rem] font-bold text-danger transition-colors hover:bg-danger-soft"
                >
                  <Icon name="delete" size={13} />
                  Eliminar ruta
                </button>
              )
            )}
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className={SECONDARY_BUTTON}>
              Cancelar
            </button>
            <button type="submit" className={PRIMARY_BUTTON}>
              <Icon name="check" size={14} />
              {mode === 'edit' ? 'Guardar ruta' : 'Crear ruta'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

// ==========================================
// MODAL: SESIÓN
// ==========================================

interface SessionFormPayload {
  courseId: string;
  checkpointId?: string;
  date: string;
  minutes: number;
  summary: string;
  nextStep?: string;
  linkedNoteId?: string;
  markCheckpoint: boolean;
  createTask: boolean;
}

function SessionFormModal({
  courses,
  checkpoints,
  notes,
  initialCourseId,
  initialCheckpointId,
  initialMinutes,
  initialSummary,
  onClose,
  onSubmit,
}: {
  courses: StudyCourse[];
  checkpoints: StudyCheckpoint[];
  notes: Note[];
  initialCourseId: string;
  initialCheckpointId?: string;
  initialMinutes?: number;
  initialSummary?: string;
  onClose: () => void;
  onSubmit: (payload: SessionFormPayload) => void;
}) {
  const initialCourse = courses.find((course) => course.id === initialCourseId);
  const [courseId, setCourseId] = useState(initialCourse?.id ?? courses[0]?.id ?? '');
  const [date, setDate] = useState(localStudyDateKey());
  const [minutes, setMinutes] = useState(initialMinutes ? String(initialMinutes) : '45');
  const initialCheckpoints = checkpoints
    .filter((checkpoint) => checkpoint.courseId === (initialCourse?.id ?? courseId))
    .sort((a, b) => a.order - b.order);
  const [checkpointId, setCheckpointId] = useState(
    initialCheckpointId && initialCheckpoints.some((item) => item.id === initialCheckpointId)
      ? initialCheckpointId
      : '',
  );
  const [summary, setSummary] = useState(initialSummary ?? '');
  const [nextStep, setNextStep] = useState('');
  const [linkedNoteId, setLinkedNoteId] = useState('');
  const [markCheckpoint, setMarkCheckpoint] = useState(false);
  const [createTask, setCreateTask] = useState(false);
  const [error, setError] = useState('');

  useEscapeClose(onClose);

  const selectedCourse = courses.find((course) => course.id === courseId) ?? null;
  const courseCheckpoints = useMemo(
    () =>
      checkpoints
        .filter((checkpoint) => checkpoint.courseId === courseId)
        .sort((a, b) => a.order - b.order),
    [checkpoints, courseId],
  );
  const selectedCheckpoint =
    courseCheckpoints.find((checkpoint) => checkpoint.id === checkpointId) ?? null;
  const noteOptions = useMemo(
    () => notes.filter((note) => !note.archived).sort((a, b) => b.updatedAt - a.updatedAt),
    [notes],
  );

  const handleCourseChange = (nextCourseId: string) => {
    setCourseId(nextCourseId);
    const nextCheckpoints = checkpoints
      .filter((checkpoint) => checkpoint.courseId === nextCourseId)
      .sort((a, b) => a.order - b.order);
    const nextPending = nextCheckpoints.find((checkpoint) => !checkpoint.completed);
    setCheckpointId(nextPending?.id ?? '');
    setMarkCheckpoint(false);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!selectedCourse) {
      setError('Seleccioná un curso.');
      return;
    }
    const parsedMinutes = Number(minutes);
    if (!Number.isFinite(parsedMinutes) || parsedMinutes <= 0) {
      setError('Ingresá una duración válida en minutos.');
      return;
    }
    if (!isStudyDateKey(date)) {
      setError('Elegí una fecha válida.');
      return;
    }
    if (createTask && !nextStep.trim() && !summary.trim()) {
      setError('Para crear una tarea escribí un próximo paso o un resumen.');
      return;
    }
    onSubmit({
      courseId: selectedCourse.id,
      ...(checkpointId ? { checkpointId } : {}),
      date,
      minutes: Math.min(1440, Math.max(1, Math.round(parsedMinutes))),
      summary: summary.trim(),
      ...(nextStep.trim() ? { nextStep: nextStep.trim() } : {}),
      ...(linkedNoteId ? { linkedNoteId } : {}),
      markCheckpoint: markCheckpoint && Boolean(selectedCheckpoint) && !selectedCheckpoint?.completed,
      createTask,
    });
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm sm:p-5"
      onClick={onClose}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-label="Registrar sesión de estudio"
        onSubmit={handleSubmit}
        onClick={(event) => event.stopPropagation()}
        className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-line bg-surface p-4 shadow-soft sm:p-5"
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-ink">Registrar sesión</h3>
            <p className="mt-0.5 text-xs text-muted">
              Sumá minutos, guardá el foco y definí el próximo paso.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar formulario de sesión"
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-muted transition-colors hover:bg-surface-2 hover:text-ink"
          >
            <Icon name="cancel" size={15} />
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            <span className={LABEL_CLASS}>Curso</span>
            <select
              value={courseId}
              onChange={(event) => handleCourseChange(event.target.value)}
              className={INPUT_CLASS}
            >
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.title}
                </option>
              ))}
            </select>
          </label>

          <label>
            <span className={LABEL_CLASS}>Fecha</span>
            <input
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className={INPUT_CLASS}
            />
          </label>

          <div className="sm:col-span-2">
            <span className={LABEL_CLASS}>Duración</span>
            <div className="flex flex-wrap items-center gap-1.5">
              {[30, 45, 60, 90].map((value) => {
                const active = Number(minutes) === value;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setMinutes(String(value))}
                    aria-pressed={active}
                    className={`inline-flex min-h-[36px] cursor-pointer items-center rounded-xl border px-3 text-xs font-bold transition-colors ${
                      active
                        ? 'border-accent bg-accent text-accent-on'
                        : 'border-line bg-surface-2 text-muted hover:border-line-strong hover:text-ink'
                    }`}
                  >
                    {value} min
                  </button>
                );
              })}
              <label className="ml-auto flex items-center gap-1.5">
                <span className="text-[0.65rem] font-semibold text-muted">Otros</span>
                <input
                  type="number"
                  min={1}
                  max={1440}
                  value={minutes}
                  onChange={(event) => setMinutes(event.target.value)}
                  className="min-h-[36px] w-20 rounded-xl border border-line bg-surface-2/60 px-2 text-center text-xs font-bold tabular-nums text-ink outline-none focus:border-accent"
                />
                <span className="text-[0.65rem] text-muted">min</span>
              </label>
            </div>
          </div>

          <label className="sm:col-span-2">
            <span className={LABEL_CLASS}>Checkpoint trabajado (opcional)</span>
            <select
              value={checkpointId}
              onChange={(event) => {
                setCheckpointId(event.target.value);
                if (!event.target.value) setMarkCheckpoint(false);
              }}
              className={INPUT_CLASS}
              disabled={courseCheckpoints.length === 0}
            >
              <option value="">
                {courseCheckpoints.length === 0
                  ? 'Este curso no tiene checkpoints'
                  : 'Sin checkpoint específico'}
              </option>
              {courseCheckpoints.map((checkpoint) => (
                <option key={checkpoint.id} value={checkpoint.id}>
                  {checkpoint.order}. {checkpoint.title}
                  {checkpoint.completed ? ' (completado)' : ''}
                </option>
              ))}
            </select>
          </label>

          <label className="sm:col-span-2">
            <span className={LABEL_CLASS}>Resumen de la sesión</span>
            <textarea
              value={summary}
              onChange={(event) => setSummary(event.target.value)}
              rows={3}
              maxLength={2000}
              placeholder="Qué practicaste, qué entendiste, dudas o apuntes rápidos..."
              className={TEXTAREA_CLASS}
            />
          </label>

          <label className="sm:col-span-2">
            <span className={LABEL_CLASS}>Siguiente paso</span>
            <input
              value={nextStep}
              onChange={(event) => setNextStep(event.target.value)}
              maxLength={500}
              placeholder="Ej: Terminar el módulo 3 y hacer el ejercicio 5"
              className={INPUT_CLASS}
            />
          </label>

          <label className="sm:col-span-2">
            <span className={LABEL_CLASS}>Vincular nota (opcional)</span>
            <select
              value={linkedNoteId}
              onChange={(event) => setLinkedNoteId(event.target.value)}
              className={INPUT_CLASS}
            >
              <option value="">Sin nota vinculada</option>
              {noteOptions.map((note) => (
                <option key={note.id} value={note.id}>
                  {note.title || 'Nota sin título'}
                </option>
              ))}
            </select>
          </label>

          <div className="sm:col-span-2 grid gap-2 sm:grid-cols-2">
            <label
              className={`flex items-start gap-2 rounded-xl border p-3 text-xs ${
                selectedCheckpoint && !selectedCheckpoint.completed
                  ? 'border-line bg-surface-2/50 text-ink'
                  : 'border-line bg-surface-2/30 text-muted'
              }`}
            >
              <input
                type="checkbox"
                checked={markCheckpoint}
                disabled={!selectedCheckpoint || selectedCheckpoint.completed}
                onChange={(event) => setMarkCheckpoint(event.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
              />
              <span>
                <span className="block font-bold">Marcar checkpoint como completado</span>
                <span className="mt-0.5 block text-[0.65rem] text-muted">
                  {selectedCheckpoint
                    ? selectedCheckpoint.completed
                      ? 'El checkpoint seleccionado ya está completado.'
                      : `Se marcará “${selectedCheckpoint.title}”.`
                    : 'Elegí un checkpoint para usar esta opción.'}
                </span>
              </span>
            </label>

            <label className="flex items-start gap-2 rounded-xl border border-line bg-surface-2/50 p-3 text-xs text-ink">
              <input
                type="checkbox"
                checked={createTask}
                onChange={(event) => setCreateTask(event.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
              />
              <span>
                <span className="block font-bold">Crear tarea con el próximo paso</span>
                <span className="mt-0.5 block text-[0.65rem] text-muted">
                  Usa el siguiente paso (o el resumen) como título de la tarea.
                </span>
              </span>
            </label>
          </div>
        </div>

        {error && (
          <p role="alert" className="mt-3 text-xs font-semibold text-danger">
            {error}
          </p>
        )}

        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} className={SECONDARY_BUTTON}>
            Cancelar
          </button>
          <button type="submit" className={PRIMARY_BUTTON}>
            <Icon name="check" size={14} />
            Guardar sesión
          </button>
        </div>
      </form>
    </div>
  );
}

// ==========================================
// DRAWER: DETALLE DE CURSO
// ==========================================

function CourseDrawer({
  course,
  tracks,
  checkpoints,
  sessions,
  notes,
  tasks,
  onClose,
  onEdit,
  onDeleteCourse,
  onRegisterSession,
  onToggleCheckpoint,
  onCreateTask,
  onAddCheckpoint,
  onDeleteCheckpoint,
  onOpenTasks,
  onOpenNotes,
  onCreateNote,
  onLinkNote,
  onCloneFocus,
  escapeEnabled = true,
}: {
  course: StudyCourse;
  tracks: StudyTrack[];
  checkpoints: StudyCheckpoint[];
  sessions: StudySession[];
  notes: Note[];
  tasks: TaskItem[];
  escapeEnabled?: boolean;
  onClose: () => void;
  onEdit: () => void;
  onDeleteCourse: () => void;
  onRegisterSession: (options?: { checkpointId?: string; summary?: string }) => void;
  onToggleCheckpoint: (checkpoint: StudyCheckpoint, completed: boolean) => void;
  onCreateTask: (checkpoint: StudyCheckpoint) => void;
  onAddCheckpoint: (title: string) => void;
  onDeleteCheckpoint: (checkpointId: string) => void;
  onOpenTasks: () => void;
  onOpenNotes: () => void;
  onCreateNote: (input: { title: string; content: string }) => void;
  onLinkNote: (noteId: string) => void;
  onCloneFocus: (session: StudySession) => void;
}) {
  const [newCheckpoint, setNewCheckpoint] = useState('');
  const [noteComposerOpen, setNoteComposerOpen] = useState(false);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [linkNoteId, setLinkNoteId] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEscapeClose(onClose, escapeEnabled);

  const courseCheckpoints = useMemo(
    () => getCourseCheckpoints({ tracks, courses: [course], checkpoints, sessions }, course.id),
    [tracks, course, checkpoints, sessions],
  );
  const progress = useMemo(
    () => getCourseProgress(course, courseCheckpoints),
    [course, courseCheckpoints],
  );
  const courseSessions = useMemo(
    () => getCourseSessions({ tracks, courses: [course], checkpoints, sessions }, course.id),
    [tracks, course, checkpoints, sessions],
  );
  const totalMinutes = useMemo(
    () => getCourseMinutes({ tracks, courses: [course], checkpoints, sessions }, course.id),
    [tracks, course, checkpoints, sessions],
  );
  const lastSession = courseSessions[0];
  const nextStepTitle =
    progress.nextCheckpoint?.title ??
    lastSession?.nextStep ??
    (progress.source === 'manual'
      ? 'Registrá una sesión y definí tu próximo paso'
      : 'Todos los checkpoints están completos');
  const track = tracks.find((item) => item.id === course.trackId);
  const courseNotes = useMemo(
    () =>
      notes
        .filter((note) => noteMatchesCourse(note, course, courseSessions))
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [notes, course, courseSessions],
  );
  const linkableNotes = useMemo(
    () =>
      notes
        .filter((note) => !courseNotes.some((linked) => linked.id === note.id))
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [notes, courseNotes],
  );
  const linkedTaskForCheckpoint = (checkpoint: StudyCheckpoint) =>
    checkpoint.linkedTaskId
      ? tasks.find((task) => task.id === checkpoint.linkedTaskId) ?? null
      : null;
  const notesById = useMemo(() => new Map(notes.map((note) => [note.id, note])), [notes]);

  const submitCheckpoint = (event: FormEvent) => {
    event.preventDefault();
    const clean = newCheckpoint.trim();
    if (!clean) return;
    onAddCheckpoint(clean);
    setNewCheckpoint('');
  };

  const submitNote = (event: FormEvent) => {
    event.preventDefault();
    const title = noteTitle.trim();
    const content = noteContent.trim();
    if (!title && !content) return;
    onCreateNote({ title, content });
    setNoteTitle('');
    setNoteContent('');
    setNoteComposerOpen(false);
  };

  return (
    <>
      <div
        className="fixed inset-0 z-[100] bg-black/55 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`Detalle del curso ${course.title}`}
        className="fixed inset-y-0 right-0 z-[110] flex w-full max-w-2xl flex-col border-l border-line bg-surface shadow-2xl"
      >
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <ProviderBadge provider={course.provider} />
                <ModalityBadge modality={course.modality} />
                <span
                  className={`rounded-full border px-2 py-0.5 text-[0.62rem] font-bold ${COURSE_STATUS_STYLES[course.status]}`}
                >
                  {STUDY_COURSE_STATUS_LABELS[course.status]}
                </span>
                {track && (
                  <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[0.62rem] font-semibold text-muted">
                    {track.title}
                  </span>
                )}
              </div>
              <h2 className="mt-2 text-lg font-bold leading-snug text-ink">{course.title}</h2>
              {course.scheduleHint && (
                <p className="mt-1 flex items-center gap-1.5 text-xs text-muted">
                  <Icon name="calendar" size={13} className="shrink-0" />
                  {course.scheduleHint}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar detalle del curso"
              className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl text-muted transition-colors hover:bg-surface-2 hover:text-ink"
            >
              <Icon name="cancel" size={16} />
            </button>
          </div>

          <div className="mt-4 rounded-2xl border border-accent/25 bg-accent-soft/60 p-3.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[0.62rem] font-bold uppercase tracking-wider text-accent-ink">
                  Próximo paso
                </p>
                <p className="mt-0.5 text-sm font-bold text-ink">{nextStepTitle}</p>
                {lastSession && (
                  <p className="mt-1 text-[0.68rem] text-muted">
                    Última sesión: {formatDateKey(lastSession.date)} ·{' '}
                    {formatStudyMinutes(lastSession.minutes)}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    onRegisterSession({
                      ...(progress.nextCheckpoint
                        ? { checkpointId: progress.nextCheckpoint.id }
                        : {}),
                    })
                  }
                  className={PRIMARY_BUTTON}
                >
                  <Icon name="plus" size={13} />
                  Registrar sesión
                </button>
                {lastSession && (
                  <button
                    type="button"
                    onClick={() => onCloneFocus(lastSession)}
                    className={SECONDARY_BUTTON}
                  >
                    <Icon name="history" size={13} />
                    Clonar foco
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="mt-4 grid gap-2 sm:grid-cols-3">
            <div className="rounded-2xl border border-line bg-surface-2/40 p-3">
              <p className="text-[0.62rem] font-bold uppercase tracking-wider text-muted">
                Progreso
              </p>
              <p className="mt-1 text-sm font-bold text-ink">
                {progress.source === 'checkpoints'
                  ? `${progress.done}/${progress.total} checkpoints`
                  : `Manual · ${progress.percent}%`}
              </p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-3">
                <div
                  className="h-full rounded-full bg-accent transition-all"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
            </div>
            <div className="rounded-2xl border border-line bg-surface-2/40 p-3">
              <p className="text-[0.62rem] font-bold uppercase tracking-wider text-muted">
                Tiempo acumulado
              </p>
              <p className="mt-1 text-sm font-bold text-ink">{formatStudyMinutes(totalMinutes)}</p>
              <p className="mt-1 text-[0.65rem] text-muted">
                {courseSessions.length} {courseSessions.length === 1 ? 'sesión' : 'sesiones'}
              </p>
            </div>
            <div className="rounded-2xl border border-line bg-surface-2/40 p-3">
              <p className="text-[0.62rem] font-bold uppercase tracking-wider text-muted">
                Última actividad
              </p>
              <p className="mt-1 text-sm font-bold text-ink">
                {lastSession
                  ? formatDateKey(lastSession.date)
                  : timestampToDateLabel(course.updatedAt)}
              </p>
              <button
                type="button"
                onClick={onEdit}
                className="mt-1 inline-flex cursor-pointer items-center gap-1 text-[0.65rem] font-bold text-accent-ink hover:underline"
              >
                <Icon name="edit" size={11} />
                Editar curso
              </button>
            </div>
          </div>

          <section className="mt-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-ink">
                Checkpoints{' '}
                <span className="text-xs font-semibold text-muted">
                  ({progress.done}/{progress.total})
                </span>
              </h3>
            </div>

            {courseCheckpoints.length === 0 ? (
              <p className="mt-2 rounded-xl border border-dashed border-line p-3 text-xs text-muted">
                Sin checkpoints todavía. Agregá el primero para seguir el avance automáticamente.
              </p>
            ) : (
              <ul className="mt-2 space-y-1.5">
                {courseCheckpoints.map((checkpoint) => {
                  const linkedTask = linkedTaskForCheckpoint(checkpoint);
                  return (
                    <li
                      key={checkpoint.id}
                      className={`flex items-start gap-2 rounded-xl border p-2.5 ${
                        checkpoint.completed
                          ? 'border-line bg-surface-2/30'
                          : 'border-line bg-surface-2/60'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onToggleCheckpoint(checkpoint, !checkpoint.completed)}
                        aria-label={
                          checkpoint.completed
                            ? `Marcar ${checkpoint.title} como pendiente`
                            : `Completar ${checkpoint.title}`
                        }
                        aria-pressed={checkpoint.completed}
                        className={`mt-0.5 grid h-5 w-5 shrink-0 cursor-pointer place-items-center rounded-full border transition-colors ${
                          checkpoint.completed
                            ? 'border-low bg-low text-accent-on'
                            : 'border-line-strong bg-surface text-muted hover:border-accent'
                        }`}
                      >
                        {checkpoint.completed && <Icon name="check" size={11} />}
                      </button>
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-xs font-bold ${
                            checkpoint.completed ? 'text-muted line-through' : 'text-ink'
                          }`}
                        >
                          {checkpoint.order}. {checkpoint.title}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          {linkedTask ? (
                            <>
                              <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-[0.6rem] font-bold text-accent-ink">
                                Tarea vinculada
                              </span>
                              <button
                                type="button"
                                onClick={onOpenTasks}
                                className={GHOST_BUTTON}
                              >
                                Ver tarea
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onCreateTask(checkpoint)}
                              className="inline-flex min-h-[28px] cursor-pointer items-center gap-1 rounded-lg border border-line bg-surface px-2 text-[0.65rem] font-bold text-ink transition-colors hover:border-accent hover:text-accent-ink"
                            >
                              → Tarea
                            </button>
                          )}
                          {checkpoint.completedAt && checkpoint.completed && (
                            <span className="text-[0.62rem] text-muted">
                              {timestampToDateLabel(checkpoint.completedAt)}
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteCheckpoint(checkpoint.id)}
                        aria-label={`Eliminar checkpoint ${checkpoint.title}`}
                        className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted transition-colors hover:bg-danger-soft hover:text-danger"
                      >
                        <Icon name="cancel" size={12} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            <form onSubmit={submitCheckpoint} className="mt-2 flex gap-1.5">
              <input
                value={newCheckpoint}
                onChange={(event) => setNewCheckpoint(event.target.value)}
                maxLength={180}
                placeholder="Agregar checkpoint rápido..."
                className={INPUT_CLASS}
              />
              <button
                type="submit"
                disabled={!newCheckpoint.trim()}
                className={`${PRIMARY_BUTTON} shrink-0`}
              >
                <Icon name="plus" size={13} />
                Agregar
              </button>
            </form>
          </section>

          <section className="mt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-ink">
                Notas asociadas{' '}
                <span className="text-xs font-semibold text-accent-ink">
                  #{STUDY_PROVIDER_TAGS[course.provider]}
                </span>
              </h3>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setNoteComposerOpen((open) => !open)}
                  className={SECONDARY_BUTTON}
                >
                  <Icon name="plus" size={13} />
                  Nueva nota
                </button>
                <button type="button" onClick={onOpenNotes} className={GHOST_BUTTON}>
                  Abrir Notas
                </button>
              </div>
            </div>

            {noteComposerOpen && (
              <form
                onSubmit={submitNote}
                className="mt-2 space-y-2 rounded-xl border border-line bg-surface-2/40 p-3"
              >
                <input
                  value={noteTitle}
                  onChange={(event) => setNoteTitle(event.target.value)}
                  maxLength={120}
                  placeholder={`Notas de ${course.title}`}
                  className={INPUT_CLASS}
                />
                <textarea
                  value={noteContent}
                  onChange={(event) => setNoteContent(event.target.value)}
                  rows={3}
                  maxLength={10000}
                  placeholder="Escribí el apunte o resumen..."
                  className={TEXTAREA_CLASS}
                />
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setNoteComposerOpen(false)}
                    className={SECONDARY_BUTTON}
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={!noteTitle.trim() && !noteContent.trim()}
                    className={PRIMARY_BUTTON}
                  >
                    Guardar nota
                  </button>
                </div>
              </form>
            )}

            {courseNotes.length === 0 ? (
              <p className="mt-2 rounded-xl border border-dashed border-line p-3 text-xs text-muted">
                Todavía no hay notas asociadas. Creá una nueva o vinculá una existente con el tag #
                {STUDY_PROVIDER_TAGS[course.provider]}.
              </p>
            ) : (
              <ul className="mt-2 space-y-1.5">
                {courseNotes.map((note) => (
                  <li
                    key={note.id}
                    className="rounded-xl border border-line bg-surface-2/50 p-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-ink">
                          {note.title || 'Nota sin título'}
                        </p>
                        {note.content && (
                          <p className="mt-0.5 line-clamp-2 whitespace-pre-line text-[0.65rem] text-muted">
                            {note.content}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 flex-wrap justify-end gap-1">
                        {note.tags.slice(0, 3).map((tag) => (
                          <span
                            key={tag}
                            className="rounded-full bg-surface px-2 py-0.5 text-[0.58rem] font-semibold text-muted"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {linkableNotes.length > 0 && (
              <label className="mt-2 block">
                <span className={LABEL_CLASS}>Vincular nota existente</span>
                <select
                  value={linkNoteId}
                  onChange={(event) => {
                    const nextId = event.target.value;
                    setLinkNoteId(nextId);
                    if (nextId) {
                      onLinkNote(nextId);
                      setLinkNoteId('');
                    }
                  }}
                  className={INPUT_CLASS}
                >
                  <option value="">Elegí una nota para agregarle el tag del curso...</option>
                  {linkableNotes.map((note) => (
                    <option key={note.id} value={note.id}>
                      {note.title || 'Nota sin título'}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </section>

          <section className="mt-5">
            <h3 className="text-sm font-bold text-ink">Historial de sesiones</h3>
            {courseSessions.length === 0 ? (
              <div className="mt-2 rounded-xl border border-dashed border-line p-4 text-center">
                <p className="text-xs font-semibold text-ink">Sin sesiones registradas</p>
                <p className="mt-1 text-[0.68rem] text-muted">
                  Registrá tu primera sesión para empezar a medir horas y foco.
                </p>
                <button
                  type="button"
                  onClick={() => onRegisterSession()}
                  className={`${PRIMARY_BUTTON} mt-2`}
                >
                  <Icon name="plus" size={13} />
                  Registrar primera sesión
                </button>
              </div>
            ) : (
              <ul className="mt-2 space-y-1.5">
                {courseSessions.map((session, index) => {
                  const checkpoint = session.checkpointId
                    ? checkpoints.find((item) => item.id === session.checkpointId)
                    : undefined;
                  const linkedNote = session.linkedNoteId
                    ? notesById.get(session.linkedNoteId)
                    : undefined;
                  return (
                    <li
                      key={session.id}
                      className="rounded-xl border border-line bg-surface-2/40 p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-bold text-ink">
                            {formatDateKey(session.date)}
                          </span>
                          <span className="rounded-full bg-surface px-2 py-0.5 text-[0.62rem] font-bold text-muted">
                            {formatStudyMinutes(session.minutes)}
                          </span>
                          {checkpoint && (
                            <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[0.6rem] font-semibold text-accent-ink">
                              {checkpoint.order}. {checkpoint.title}
                            </span>
                          )}
                        </div>
                        {index === 0 && (
                          <button
                            type="button"
                            onClick={() => onCloneFocus(session)}
                            className={GHOST_BUTTON}
                          >
                            <Icon name="history" size={12} />
                            Clonar foco de la última
                          </button>
                        )}
                      </div>
                      {session.summary && (
                        <p className="mt-1 whitespace-pre-line text-xs text-ink/85">
                          {session.summary}
                        </p>
                      )}
                      {session.nextStep && (
                        <p className="mt-1 text-[0.68rem] text-accent-ink">
                          <strong>Próximo paso:</strong> {session.nextStep}
                        </p>
                      )}
                      {linkedNote && (
                        <p className="mt-1 text-[0.62rem] text-muted">
                          Nota vinculada: {linkedNote.title || 'Nota sin título'}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <div className="mt-6 flex items-center justify-between gap-2 border-t border-line pt-4">
            <div>
              {confirmDelete ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onDeleteCourse}
                    className="inline-flex min-h-[34px] cursor-pointer items-center rounded-lg bg-danger px-3 text-[0.68rem] font-bold text-white"
                  >
                    Confirmar eliminar curso
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className={GHOST_BUTTON}
                  >
                    No
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg px-2 text-[0.68rem] font-bold text-danger transition-colors hover:bg-danger-soft"
                >
                  <Icon name="delete" size={13} />
                  Eliminar curso
                </button>
              )}
            </div>
            <button type="button" onClick={onEdit} className={SECONDARY_BUTTON}>
              <Icon name="edit" size={13} />
              Editar curso
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}

// ==========================================
// TARJETAS / FILAS
// ==========================================

function CourseCard({
  data,
  course,
  track,
  onOpen,
  onEdit,
  onRegisterSession,
}: {
  data: StudyCoursesData;
  course: StudyCourse;
  track?: StudyTrack;
  onOpen: () => void;
  onEdit: () => void;
  onRegisterSession: () => void;
}) {
  const checkpoints = getCourseCheckpoints(data, course.id);
  const progress = getCourseProgress(course, checkpoints);
  const lastSession = getLastCourseSession(data, course.id);
  const totalMinutes = getCourseMinutes(data, course.id);
  const nextStep =
    progress.nextCheckpoint?.title ??
    lastSession?.nextStep ??
    (progress.source === 'checkpoints'
      ? 'Todos los checkpoints completados'
      : 'Definí tu próximo paso en una sesión');
  const lastActivity = lastSession
    ? `Última sesión: ${formatDateKey(lastSession.date)}`
    : `Actualizado: ${timestampToDateLabel(course.updatedAt)}`;

  return (
    <article className="flex flex-col rounded-2xl border border-line bg-surface p-4 shadow-soft">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <ProviderBadge provider={course.provider} />
            <ModalityBadge modality={course.modality} />
            <span
              className={`rounded-full border px-2 py-0.5 text-[0.62rem] font-bold ${COURSE_STATUS_STYLES[course.status]}`}
            >
              {STUDY_COURSE_STATUS_LABELS[course.status]}
            </span>
            {track && (
              <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[0.62rem] font-semibold text-muted">
                {track.title}
              </span>
            )}
          </div>
          <h3 className="mt-2 text-sm font-bold leading-snug text-ink">{course.title}</h3>
          {course.scheduleHint && (
            <p className="mt-1 flex items-center gap-1.5 text-[0.7rem] text-muted">
              <Icon name="calendar" size={12} className="shrink-0" />
              {course.scheduleHint}
            </p>
          )}
        </div>
      </div>

      <div className="mt-3">
        <div className="flex items-center justify-between gap-2 text-[0.65rem] font-bold text-muted">
          <span>
            {progress.source === 'checkpoints'
              ? `${progress.done}/${progress.total} checkpoints`
              : 'Progreso manual'}
          </span>
          <span className="tabular-nums">{progress.percent}%</span>
        </div>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-3">
          <div
            className="h-full rounded-full bg-accent transition-all"
            style={{ width: `${progress.percent}%` }}
          />
        </div>
      </div>

      <div className="mt-3 rounded-xl bg-surface-2/60 px-3 py-2">
        <p className="text-[0.6rem] font-bold uppercase tracking-wider text-muted">
          Próximo paso
        </p>
        <p className="mt-0.5 line-clamp-2 text-xs font-semibold text-ink">{nextStep}</p>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.65rem] text-muted">
        <span>{lastActivity}</span>
        <span>{formatStudyMinutes(totalMinutes)} acumulados</span>
      </div>

      <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-3">
        <button type="button" onClick={onRegisterSession} className={PRIMARY_BUTTON}>
          <Icon name="plus" size={13} />
          Registrar sesión
        </button>
        <button type="button" onClick={onOpen} className={SECONDARY_BUTTON}>
          <Icon name="globe" size={13} />
          Abrir detalle
        </button>
        <button type="button" onClick={onEdit} className={GHOST_BUTTON}>
          <Icon name="edit" size={12} />
          Editar
        </button>
      </div>
    </article>
  );
}

function CheckpointTaskButton({
  checkpoint,
  course,
  tasks,
  onCreateTask,
  onOpenTasks,
}: {
  checkpoint: StudyCheckpoint;
  course: StudyCourse;
  tasks: TaskItem[];
  onCreateTask: (checkpoint: StudyCheckpoint, course: StudyCourse) => void;
  onOpenTasks: () => void;
}) {
  const linked = checkpoint.linkedTaskId
    ? tasks.find((task) => task.id === checkpoint.linkedTaskId)
    : undefined;

  if (linked) {
    return (
      <button type="button" onClick={onOpenTasks} className={GHOST_BUTTON}>
        Ver tarea
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={() => onCreateTask(checkpoint, course)}
      className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-lg border border-line bg-surface px-2.5 text-[0.65rem] font-bold text-ink transition-colors hover:border-accent hover:text-accent-ink"
    >
      → Tarea
    </button>
  );
}

// ==========================================
// SECCIÓN PRINCIPAL
// ==========================================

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
