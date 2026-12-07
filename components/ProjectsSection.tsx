'use client';

import { useMemo, useState } from 'react';
import {
  PROJECT_PRIORITIES,
  PROJECT_PRIORITY_LABELS,
  PROJECT_STATUSES,
  PROJECT_STATUS_LABELS,
} from '@/lib/config';
import type {
  PersonalProject,
  ProjectChecklistItem,
  ProjectPriority,
  ProjectStatus,
} from '@/lib/types';
import { useProjects, useToast } from '@/state/AppProvider';
import { Icon } from './Icon';

type StatusFilter = 'todos' | ProjectStatus;

interface ProjectFormState {
  name: string;
  description: string;
  stack: string;
  status: ProjectStatus;
  priority: ProjectPriority;
  localPath: string;
  repoUrl: string;
  liveUrl: string;
  nextAction: string;
  notes: string;
  checklist: ProjectChecklistItem[];
}

const STATUS_STYLES: Record<ProjectStatus, string> = {
  activo: 'border-accent/30 bg-accent/10 text-accent-ink',
  pausado: 'border-medium/30 bg-medium/10 text-medium',
  idea: 'border-line bg-surface-2 text-muted',
  mantenimiento: 'border-high/30 bg-high/10 text-high',
  completado: 'border-low/30 bg-low/10 text-low',
};

const PRIORITY_DOT: Record<ProjectPriority, string> = {
  alta: 'bg-danger',
  media: 'bg-medium',
  baja: 'bg-low',
};

const INPUT_CLASS =
  'w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/20';
const LABEL_CLASS =
  'mb-1 block text-[0.68rem] font-bold uppercase tracking-wider text-muted';

