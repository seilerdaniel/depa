'use client';

import { useMemo, useState, type FormEvent } from 'react';
import {
  formatStudyMinutes,
  getCourseCheckpoints,
  getCourseMinutes,
  getCourseProgress,
  getCourseSessions,
  noteMatchesCourse,
  STUDY_COURSE_STATUS_LABELS,
  STUDY_PROVIDER_TAGS,
} from '@/lib/studyCourses';
import type {
  Note,
  StudyCheckpoint,
  StudyCourse,
  StudySession,
  StudyTrack,
  TaskItem,
} from '@/lib/types';
import { Icon } from '../Icon';
import {
  COURSE_STATUS_STYLES,
  GHOST_BUTTON,
  INPUT_CLASS,
  LABEL_CLASS,
  ModalityBadge,
  PRIMARY_BUTTON,
  ProviderBadge,
  SECONDARY_BUTTON,
  TEXTAREA_CLASS,
  formatDateKey,
  timestampToDateLabel,
  useEscapeClose,
} from './studyUi';

export function CourseDrawer({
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
