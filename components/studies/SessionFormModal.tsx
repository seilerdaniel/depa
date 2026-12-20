'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { isStudyDateKey, localStudyDateKey } from '@/lib/studyCourses';
import type { Note, StudyCheckpoint, StudyCourse } from '@/lib/types';
import { Icon } from '../Icon';
import {
  INPUT_CLASS,
  LABEL_CLASS,
  PRIMARY_BUTTON,
  SECONDARY_BUTTON,
  TEXTAREA_CLASS,
  useEscapeClose,
} from './studyUi';

export interface SessionFormPayload {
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

export function SessionFormModal({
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
