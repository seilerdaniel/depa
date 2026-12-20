'use client';

import { useState, type FormEvent } from 'react';
import {
  isStudyDateKey,
  STUDY_TRACK_STATUSES,
  STUDY_TRACK_STATUS_LABELS,
} from '@/lib/studyCourses';
import type { StudyTrack, StudyTrackStatus } from '@/lib/types';
import { Icon } from '../Icon';
import {
  GHOST_BUTTON,
  INPUT_CLASS,
  LABEL_CLASS,
  PRIMARY_BUTTON,
  SECONDARY_BUTTON,
  TEXTAREA_CLASS,
  useEscapeClose,
} from './studyUi';

export interface TrackFormPayload {
  title: string;
  description?: string;
  status: StudyTrackStatus;
  targetDate?: string;
}

export function TrackFormModal({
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
