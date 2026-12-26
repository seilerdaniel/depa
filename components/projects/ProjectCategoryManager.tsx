'use client';

import { useEffect, useMemo, useState } from 'react';
import type { PersonalProject } from '@/lib/types';
import {
  getProjectCategoryLabel,
  isDefaultProjectCategory,
  PROJECT_CATEGORY_MAX_LENGTH,
  type ProjectCategoryMutationResult,
} from '@/lib/projectCategories';
import { Icon } from '../Icon';
import {
  getProjectCategoryStyle,
  PROJECT_INPUT_CLASS,
  PROJECT_LABEL_CLASS,
} from './projectUi';

interface ProjectCategoryManagerProps {
  categories: readonly string[];
  projects: readonly PersonalProject[];
  onAdd: (name: string) => ProjectCategoryMutationResult;
  onUpdate: (oldName: string, newName: string) => ProjectCategoryMutationResult;
  onDelete: (name: string, reassignTo?: string) => ProjectCategoryMutationResult;
  onClose: () => void;
}

export function ProjectCategoryManager({
  categories,
  projects,
  onAdd,
  onUpdate,
  onDelete,
  onClose,
}: ProjectCategoryManagerProps) {
  const [newName, setNewName] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [deleting, setDeleting] = useState<string | null>(null);
  const [reassignTo, setReassignTo] = useState('');
  const [error, setError] = useState('');

  const counts = useMemo(() => {
    const result: Record<string, number> = {};
    for (const project of projects) {
      result[project.category] = (result[project.category] ?? 0) + 1;
    }
    return result;
  }, [projects]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleAdd = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = onAdd(newName);
    if (!result.ok) {
      setError(result.error ?? 'No pudimos crear la categoría.');
      return;
    }
    setNewName('');
    setError('');
  };

  const startEdit = (category: string) => {
    setEditing(category);
    setEditValue(getProjectCategoryLabel(category));
    setDeleting(null);
    setError('');
  };

  const saveEdit = (category: string) => {
    const result = onUpdate(category, editValue);
    if (!result.ok) {
      setError(result.error ?? 'No pudimos actualizar la categoría.');
      return;
    }
    setEditing(null);
    setEditValue('');
    setError('');
  };

  const startDelete = (category: string) => {
    const fallback =
      categories.find((entry) => entry !== category && entry === 'otro') ??
      categories.find((entry) => entry !== category) ??
      '';
    setDeleting(category);
    setReassignTo(fallback);
    setEditing(null);
    setError('');
  };

  const confirmDelete = (category: string) => {
    const inUse = (counts[category] ?? 0) > 0;
    const result = onDelete(category, inUse ? reassignTo : undefined);
    if (!result.ok) {
      setError(result.error ?? 'No pudimos eliminar la categoría.');
      return;
    }
    setDeleting(null);
    setReassignTo('');
    setError('');
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="project-category-manager-title"
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-2xl"
      >
        <header className="flex items-start justify-between gap-3 border-b border-line p-5">
          <div>
            <h3
              id="project-category-manager-title"
              className="text-base font-bold text-ink"
            >
              Categorías de metas
            </h3>
            <p className="mt-0.5 text-xs text-muted">
              Creá, renombrá o eliminá categorías personalizadas para Mis Proyectos.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar gestión de categorías"
            className="grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-full border border-line bg-surface-2 text-muted transition-colors hover:text-ink"
          >
            <Icon name="cancel" size={15} />
          </button>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <form
            onSubmit={handleAdd}
            className="rounded-2xl border border-line bg-surface-2/50 p-3.5"
          >
            <label className="block">
              <span className={PROJECT_LABEL_CLASS}>Nueva categoría personalizada</span>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newName}
                  onChange={(event) => {
                    setNewName(event.target.value);
                    setError('');
                  }}
                  maxLength={PROJECT_CATEGORY_MAX_LENGTH}
                  placeholder="Ej: Viajes, Tesis, Mascotas..."
                  className={`${PROJECT_INPUT_CLASS} min-w-0 flex-1`}
                />
                <button
                  type="submit"
                  className="inline-flex min-h-[42px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-3.5 text-xs font-bold text-accent-on shadow-sm transition-all hover:brightness-110 active:scale-[0.99]"
                >
                  <Icon name="plus" size={13} />
                  Agregar
                </button>
              </div>
            </label>
          </form>

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-danger/30 bg-danger-soft px-3 py-2 text-xs font-semibold text-danger"
            >
              {error}
            </p>
          )}

          <ul className="space-y-2">
            {categories.map((category) => {
              const isDefault = isDefaultProjectCategory(category);
              const label = getProjectCategoryLabel(category);
              const count = counts[category] ?? 0;
              const isEditing = editing === category;
              const isDeleting = deleting === category;

              return (
                <li
                  key={category}
                  className="rounded-2xl border border-line bg-surface p-3"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full border ${getProjectCategoryStyle(
                        category,
                      )}`}
                      aria-hidden="true"
                    />
                    {isEditing ? (
                      <input
                        type="text"
                        value={editValue}
                        onChange={(event) => {
                          setEditValue(event.target.value);
                          setError('');
                        }}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') {
                            event.preventDefault();
                            saveEdit(category);
                          }
                        }}
                        maxLength={PROJECT_CATEGORY_MAX_LENGTH}
                        autoFocus
                        aria-label={`Nuevo nombre para la categoría ${label}`}
                        className="min-h-[36px] min-w-0 flex-1 rounded-xl border border-accent bg-surface px-3 text-xs text-ink focus:outline-none focus:ring-4 focus:ring-accent/20"
                      />
                    ) : (
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-sm font-semibold text-ink">
                            {label}
                          </span>
                          {isDefault && (
                            <span className="rounded-full border border-line bg-surface-2 px-1.5 py-0.5 text-[0.58rem] font-bold uppercase tracking-wide text-muted">
                              Base
                            </span>
                          )}
                        </div>
                        <p className="text-[0.65rem] text-muted">
                          {count} {count === 1 ? 'meta' : 'metas'}
                        </p>
                      </div>
                    )}

                    {isEditing ? (
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => saveEdit(category)}
                          aria-label={`Guardar categoría ${label}`}
                          title="Guardar"
                          className="grid h-8 w-8 cursor-pointer place-items-center rounded-lg border border-accent/40 bg-accent-soft text-accent-ink transition-colors hover:brightness-105"
                        >
                          <Icon name="check" size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditing(null);
                            setEditValue('');
                            setError('');
                          }}
                          aria-label="Cancelar edición de categoría"
                          title="Cancelar"
                          className="grid h-8 w-8 cursor-pointer place-items-center rounded-lg border border-line bg-surface text-muted transition-colors hover:text-ink"
                        >
                          <Icon name="cancel" size={14} />
                        </button>
                      </div>
                    ) : (
                      <div className="flex shrink-0 items-center gap-1">
                        {!isDefault && (
                          <>
                            <button
                              type="button"
                              onClick={() => startEdit(category)}
                              aria-label={`Editar categoría ${label}`}
                              title="Renombrar categoría"
                              className="grid h-8 w-8 cursor-pointer place-items-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-ink"
                            >
                              <Icon name="edit" size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => startDelete(category)}
                              aria-label={`Eliminar categoría ${label}`}
                              title="Eliminar categoría"
                              className="grid h-8 w-8 cursor-pointer place-items-center rounded-lg text-muted transition-colors hover:bg-danger-soft hover:text-danger"
                            >
                              <Icon name="delete" size={14} />
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  {isDeleting && (
                    <div className="mt-3 rounded-xl border border-line bg-surface-2/50 p-3">
                      {count > 0 ? (
                        <>
                          <label className="block">
                            <span className="block text-[0.7rem] font-semibold text-ink">
                              &ldquo;{label}&rdquo; está en uso por {count}{' '}
                              {count === 1 ? 'meta' : 'metas'}. Reasignalas a:
                            </span>
                            <select
                              value={reassignTo}
                              onChange={(event) => setReassignTo(event.target.value)}
                              aria-label={`Reasignar metas de ${label}`}
                              className={`${PROJECT_INPUT_CLASS} mt-1.5 cursor-pointer`}
                            >
                              {categories
                                .filter((entry) => entry !== category)
                                .map((entry) => (
                                  <option key={entry} value={entry}>
                                    {getProjectCategoryLabel(entry)}
                                  </option>
                                ))}
                            </select>
                          </label>
                          <div className="mt-2.5 flex flex-wrap justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setDeleting(null);
                                setError('');
                              }}
                              className="min-h-[34px] cursor-pointer rounded-lg px-3 text-[0.68rem] font-bold text-muted transition-colors hover:bg-surface hover:text-ink"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              onClick={() => confirmDelete(category)}
                              className="min-h-[34px] cursor-pointer rounded-lg bg-danger px-3 text-[0.68rem] font-bold text-white transition-all hover:brightness-110"
                            >
                              Eliminar y reasignar
                            </button>
                          </div>
                        </>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-[0.7rem] font-semibold text-ink">
                            ¿Eliminar la categoría &ldquo;{label}&rdquo;?
                          </p>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setDeleting(null);
                                setError('');
                              }}
                              className="min-h-[34px] cursor-pointer rounded-lg px-3 text-[0.68rem] font-bold text-muted transition-colors hover:bg-surface hover:text-ink"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              onClick={() => confirmDelete(category)}
                              className="min-h-[34px] cursor-pointer rounded-lg bg-danger px-3 text-[0.68rem] font-bold text-white transition-all hover:brightness-110"
                            >
                              Eliminar
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>

        <footer className="border-t border-line bg-surface-2/30 px-5 py-3 text-[0.68rem] text-muted">
          Las categorías base no se modifican. Las categorías personalizadas se guardan
          en el respaldo JSON junto con tus metas.
        </footer>
      </section>
    </div>
  );
}