function localId(): string {
  return `check-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function emptyForm(): ProjectFormState {
  return {
    name: '',
    description: '',
    stack: '',
    status: 'activo',
    priority: 'media',
    localPath: '',
    repoUrl: '',
    liveUrl: '',
    nextAction: '',
    notes: '',
    checklist: [],
  };
}

function toForm(project: PersonalProject): ProjectFormState {
  return {
    name: project.name,
    description: project.description,
    stack: project.stack.join(', '),
    status: project.status,
    priority: project.priority,
    localPath: project.localPath,
    repoUrl: project.repoUrl,
    liveUrl: project.liveUrl,
    nextAction: project.nextAction,
    notes: project.notes,
    checklist: project.checklist,
  };
}

function splitStack(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(',')
        .map((entry) => entry.trim())
        .filter(Boolean),
    ),
  ).slice(0, 20);
}

function searchBlob(project: PersonalProject): string {
  return [
    project.name,
    project.description,
    project.stack.join(' '),
    project.nextAction,
    project.notes,
  ]
    .join(' ')
    .toLocaleLowerCase('es');
}

function progressOf(project: PersonalProject): { done: number; total: number; ratio: number } {
  const total = project.checklist.length;
  const done = project.checklist.filter((item) => item.done).length;
  return { done, total, ratio: total > 0 ? done / total : 0 };
}

function ProjectCard({
  project,
  onEdit,
  onDelete,
}: {
  project: PersonalProject;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { updateProject, toggleProjectChecklistItem, addProjectChecklistItem, deleteProjectChecklistItem } =
    useProjects();
  const { showToast } = useToast();
  const [newItem, setNewItem] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const progress = progressOf(project);

  const copyPath = async () => {
    if (!project.localPath) return;
    try {
      await navigator.clipboard.writeText(project.localPath);
      showToast('Ruta copiada al portapapeles');
    } catch {
      showToast('No se pudo copiar la ruta');
    }
  };

  const addItem = () => {
    const clean = newItem.trim();
    if (!clean) return;
    addProjectChecklistItem(project.id, clean);
    setNewItem('');
  };

  return (
    <article className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 shadow-soft">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <span
            aria-hidden="true"
            title={`Prioridad ${PROJECT_PRIORITY_LABELS[project.priority].toLowerCase()}`}
            className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${PRIORITY_DOT[project.priority]}`}
          />
          <div className="min-w-0">
            <h3 className="truncate text-sm font-bold text-ink">{project.name}</h3>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <span
                className={`rounded-full border px-2 py-0.5 text-[0.62rem] font-bold ${STATUS_STYLES[project.status]}`}
              >
                {PROJECT_STATUS_LABELS[project.status]}
              </span>
              <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[0.62rem] font-semibold text-muted">
                Prioridad {PROJECT_PRIORITY_LABELS[project.priority]}
              </span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {confirmDelete ? (
            <>
              <button
                type="button"
                onClick={onDelete}
                className="min-h-[30px] cursor-pointer rounded-lg bg-danger px-2.5 text-[0.65rem] font-bold text-white"
              >
                Eliminar
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="min-h-[30px] cursor-pointer rounded-lg px-2 text-[0.65rem] font-bold text-muted hover:bg-surface-2"
              >
                No
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onEdit}
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-ink"
                aria-label={`Editar ${project.name}`}
              >
                <Icon name="edit" size={14} />
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-danger"
                aria-label={`Eliminar ${project.name}`}
              >
                <Icon name="delete" size={14} />
              </button>
            </>
          )}
        </div>
      </div>

      {project.description && (
        <p className="line-clamp-2 text-xs text-muted">{project.description}</p>
      )}

      {project.stack.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {project.stack.map((tech) => (
            <span
              key={tech}
              className="rounded-full bg-surface-2 px-2 py-0.5 text-[0.6rem] font-semibold text-muted"
            >
              {tech}
            </span>
          ))}
        </div>
      )}

      <label className="block">
        <span className="mb-1 block text-[0.62rem] font-bold uppercase tracking-wider text-muted">
          Próxima acción
        </span>
        <input
          defaultValue={project.nextAction}
          placeholder="¿Qué sigue ahora?"
          maxLength={300}
          onBlur={(event) => {
            const value = event.target.value.trim();
            if (value !== project.nextAction) updateProject(project.id, { nextAction: value });
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur();
          }}
          className="w-full rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-xs text-ink placeholder:text-muted focus:border-accent focus:outline-none"
        />
      </label>

      <div>
        <div className="flex items-center justify-between text-[0.65rem] font-bold text-muted">
          <span>Checklist</span>
          <span className="tabular-nums">
            {progress.done}/{progress.total}
          </span>
        </div>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-3">
          <div
            className="h-full rounded-full bg-accent transition-all"
            style={{ width: `${Math.round(progress.ratio * 100)}%` }}
          />
        </div>

        {project.checklist.length > 0 && (
          <ul className="mt-2 space-y-1">
            {project.checklist.map((item) => (
              <li key={item.id} className="group flex items-center gap-2">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={item.done}
                  onClick={() => toggleProjectChecklistItem(project.id, item.id)}
                  className={`grid h-4 w-4 shrink-0 cursor-pointer place-items-center rounded border transition-colors ${item.done
                      ? 'border-accent bg-accent text-accent-on'
                      : 'border-line-strong bg-surface hover:border-accent'
                    }`}
                >
                  {item.done && <Icon name="check" size={10} />}
                </button>
                <span
                  className={`min-w-0 flex-1 truncate text-xs ${item.done ? 'text-muted line-through' : 'text-ink'}`}
                  title={item.title}
                >
                  {item.title}
                </span>
                <button
                  type="button"
                  onClick={() => deleteProjectChecklistItem(project.id, item.id)}
                  className="cursor-pointer rounded p-0.5 text-muted opacity-0 transition-opacity hover:text-danger group-hover:opacity-100"
                  aria-label={`Quitar ${item.title} del checklist`}
                >
                  <Icon name="cancel" size={11} />
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-2 flex items-center gap-1.5">
          <input
            value={newItem}
            onChange={(event) => setNewItem(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                addItem();
              }
            }}
            placeholder="Agregar subtarea..."
            maxLength={200}
            className="h-7 min-w-0 flex-1 rounded-lg border border-line bg-surface-2 px-2 text-[0.7rem] text-ink placeholder:text-muted focus:border-accent focus:outline-none"
          />
          <button
            type="button"
            onClick={addItem}
            className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-surface-2 text-muted transition-colors hover:text-ink"
            aria-label="Agregar subtarea"
          >
            <Icon name="plus" size={12} />
          </button>
        </div>
      </div>

      <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-line/70 pt-3">
        {project.localPath && (
          <button
            type="button"
            onClick={() => void copyPath()}
            className="inline-flex max-w-full cursor-pointer items-center gap-1 truncate rounded-lg bg-surface-2 px-2 py-1 text-[0.65rem] font-semibold text-muted transition-colors hover:text-ink"
            title={project.localPath}
          >
            <Icon name="local" size={11} />
            <span className="truncate">{project.localPath}</span>
          </button>
        )}
        {project.repoUrl && (
          <a
            href={project.repoUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-[0.65rem] font-bold text-accent-ink hover:underline"
          >
            <Icon name="globe" size={11} /> Repo
          </a>
        )}
        {project.liveUrl && (
          <a
            href={project.liveUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-[0.65rem] font-bold text-accent-ink hover:underline"
          >
            <Icon name="globe" size={11} /> Demo
          </a>
        )}
      </div>
    </article>
  );
}

export function ProjectsSection() {
  const { projects, isLoading, addProject, updateProject, deleteProject } = useProjects();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('todos');
  const [query, setQuery] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ProjectFormState>(() => emptyForm());
  const [formChecklistItem, setFormChecklistItem] = useState('');
  const [error, setError] = useState('');

  const counts = useMemo(() => {
    const result = { todos: projects.length } as Record<StatusFilter, number>;
    for (const status of PROJECT_STATUSES) result[status] = 0;
    for (const project of projects) result[project.status] += 1;
    return result;
  }, [projects]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase('es');
    return projects
      .filter((project) => statusFilter === 'todos' || project.status === statusFilter)
      .filter((project) => !needle || searchBlob(project).includes(needle))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [projects, statusFilter, query]);

  const closeForm = () => {
    setFormOpen(false);
    setEditingId(null);
    setError('');
    setFormChecklistItem('');
    setForm(emptyForm());
  };

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm());
    setFormChecklistItem('');
    setError('');
    setFormOpen(true);
  };

  const openEdit = (project: PersonalProject) => {
    setEditingId(project.id);
    setForm(toForm(project));
    setFormChecklistItem('');
    setError('');
    setFormOpen(true);
  };

  const patchForm = <K extends keyof ProjectFormState>(key: K, value: ProjectFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const addFormChecklistItem = () => {
    const clean = formChecklistItem.trim();
    if (!clean) return;
    patchForm('checklist', [
      ...form.checklist,
      { id: localId(), title: clean.slice(0, 200), done: false },
    ]);
    setFormChecklistItem('');
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const name = form.name.trim();
    if (!name) {
      setError('Escribí un nombre para guardar el proyecto.');
      return;
    }

    const payload = {
      name,
      description: form.description,
      stack: splitStack(form.stack),
      status: form.status,
      priority: form.priority,
      localPath: form.localPath,
      repoUrl: form.repoUrl,
      liveUrl: form.liveUrl,
      nextAction: form.nextAction,
      notes: form.notes,
      checklist: form.checklist,
    };

    if (editingId) updateProject(editingId, payload);
    else addProject(payload);

    closeForm();
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-3 shadow-soft sm:flex-row sm:items-center sm:justify-between">
        <div role="tablist" aria-label="Filtrar proyectos por estado" className="flex flex-wrap gap-1.5">
          {(['todos', ...PROJECT_STATUSES] as const).map((status) => {
            const active = statusFilter === status;
            return (
              <button
                key={status}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(status)}
                className={`inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-xl px-3.5 text-xs font-bold transition-colors ${active
                    ? 'bg-accent text-accent-on shadow-sm'
                    : 'bg-surface-2 text-muted hover:text-ink'
                  }`}
              >
                {status === 'todos' ? 'Todos' : PROJECT_STATUS_LABELS[status]}
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[0.62rem] tabular-nums ${active ? 'bg-accent-on/20' : 'bg-surface-3 text-muted'
                    }`}
                >
                  {counts[status]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <label className="relative flex-1 sm:w-56">
            <span className="sr-only">Buscar proyectos por nombre o stack</span>
            <Icon
              name="search"
              size={14}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar nombre o stack..."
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
              {editingId ? 'Editar proyecto' : 'Nuevo proyecto'}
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
              <span className={LABEL_CLASS}>Nombre</span>
              <input
                value={form.name}
                onChange={(event) => patchForm('name', event.target.value)}
                maxLength={160}
                placeholder="Ej: Portfolio personal"
                className={INPUT_CLASS}
              />
            </label>

            <label>
              <span className={LABEL_CLASS}>Estado</span>
              <select
                value={form.status}
                onChange={(event) => patchForm('status', event.target.value as ProjectStatus)}
                className={INPUT_CLASS}
              >
                {PROJECT_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {PROJECT_STATUS_LABELS[status]}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span className={LABEL_CLASS}>Prioridad</span>
              <select
                value={form.priority}
                onChange={(event) => patchForm('priority', event.target.value as ProjectPriority)}
                className={INPUT_CLASS}
              >
                {PROJECT_PRIORITIES.map((priority) => (
                  <option key={priority} value={priority}>
                    {PROJECT_PRIORITY_LABELS[priority]}
                  </option>
                ))}
              </select>
            </label>

            <label className="sm:col-span-2">
              <span className={LABEL_CLASS}>Stack</span>
              <input
                value={form.stack}
                onChange={(event) => patchForm('stack', event.target.value)}
                placeholder="Separado por coma: React, TypeScript, Tailwind"
                className={INPUT_CLASS}
              />
            </label>

            <label>
              <span className={LABEL_CLASS}>Ruta local</span>
              <input
                value={form.localPath}
                onChange={(event) => patchForm('localPath', event.target.value)}
                maxLength={1024}
                placeholder="D:\\Proyectos\\mi-app"
                className={INPUT_CLASS}
              />
            </label>

            <label>
              <span className={LABEL_CLASS}>Repositorio</span>
              <input
                value={form.repoUrl}
                onChange={(event) => patchForm('repoUrl', event.target.value)}
                maxLength={2048}
                placeholder="https://github.com/..."
                className={INPUT_CLASS}
              />
            </label>

            <label>
              <span className={LABEL_CLASS}>Demo en vivo</span>
              <input
                value={form.liveUrl}
                onChange={(event) => patchForm('liveUrl', event.target.value)}
                maxLength={2048}
                placeholder="https://..."
                className={INPUT_CLASS}
              />
            </label>

            <label>
              <span className={LABEL_CLASS}>Próxima acción</span>
              <input
                value={form.nextAction}
                onChange={(event) => patchForm('nextAction', event.target.value)}
                maxLength={300}
                placeholder="Ej: maquetar la landing"
                className={INPUT_CLASS}
              />
            </label>

            <label className="sm:col-span-2">
              <span className={LABEL_CLASS}>Descripción</span>
              <textarea
                value={form.description}
                onChange={(event) => patchForm('description', event.target.value)}
                rows={2}
                maxLength={2000}
                placeholder="Objetivo del proyecto, alcance o ideas..."
                className={`${INPUT_CLASS} resize-y`}
              />
            </label>

            <div className="sm:col-span-2">
              <span className={LABEL_CLASS}>Checklist</span>
              {form.checklist.length > 0 && (
                <ul className="mb-2 space-y-1">
                  {form.checklist.map((item) => (
                    <li key={item.id} className="flex items-center gap-2">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={item.done}
                        onClick={() =>
                          patchForm(
                            'checklist',
                            form.checklist.map((entry) =>
                              entry.id === item.id ? { ...entry, done: !entry.done } : entry,
                            ),
                          )
                        }
                        className={`grid h-4 w-4 shrink-0 cursor-pointer place-items-center rounded border transition-colors ${item.done
                            ? 'border-accent bg-accent text-accent-on'
                            : 'border-line-strong bg-surface hover:border-accent'
                          }`}
                      >
                        {item.done && <Icon name="check" size={10} />}
                      </button>
                      <span
                        className={`min-w-0 flex-1 truncate text-xs ${item.done ? 'text-muted line-through' : 'text-ink'}`}
                      >
                        {item.title}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          patchForm(
                            'checklist',
                            form.checklist.filter((entry) => entry.id !== item.id),
                          )
                        }
                        className="cursor-pointer rounded p-0.5 text-muted hover:text-danger"
                        aria-label={`Quitar ${item.title}`}
                      >
                        <Icon name="cancel" size={12} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex items-center gap-2">
                <input
                  value={formChecklistItem}
                  onChange={(event) => setFormChecklistItem(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      addFormChecklistItem();
                    }
                  }}
                  maxLength={200}
                  placeholder="Nueva subtarea..."
                  className="h-9 min-w-0 flex-1 rounded-xl border border-line bg-surface-2 px-3 text-xs text-ink placeholder:text-muted focus:border-accent focus:outline-none"
                />
                <button
                  type="button"
                  onClick={addFormChecklistItem}
                  className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-xl border border-line bg-surface px-3 text-xs font-bold text-muted transition-colors hover:text-ink"
                >
                  <Icon name="plus" size={12} /> Agregar
                </button>
              </div>
            </div>

            <label className="sm:col-span-2">
              <span className={LABEL_CLASS}>Notas</span>
              <textarea
                value={form.notes}
                onChange={(event) => patchForm('notes', event.target.value)}
                rows={3}
                maxLength={20000}
                placeholder="Decisiones, bloqueos o ideas sueltas..."
                className={`${INPUT_CLASS} resize-y`}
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
          Cargando proyectos...
        </p>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-surface-2/30 p-10 text-center">
          <p className="text-sm font-bold text-ink">
            {query.trim() ? 'No encontramos resultados' : 'Todavía no hay proyectos'}
          </p>
          <p className="mt-1 text-xs text-muted">
            {query.trim()
              ? 'Probá con otra búsqueda.'
              : 'Agregá el primero con el botón “Nuevo”.'}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {filtered.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              onEdit={() => openEdit(project)}
              onDelete={() => deleteProject(project.id)}
            />
          ))}
        </div>
      )}
    </section>
  );
}
