'use client';

import { useEffect, useMemo, useState } from 'react';
import { useData, useUI } from '@/state/AppProvider';
import { CATEGORY_MAX_LENGTH, isBaseItemCategory } from '@/lib/config';
import { Icon } from './Icon';

const INPUT_CLASS =
  'w-full min-h-[42px] rounded-xl border border-line-strong bg-surface px-3 text-sm text-ink placeholder:text-muted transition-colors focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/20';

const LABEL_CLASS = 'text-[0.68rem] font-bold uppercase tracking-wider text-muted';

export function CategoryManager() {
  const { categories, items, addCategory, updateCategory, deleteCategory } = useData();
  const { isCategoryManagerOpen, setCategoryManagerOpen } = useUI();
  const [newName, setNewName] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [deleting, setDeleting] = useState<string | null>(null);
  const [reassignTo, setReassignTo] = useState('');
  const [error, setError] = useState('');

  const close = () => setCategoryManagerOpen(false);

  useEffect(() => {
    if (!isCategoryManagerOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setCategoryManagerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isCategoryManagerOpen, setCategoryManagerOpen]);

  const counts = useMemo(() => {
    const result: Record<string, number> = {};
    for (const item of items) {
      result[item.category] = (result[item.category] ?? 0) + 1;
    }
    return result;
  }, [items]);

  if (!isCategoryManagerOpen) return null;

  const handleAdd = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = addCategory(newName);
    if (!result.ok) {
      setError(result.error ?? 'No pudimos crear la categoría.');
      return;
    }
    setNewName('');
    setError('');
  };

  const startEdit = (category: string) => {
    setEditing(category);
    setEditValue(category);
    setDeleting(null);
    setError('');
  };

  const saveEdit = (category: string) => {
    const result = updateCategory(category, editValue);
    if (!result.ok) {
      setError(result.error ?? 'No pudimos actualizar la categoría.');
      return;
    }
    setEditing(null);
    setEditValue('');
    setError('');
  };

  const startDelete = (category: string) => {
    const options = categories.filter((entry) => entry !== category);
    if (category !== 'Otros' && !options.includes('Otros')) options.push('Otros');
    const fallback =
      (options.includes('Otros') ? 'Otros' : options[0]) ?? '';
    setDeleting(category);
    setReassignTo(fallback);
    setEditing(null);
    setError('');
  };

  const confirmDelete = (category: string) => {
    const count = counts[category] ?? 0;
    const result = deleteCategory(category, count > 0 ? reassignTo : undefined);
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
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm animate-in fade-in"
      onClick={close}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="category-manager-title"
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-2xl animate-in zoom-in-95"
      >
        <header className="flex items-start justify-between gap-3 border-b border-line p-5">
          <div>
            <h3 id="category-manager-title" className="text-base font-bold text-ink">
              Gestionar categorías
            </h3>
            <p className="mt-0.5 text-xs text-muted">
              Creá, renombrá o eliminá categorías para Mis Compras.
            </p>
          </div>
          <button
            type="button"
            onClick={close}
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
              <span className={LABEL_CLASS}>Nueva categoría</span>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newName}
                  onChange={(event) => {
                    setNewName(event.target.value);
                    setError('');
                  }}
                  maxLength={CATEGORY_MAX_LENGTH}
                  placeholder="Ej. Mudanza, Deudas..."
                  className={`${INPUT_CLASS} min-w-0 flex-1`}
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
              const isBase = isBaseItemCategory(category);
              const count = counts[category] ?? 0;
              const isEditing = editing === category;
              const isDeleting = deleting === category;

              return (
                <li
                  key={category}
                  className="rounded-2xl border border-line bg-surface p-3"
                >
                  <div className="flex items-center gap-2">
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
                          } else if (event.key === 'Escape') {
                            event.preventDefault();
                            event.stopPropagation();
                            setEditing(null);
                            setEditValue('');
                            setError('');
                          }
                        }}
                        maxLength={CATEGORY_MAX_LENGTH}
                        autoFocus
                        aria-label={`Nuevo nombre para la categoría ${category}`}
                        className="min-h-[36px] min-w-0 flex-1 rounded-xl border border-accent bg-surface px-3 text-xs text-ink focus:outline-none focus:ring-4 focus:ring-accent/20"
                      />
                    ) : (
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-sm font-semibold text-ink">
                            {category}
                          </span>
                          {isBase && (
                            <span className="rounded-full border border-line bg-surface-2 px-1.5 py-0.5 text-[0.58rem] font-bold uppercase tracking-wide text-muted">
                              Base
                            </span>
                          )}
                        </div>
                        <p className="text-[0.65rem] text-muted">
                          {count} {count === 1 ? 'artículo' : 'artículos'}
                        </p>
                      </div>
                    )}

                    {isEditing ? (
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => saveEdit(category)}
                          aria-label={`Guardar categoría ${category}`}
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
                        {!isBase && (
                          <>
                            <button
                              type="button"
                              onClick={() => startEdit(category)}
                              aria-label={`Editar categoría ${category}`}
                              title="Renombrar categoría"
                              className="grid h-8 w-8 cursor-pointer place-items-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-ink"
                            >
                              <Icon name="edit" size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => startDelete(category)}
                              aria-label={`Eliminar categoría ${category}`}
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
                              &ldquo;{category}&rdquo; está en uso por {count}{' '}
                              {count === 1 ? 'artículo' : 'artículos'}. Reasignalos a:
                            </span>
                            <select
                              value={reassignTo}
                              onChange={(event) => setReassignTo(event.target.value)}
                              aria-label={`Reasignar artículos de ${category}`}
                              className={`${INPUT_CLASS} mt-1.5 cursor-pointer`}
                            >
                              {categories
                                .filter((entry) => entry !== category)
                                .concat(
                                  category !== 'Otros' && !categories.includes('Otros')
                                    ? ['Otros']
                                    : [],
                                )
                                .map((entry) => (
                                  <option key={entry} value={entry}>
                                    {entry}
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
                            ¿Eliminar la categoría &ldquo;{category}&rdquo;?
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
          Las categorías base no se modifican. Al eliminar una categoría en uso, elegí a cuál
          reasignar sus artículos.
        </footer>
      </section>
    </div>
  );
}
