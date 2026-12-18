'use client';

import { useMemo, useState } from 'react';
import {
  STUDY_KIND_LABELS,
  STUDY_STATUSES,
  STUDY_STATUS_LABELS,
} from '@/lib/config';
import type { StudyItem, StudyKind, StudyStatus } from '@/lib/types';
import { useStudies } from '@/state/AppProvider';
import { Icon } from './Icon';

interface StudyFormState {
  title: string;
  description: string;
  status: StudyStatus;
  platform: string;
  instructor: string;
  url: string;
  progress: string;
  institution: string;
  period: string;
  grade: string;
  content: string;
  tags: string;
}

const STATUS_STYLES: Record<StudyStatus, string> = {
  pendiente: 'border-line bg-surface-2 text-muted',
  en_curso: 'border-accent/30 bg-accent/10 text-accent-ink',
  completado: 'border-low/30 bg-low/10 text-low',
  pausado: 'border-medium/30 bg-medium/10 text-medium',
};

const KIND_TABS: StudyKind[] = ['university', 'note'];

function toSafeExternalUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function emptyForm(status: StudyStatus = 'pendiente'): StudyFormState {
  return {
    title: '',
    description: '',
    status,
    platform: '',
    instructor: '',
    url: '',
    progress: '0',
    institution: '',
    period: '',
    grade: '',
    content: '',
    tags: '',
  };
}

function toForm(study: StudyItem): StudyFormState {
  return {
    title: study.title,
    description: study.description,
    status: study.status,
    platform: study.platform,
    instructor: study.instructor,
    url: study.url,
    progress: String(study.progress),
    institution: study.institution,
    period: study.period,
    grade: study.grade == null ? '' : String(study.grade),
    content: study.content,
    tags: study.tags.join(', '),
  };
}

function splitTags(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean),
    ),
  ).slice(0, 12);
}

function searchBlob(study: StudyItem): string {
  return [
    study.title,
    study.description,
    study.platform,
    study.instructor,
    study.institution,
    study.period,
    study.content,
    ...study.tags,
  ]
    .join(' ')
    .toLocaleLowerCase('es');
}

