'use client';

import {
  formatStudyMinutes,
  getCourseCheckpoints,
  getCourseMinutes,
  getCourseProgress,
  getLastCourseSession,
  STUDY_COURSE_STATUS_LABELS,
} from '@/lib/studyCourses';
import type { StudyCourse, StudyCoursesData, StudyTrack } from '@/lib/types';
import { Icon } from '../Icon';
import {
  COURSE_STATUS_STYLES,
  GHOST_BUTTON,
  ModalityBadge,
  PRIMARY_BUTTON,
  ProviderBadge,
  SECONDARY_BUTTON,
  formatDateKey,
  timestampToDateLabel,
} from './studyUi';

export function CourseCard({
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
