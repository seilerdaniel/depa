'use client';

import { useState, type FormEvent } from 'react';
import {
  STUDY_COURSE_MODALITIES,
  STUDY_COURSE_PROVIDERS,
  STUDY_COURSE_STATUSES,
  STUDY_COURSE_STATUS_LABELS,
  STUDY_MODALITY_LABELS,
  STUDY_PROVIDER_LABELS,
} from '@/lib/studyCourses';
import type {
  StudyCourse,
  StudyCourseModality,
  StudyCourseProvider,
  StudyCourseStatus,
  StudyTrack,
} from '@/lib/types';
import { Icon } from '../Icon';
import {
  INPUT_CLASS,
  LABEL_CLASS,
  PRIMARY_BUTTON,
  SECONDARY_BUTTON,
  TEXTAREA_CLASS,
  parseCheckpointLines,
  useEscapeClose,
} from './studyUi';

export interface CourseFormPayload {
  title: string;
  trackId?: string;
  provider: StudyCourseProvider;
  modality: StudyCourseModality;
  status: StudyCourseStatus;
  scheduleHint?: string;
  manualProgress?: number;
  checkpointLines: string[];
}

export function CourseFormModal({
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