export function StudyLibrarySection() {
  const { studies, isLoading, addStudy, updateStudy, deleteStudy } = useStudies();
  const [tab, setTab] = useState<StudyKind>('university');
  const [query, setQuery] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formKind, setFormKind] = useState<StudyKind>('course');
  const [form, setForm] = useState<StudyFormState>(() => emptyForm());
  const [error, setError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const counts = useMemo(() => {
    const result: Record<StudyKind, number> = { course: 0, university: 0, note: 0 };
    for (const study of studies) result[study.kind] += 1;
    return result;
  }, [studies]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase('es');
    return studies
      .filter((study) => study.kind === tab)
      .filter((study) => !needle || searchBlob(study).includes(needle))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [studies, tab, query]);

  const closeForm = () => {
    setFormOpen(false);
    setEditingId(null);
    setError('');
    setForm(emptyForm());
  };

  const openCreate = () => {
    setEditingId(null);
    setFormKind(tab);
    setForm(emptyForm());
    setError('');
    setFormOpen(true);
  };

  const openEdit = (study: StudyItem) => {
    setEditingId(study.id);
    setFormKind(study.kind);
    setForm(toForm(study));
    setError('');
    setFormOpen(true);
  };

  const patchForm = <K extends keyof StudyFormState>(key: K, value: StudyFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const title = form.title.trim();
    if (!title) {
      setError('Escribí un título para guardar el estudio.');
      return;
    }

    const parsedProgress = Number(form.progress);
    const progress = Number.isFinite(parsedProgress)
      ? Math.max(0, Math.min(100, Math.round(parsedProgress)))
      : 0;

    const rawGradeTrimmed = form.grade.trim();
    const parsedGrade = Number(rawGradeTrimmed);
    if (rawGradeTrimmed && (!Number.isFinite(parsedGrade) || parsedGrade < 0)) {
      setError('Ingresá una nota válida mayor o igual a 0.');
      return;
    }
    const grade = rawGradeTrimmed ? parsedGrade : null;

    const payload = {
      title,
      kind: formKind,
      description: form.description,
      status: form.status,
      platform: form.platform,
      instructor: form.instructor,
      url: form.url,
      progress,
      institution: form.institution,
      period: form.period,
      grade,
      content: form.content,
      tags: splitTags(form.tags),
    };

    if (editingId) {
      updateStudy(editingId, payload);
    } else {
      addStudy(payload);
    }

    closeForm();
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-3 shadow-soft sm:flex-row sm:items-center sm:justify-between">
        <div role="tablist" aria-label="Biblioteca de estudios" className="grid flex-1 gap-2 sm:grid-cols-2">
          {KIND_TABS.map((kind) => {
            const active = tab === kind;
            return (
              <button
                key={kind}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setTab(kind);
                  setConfirmDeleteId(null);
                  closeForm();
                }}
                className={`inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-xl px-3.5 text-xs font-bold transition-colors ${
                  active
                    ? 'bg-accent text-accent-on shadow-sm'
                    : 'bg-surface-2 text-muted hover:text-ink'
                }`}
              >
                <Icon
                  name={kind === 'note' ? 'notes' : kind === 'course' ? 'globe' : 'calendar'}
                  size={14}
                />
                {STUDY_KIND_LABELS[kind]}
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[0.62rem] tabular-nums ${
                    active ? 'bg-accent-on/20' : 'bg-surface-3 text-muted'
                  }`}
                >
                  {counts[kind]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <label className="relative flex-1 sm:w-56">
            <span className="sr-only">Buscar en estudios</span>
            <Icon
              name="search"
              size={14}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar..."
              className="h-[38px] w-full rounded-xl border border-line bg-surface-2 pl-8 pr-3 text-xs text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/20"
            />
          </label>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-3.5 text-xs font-bold text-accent-on shadow-sm transition-all hover:brightness-110 active:scale-[0.99]"
          >
            <Icon name="plus" size={14} />
            Nuevo
          </button>
        </div>
      </div>

      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-line bg-surface p-5 shadow-soft"
        >
          <div className="mb-4 flex items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-ink">
              {editingId ? 'Editar' : 'Nuevo'} {STUDY_KIND_LABELS[formKind].toLowerCase()}
            </h3>
            <button
              type="button"
              onClick={closeForm}
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-ink"
              aria-label="Cerrar formulario"
            >
              <Icon name="cancel" size={15} />
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="sm:col-span-2">
              <span className="mb-1 block text-[0.68rem] font-bold uppercase tracking-wider text-muted">
                Título
              </span>
              <input
                value={form.title}
                onChange={(event) => patchForm('title', event.target.value)}
                maxLength={160}
                placeholder={
                  formKind === 'course'
                    ? 'Ej: Curso de React Avanzado'
                    : formKind === 'university'
                      ? 'Ej: Álgebra Lineal'
                      : 'Ej: Resumen de la unidad 3'
                }
                className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/20"
              />
            </label>

            <label>
              <span className="mb-1 block text-[0.68rem] font-bold uppercase tracking-wider text-muted">
                Estado
              </span>
              <select
                value={form.status}
                onChange={(event) => patchForm('status', event.target.value as StudyStatus)}
                className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/20"
              >
                {STUDY_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {STUDY_STATUS_LABELS[status]}
                  </option>
                ))}
              </select>
            </label>

            {formKind === 'course' && (
              <>
                <label>
                  <span className="mb-1 block text-[0.68rem] font-bold uppercase tracking-wider text-muted">
                    Plataforma
                  </span>
                  <input
                    value={form.platform}
                    onChange={(event) => patchForm('platform', event.target.value)}
                    maxLength={120}
                    placeholder="Coursera, Udemy, YouTube..."
                    className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/20"
                  />
                </label>
                <label>
                  <span className="mb-1 block text-[0.68rem] font-bold uppercase tracking-wider text-muted">
                    Instructor
                  </span>
                  <input
                    value={form.instructor}
                    onChange={(event) => patchForm('instructor', event.target.value)}
                    maxLength={120}
                    placeholder="Nombre del docente"
                    className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/20"
                  />
                </label>
                <label>
                  <span className="mb-1 block text-[0.68rem] font-bold uppercase tracking-wider text-muted">
                    Enlace
                  </span>
                  <input
                    value={form.url}
                    onChange={(event) => patchForm('url', event.target.value)}
                    maxLength={2048}
                    placeholder="https://..."
                    className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/20"
                  />
                </label>
                <label>
                  <span className="mb-1 block text-[0.68rem] font-bold uppercase tracking-wider text-muted">
                    Progreso (%)
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={form.progress}
                    onChange={(event) => patchForm('progress', event.target.value)}
                    className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/20"
                  />
                </label>
              </>
            )}

            {formKind === 'university' && (
              <>
                <label>
                  <span className="mb-1 block text-[0.68rem] font-bold uppercase tracking-wider text-muted">
                    Institución
                  </span>
                  <input
                    value={form.institution}
                    onChange={(event) => patchForm('institution', event.target.value)}
                    maxLength={120}
                    placeholder="Universidad"
                    className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/20"
                  />
                </label>
                <label>
                  <span className="mb-1 block text-[0.68rem] font-bold uppercase tracking-wider text-muted">
                    Período
                  </span>
                  <input
                    value={form.period}
                    onChange={(event) => patchForm('period', event.target.value)}
                    maxLength={80}
                    placeholder="2026 · 1er cuatrimestre"
                    className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/20"
                  />
                </label>
                <label>
                  <span className="mb-1 block text-[0.68rem] font-bold uppercase tracking-wider text-muted">
                    Nota final
                  </span>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={form.grade}
                    onChange={(event) => patchForm('grade', event.target.value)}
                    placeholder="Opcional"
                    className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/20"
                  />
                </label>
                <label>
                  <span className="mb-1 block text-[0.68rem] font-bold uppercase tracking-wider text-muted">
                    Enlace (campus / programa)
                  </span>
                  <input
                    value={form.url}
                    onChange={(event) => patchForm('url', event.target.value)}
                    maxLength={2048}
                    placeholder="https://..."
                    className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/20"
                  />
                </label>
              </>
            )}

            {formKind === 'note' && (
              <label className="sm:col-span-2">
                <span className="mb-1 block text-[0.68rem] font-bold uppercase tracking-wider text-muted">
                  Contenido del apunte
                </span>
                <textarea
                  value={form.content}
                  onChange={(event) => patchForm('content', event.target.value)}
                  rows={5}
                  maxLength={20000}
                  placeholder="Escribí el resumen, fórmulas o ideas clave..."
                  className="w-full resize-y rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/20"
                />
              </label>
            )}

            <label className="sm:col-span-2">
              <span className="mb-1 block text-[0.68rem] font-bold uppercase tracking-wider text-muted">
                Descripción
              </span>
              <textarea
                value={form.description}
                onChange={(event) => patchForm('description', event.target.value)}
                rows={2}
                maxLength={2000}
                placeholder="Notas generales, objetivos o temario..."
                className="w-full resize-y rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/20"
              />
            </label>

            <label className="sm:col-span-2">
              <span className="mb-1 block text-[0.68rem] font-bold uppercase tracking-wider text-muted">
                Etiquetas
              </span>
              <input
                value={form.tags}
                onChange={(event) => patchForm('tags', event.target.value)}
                placeholder="Separadas por coma: matemática, final, resumen"
                className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/20"
              />
            </label>
          </div>

          {error && (
            <p role="alert" className="mt-3 text-xs font-semibold text-danger">
              {error}
            </p>
          )}

          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={closeForm}
              className="min-h-[40px] cursor-pointer rounded-xl px-4 text-xs font-bold text-muted transition-colors hover:bg-surface-2 hover:text-ink"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="min-h-[40px] cursor-pointer rounded-xl bg-accent px-5 text-xs font-bold text-accent-on shadow-sm transition-all hover:brightness-110 active:scale-[0.99]"
            >
              {editingId ? 'Guardar cambios' : 'Agregar'}
            </button>
          </div>
        </form>
      )}

      {isLoading ? (
        <p className="animate-pulse rounded-2xl border border-line bg-surface p-6 text-center text-sm text-muted">
          Cargando estudios...
        </p>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-surface-2/30 p-10 text-center">
          <p className="text-sm font-bold text-ink">
            {query.trim()
              ? 'No encontramos resultados'
              : `Todavía no hay ${STUDY_KIND_LABELS[tab].toLowerCase()}`}
          </p>
          <p className="mt-1 text-xs text-muted">
            {query.trim()
              ? 'Probá con otra búsqueda.'
              : 'Agregá el primero con el botón “Nuevo”.'}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {filtered.map((study) => {
            const safeHref = toSafeExternalUrl(study.url);
            return (
              <article
                key={study.id}
                className="flex flex-col rounded-2xl border border-line bg-surface p-4 shadow-soft"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-bold text-ink">{study.title}</h3>
                    <p className="mt-0.5 text-[0.7rem] text-muted">
                      {study.kind === 'course' &&
                        [study.platform, study.instructor].filter(Boolean).join(' · ')}
                      {study.kind === 'university' &&
                        [study.institution, study.period].filter(Boolean).join(' · ')}
                      {study.kind === 'note' &&
                        (study.tags.length > 0
                          ? study.tags.map((tag) => `#${tag}`).join(' ')
                          : 'Apunte')}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[0.62rem] font-bold ${STATUS_STYLES[study.status]}`}
                  >
                    {STUDY_STATUS_LABELS[study.status]}
                  </span>
                </div>

                {study.description && (
                  <p className="mt-2 line-clamp-2 text-xs text-muted">{study.description}</p>
                )}

                {study.kind === 'note' && study.content && (
                  <p className="mt-2 line-clamp-3 whitespace-pre-line text-xs text-ink/80">
                    {study.content}
                  </p>
                )}

                {study.kind === 'course' && (
                  <div className="mt-3">
                    <div className="flex items-center justify-between text-[0.65rem] font-bold text-muted">
                      <span>Progreso</span>
                      <span className="tabular-nums">{study.progress}%</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-3">
                      <div
                        className="h-full rounded-full bg-accent transition-all"
                        style={{ width: `${study.progress}%` }}
                      />
                    </div>
                  </div>
                )}

                {study.kind === 'university' && study.grade != null && (
                  <p className="mt-3 text-xs font-bold text-ink">
                    Nota final: <span className="tabular-nums">{study.grade}</span>
                  </p>
                )}

                {study.tags.length > 0 && study.kind !== 'note' && (
                  <div className="mt-3 flex flex-wrap gap-1">
                    {study.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-surface-2 px-2 py-0.5 text-[0.6rem] font-semibold text-muted"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}

                <div className="mt-auto flex items-center justify-between gap-2 pt-3">
                  {safeHref ? (
                    <a
                      href={safeHref}
                      target="_blank"
                      rel="noreferrer"
                      className="truncate text-[0.7rem] font-bold text-accent-ink hover:underline"
                    >
                      Abrir enlace
                    </a>
                  ) : (
                    <span />
                  )}

                  <div className="flex items-center gap-1">
                    {confirmDeleteId === study.id ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            deleteStudy(study.id);
                            setConfirmDeleteId(null);
                          }}
                          className="min-h-[30px] cursor-pointer rounded-lg bg-danger px-2.5 text-[0.65rem] font-bold text-white"
                        >
                          Eliminar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[30px] cursor-pointer rounded-lg px-2 text-[0.65rem] font-bold text-muted hover:bg-surface-2"
                        >
                          No
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => openEdit(study)}
                          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-ink"
                          aria-label={`Editar ${study.title}`}
                        >
                          <Icon name="edit" size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(study.id)}
                          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-danger"
                          aria-label={`Eliminar ${study.title}`}
                        >
                          <Icon name="delete" size={14} />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
