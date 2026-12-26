'use client';

import { useEffect, useState, type FormEvent } from 'react';
import {
  PROJECT_PROGRESS_MODES,
  PROJECT_PROGRESS_MODE_LABELS,
  PROJECT_STATUSES,
  PROJECT_STATUS_LABELS,
} from '@/lib/config';
import { getProjectCategoryLabel } from '@/lib/projectCategories';
import { parsePrice } from '@/lib/utils';
import type {
  PersonalProject,
  ProjectCategory,
  ProjectMilestone,
  ProjectProgressMode,
  ProjectStatus,
  SavingsGoal,
} from '@/lib/types';
import { Icon } from '../Icon';
import {
  PROJECT_INPUT_CLASS,
  PROJECT_LABEL_CLASS,
  type ProjectFormPayload,
} from './projectUi';

interface ProjectFormState {
  title: string;
  description: string;
  category: ProjectCategory;
  status: ProjectStatus;
  targetDate: string;
  progressMode: ProjectProgressMode;
  progressPct: string;
  currentValue: string;
  targetValue: string;
  unit: string;
  linkedSavingsGoalId: string;
  milestones: ProjectMilestone[];
  notes: string;
}

function localId(): string {
  return `ms-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function emptyForm(): ProjectFormState {
  return {
    title: '',
    description: '',
    category: 'otro',
    status: 'activa',
    targetDate: '2027-12',
    progressMode: 'manual',
    progressPct: '0',
    currentValue: '',
    targetValue: '',
    unit: '',
    linkedSavingsGoalId: '',
    milestones: [],
    notes: '',
  };
}

function toForm(project: PersonalProject): ProjectFormState {
  return {
    title: project.title,
    description: project.description,
    category: project.category,
    status: project.status,
    targetDate: project.targetDate ?? '',
    progressMode: project.progressMode,
    progressPct: String(project.progressPct ?? 0),
    currentValue:
      project.currentValue !== undefined ? String(project.currentValue) : '',
    targetValue: project.targetValue !== undefined ? String(project.targetValue) : '',
    unit: project.unit ?? '',
    linkedSavingsGoalId: project.linkedSavingsGoalId ?? '',
    milestones: project.milestones.map((milestone) => ({ ...milestone })),
    notes: project.notes,
  };
}

export function ProjectFormModal({
  project,
  categories,
  savingsGoals,
  onClose,
  onSave,
}: {
  project: PersonalProject | null;
  categories: readonly ProjectCategory[];
  savingsGoals: SavingsGoal[];
  onClose: () => void;
  onSave: (payload: ProjectFormPayload) => void;
}) {
  const isEditing = project !== null;
  const [form, setForm] = useState<ProjectFormState>(() =>
    project ? toForm(project) : emptyForm(),
  );
  const [milestoneTitle, setMilestoneTitle] = useState('');
  const [milestoneDueDate, setMilestoneDueDate] = useState('');
  const [error, setError] = useState('');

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

  const patch = <K extends keyof ProjectFormState>(
    key: K,
    value: ProjectFormState[K],
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setError('');
  };

  const addMilestone = () => {
    const clean = milestoneTitle.trim();
    if (!clean) return;
    patch('milestones', [
      ...form.milestones,
      {
        id: localId(),
        title: clean.slice(0, 200),
        done: false,
        ...(milestoneDueDate ? { dueDate: milestoneDueDate } : {}),
      },
    ]);
    setMilestoneTitle('');
    setMilestoneDueDate('');
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');

    const title = form.title.trim();
    if (!title) {
      setError('Escribí un título para la meta personal.');
      return;
    }

    const targetDate = form.targetDate.trim();
    if (targetDate && !/^\d{4}-(0[1-9]|1[0-2])$/.test(targetDate)) {
      setError('La fecha objetivo tiene que tener formato AAAA-MM (ej. 2027-12).');
      return;
    }

    const base: ProjectFormPayload = {
      title,
      description: form.description.trim(),
      category: form.category,
      status: form.status,
      ...(targetDate ? { targetDate } : { targetDate: undefined }),
      progressMode: form.progressMode,
      milestones: form.milestones.map((milestone) => ({
        ...milestone,
        title: milestone.title.trim(),
        ...(milestone.dueDate ? { dueDate: milestone.dueDate } : { dueDate: undefined }),
      })),
      notes: form.notes.trim(),
    };

    if (form.progressMode === 'linked_savings') {
      if (!form.linkedSavingsGoalId) {
        setError(
          savingsGoals.length === 0
            ? 'Primero creá una meta de ahorro en Mis Finanzas para vincularla.'
            : 'Elegí una meta de ahorro para vincular.',
        );
        return;
      }
      onSave({
        ...base,
        linkedSavingsGoalId: form.linkedSavingsGoalId,
        progressPct: undefined,
        currentValue: undefined,
        targetValue: undefined,
        unit: undefined,
      });
      return;
    }

    if (form.progressMode === 'manual') {
      const rawPct = form.progressPct.trim();
      const parsedPct = rawPct ? parsePrice(rawPct) : 0;
      if (!Number.isFinite(parsedPct) || parsedPct < 0 || parsedPct > 100) {
        setError('El progreso manual tiene que estar entre 0 y 100.');
        return;
      }

      const rawCurrent = form.currentValue.trim();
      const rawTarget = form.targetValue.trim();
      const parsedCurrent = rawCurrent ? parsePrice(rawCurrent) : undefined;
      const parsedTarget = rawTarget ? parsePrice(rawTarget) : undefined;

      if (rawCurrent && (!Number.isFinite(parsedCurrent) || (parsedCurrent ?? 0) < 0)) {
        setError('El valor actual tiene que ser un número mayor o igual a 0.');
        return;
      }
      if (rawTarget && (!Number.isFinite(parsedTarget) || (parsedTarget ?? 0) <= 0)) {
        setError('El valor objetivo tiene que ser un número mayor a 0.');
        return;
      }
      if (rawCurrent && !rawTarget) {
        setError('Completá el valor objetivo para calcular el avance por valor.');
        return;
      }

      const currentValue =
        parsedCurrent !== undefined && Number.isFinite(parsedCurrent)
          ? parsedCurrent
          : parsedTarget !== undefined && Number.isFinite(parsedTarget)
            ? 0
            : undefined;
      const targetValue =
        parsedTarget !== undefined && Number.isFinite(parsedTarget) && parsedTarget > 0
          ? parsedTarget
          : undefined;
      const computedPct =
        targetValue && currentValue !== undefined
          ? Math.min(100, Math.max(0, Math.round((currentValue / targetValue) * 100)))
          : Math.min(100, Math.max(0, Math.round(parsedPct)));

      onSave({
        ...base,
        progressPct: computedPct,
        currentValue,
        targetValue,
        unit: form.unit.trim() || undefined,
        linkedSavingsGoalId: undefined,
      });
      return;
    }

    onSave({
      ...base,
      linkedSavingsGoalId: undefined,
      progressPct: undefined,
      currentValue: undefined,
      targetValue: undefined,
      unit: undefined,
    });
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={isEditing ? 'Editar meta personal' : 'Nueva meta personal'}
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-line bg-surface p-5 shadow-2xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-ink">
              {isEditing ? 'Editar meta personal' : 'Nueva meta personal'}
            </h3>
            <p className="mt-0.5 text-xs text-muted">
              Definí categoría, plazo, forma de medir el progreso e hitos.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar formulario de meta personal"
            className="grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-full border border-line bg-surface-2 text-muted transition-colors hover:text-ink"
          >
            <Icon name="cancel" size={15} />
          </button>
        </div>

        <div className="mt-4 grid gap-3.5 sm:grid-cols-2">
          <label className="sm:col-span-2">
            <span className={PROJECT_LABEL_CLASS}>Título</span>
            <input
              type="text"
              value={form.title}
              onChange={(event) => patch('title', event.target.value)}
              maxLength={160}
              autoFocus
              placeholder="Ej: Leer 20 libros"
              className={PROJECT_INPUT_CLASS}
            />
          </label>

          <label>
            <span className={PROJECT_LABEL_CLASS}>Categoría</span>
            <select
              value={form.category}
              onChange={(event) => patch('category', event.target.value as ProjectCategory)}
              className={`${PROJECT_INPUT_CLASS} cursor-pointer`}
            >
              {categories.map((category) => (
                <option key={category} value={category}>
                  {getProjectCategoryLabel(category)}
                </option>
              ))}
            </select>
          </label>

          <label>
            <span className={PROJECT_LABEL_CLASS}>Estado</span>
            <select
              value={form.status}
              onChange={(event) => patch('status', event.target.value as ProjectStatus)}
              className={`${PROJECT_INPUT_CLASS} cursor-pointer`}
            >
              {PROJECT_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {PROJECT_STATUS_LABELS[status]}
                </option>
              ))}
            </select>
          </label>

          <label>
            <span className={PROJECT_LABEL_CLASS}>Fecha objetivo (opcional)</span>
            <input
              type="month"
              value={form.targetDate}
              onChange={(event) => patch('targetDate', event.target.value)}
              className={PROJECT_INPUT_CLASS}
            />
            <span className="mt-1 block text-[0.68rem] text-muted">
              Formato AAAA-MM, por ejemplo 2027-12.
            </span>
          </label>

          <label>
            <span className={PROJECT_LABEL_CLASS}>Medición del progreso</span>
            <select
              value={form.progressMode}
              onChange={(event) =>
                patch('progressMode', event.target.value as ProjectProgressMode)
              }
              className={`${PROJECT_INPUT_CLASS} cursor-pointer`}
            >
              {PROJECT_PROGRESS_MODES.map((mode) => (
                <option key={mode} value={mode}>
                  {PROJECT_PROGRESS_MODE_LABELS[mode]}
                </option>
              ))}
            </select>
          </label>

          {form.progressMode === 'linked_savings' && (
            <div className="rounded-2xl border border-line bg-surface-2/50 p-3.5 sm:col-span-2">
              <label>
                <span className={PROJECT_LABEL_CLASS}>Meta de ahorro vinculada</span>
                <select
                  value={form.linkedSavingsGoalId}
                  onChange={(event) =>
                    patch('linkedSavingsGoalId', event.target.value)
                  }
                  className={`${PROJECT_INPUT_CLASS} cursor-pointer`}
                >
                  <option value="">Seleccionar meta de ahorro...</option>
                  {savingsGoals.map((goal) => (
                    <option key={goal.id} value={goal.id}>
                      {goal.name} ({goal.currency})
                    </option>
                  ))}
                </select>
              </label>
              <p className="mt-2 text-[0.7rem] text-muted">
                El avance se toma directamente de la meta de ahorro real. No se duplica
                el saldo ahorrado en Inicio ni en el resumen financiero.
              </p>
              {savingsGoals.length === 0 && (
                <p className="mt-1.5 text-[0.7rem] font-semibold text-medium">
                  Todavía no tenés metas de ahorro. Creá una en Mis Finanzas para
                  vincularla.
                </p>
              )}
            </div>
          )}

          {form.progressMode === 'manual' && (
            <div className="grid gap-3 rounded-2xl border border-line bg-surface-2/50 p-3.5 sm:col-span-2 sm:grid-cols-2">
              <label>
                <span className={PROJECT_LABEL_CLASS}>Progreso (%)</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={1}
                  value={form.progressPct}
                  onChange={(event) => patch('progressPct', event.target.value)}
                  className={PROJECT_INPUT_CLASS}
                />
              </label>

              <label>
                <span className={PROJECT_LABEL_CLASS}>Unidad</span>
                <input
                  type="text"
                  value={form.unit}
                  onChange={(event) => patch('unit', event.target.value)}
                  maxLength={24}
                  placeholder="kg, libros, USD..."
                  className={PROJECT_INPUT_CLASS}
                />
              </label>

              <label>
                <span className={PROJECT_LABEL_CLASS}>Valor actual (opcional)</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={form.currentValue}
                  onChange={(event) => patch('currentValue', event.target.value)}
                  placeholder="Ej: 61"
                  className={PROJECT_INPUT_CLASS}
                />
              </label>

              <label>
                <span className={PROJECT_LABEL_CLASS}>Valor objetivo (opcional)</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={form.targetValue}
                  onChange={(event) => patch('targetValue', event.target.value)}
                  placeholder="Ej: 71"
                  className={PROJECT_INPUT_CLASS}
                />
              </label>

              <p className="text-[0.7rem] text-muted sm:col-span-2">
                Si cargás valor actual y objetivo, el porcentaje se calcula
                automáticamente. Si no, se usa el progreso manual.
              </p>
            </div>
          )}

          {form.progressMode === 'milestones' && (
            <p className="rounded-2xl border border-line bg-surface-2/50 p-3.5 text-[0.7rem] text-muted sm:col-span-2">
              El progreso se calcula automáticamente según los hitos completados.
            </p>
          )}

          <label className="sm:col-span-2">
            <span className={PROJECT_LABEL_CLASS}>Descripción</span>
            <textarea
              value={form.description}
              onChange={(event) => patch('description', event.target.value)}
              rows={2}
              maxLength={2000}
              placeholder="Objetivo, motivación o alcance..."
              className={`${PROJECT_INPUT_CLASS} resize-y`}
            />
          </label>

          <div className="sm:col-span-2">
            <span className={PROJECT_LABEL_CLASS}>Hitos</span>
            {form.milestones.length > 0 && (
              <ul className="mb-2 space-y-1.5">
                {form.milestones.map((milestone) => (
                  <li
                    key={milestone.id}
                    className="flex items-center gap-2 rounded-xl border border-line bg-surface-2/40 px-2.5 py-1.5"
                  >
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={milestone.done}
                      onClick={() =>
                        patch(
                          'milestones',
                          form.milestones.map((entry) =>
                            entry.id === milestone.id
                              ? { ...entry, done: !entry.done }
                              : entry,
                          ),
                        )
                      }
                      className={`grid h-4 w-4 shrink-0 cursor-pointer place-items-center rounded border transition-colors ${
                        milestone.done
                          ? 'border-accent bg-accent text-accent-on'
                          : 'border-line-strong bg-surface hover:border-accent'
                      }`}
                    >
                      {milestone.done && <Icon name="check" size={10} />}
                    </button>
                    <span
                      className={`min-w-0 flex-1 truncate text-xs ${
                        milestone.done ? 'text-muted line-through' : 'text-ink'
                      }`}
                      title={milestone.title}
                    >
                      {milestone.title}
                    </span>
                    <input
                      type="month"
                      value={milestone.dueDate ?? ''}
                      onChange={(event) =>
                        patch(
                          'milestones',
                          form.milestones.map((entry) =>
                            entry.id === milestone.id
                              ? {
                                  ...entry,
                                  ...(event.target.value
                                    ? { dueDate: event.target.value }
                                    : { dueDate: undefined }),
                                }
                              : entry,
                          ),
                        )
                      }
                      aria-label={`Fecha objetivo de ${milestone.title}`}
                      className="h-7 w-[118px] shrink-0 rounded-lg border border-line bg-surface px-1.5 text-[0.65rem] text-muted focus:border-accent focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        patch(
                          'milestones',
                          form.milestones.filter((entry) => entry.id !== milestone.id),
                        )
                      }
                      className="cursor-pointer rounded p-0.5 text-muted transition-colors hover:text-danger"
                      aria-label={`Quitar hito ${milestone.title}`}
                    >
                      <Icon name="cancel" size={12} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <input
                value={milestoneTitle}
                onChange={(event) => setMilestoneTitle(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    addMilestone();
                  }
                }}
                maxLength={200}
                placeholder="Nuevo hito..."
                className="min-h-[38px] min-w-0 flex-1 rounded-xl border border-line bg-surface-2 px-3 text-xs text-ink placeholder:text-muted focus:border-accent focus:outline-none"
              />
              <input
                type="month"
                value={milestoneDueDate}
                onChange={(event) => setMilestoneDueDate(event.target.value)}
                aria-label="Fecha objetivo del nuevo hito"
                className="min-h-[38px] rounded-xl border border-line bg-surface-2 px-2.5 text-xs text-muted focus:border-accent focus:outline-none"
              />
              <button
                type="button"
                onClick={addMilestone}
                className="inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1 rounded-xl border border-line bg-surface px-3 text-xs font-bold text-muted transition-colors hover:text-ink"
              >
                <Icon name="plus" size={12} /> Agregar
              </button>
            </div>
          </div>

          <label className="sm:col-span-2">
            <span className={PROJECT_LABEL_CLASS}>Notas</span>
            <textarea
              value={form.notes}
              onChange={(event) => patch('notes', event.target.value)}
              rows={3}
              maxLength={20000}
              placeholder="Decisiones, recursos, recordatorios..."
              className={`${PROJECT_INPUT_CLASS} resize-y`}
            />
          </label>
        </div>

        {error && (
          <p role="alert" className="mt-3 text-xs font-semibold text-danger">
            {error}
          </p>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] cursor-pointer rounded-xl px-4 text-xs font-bold text-muted transition-colors hover:bg-surface-2 hover:text-ink"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="min-h-[40px] cursor-pointer rounded-xl bg-accent px-5 text-xs font-bold text-accent-on shadow-sm transition-all hover:brightness-110 active:scale-[0.99]"
          >
            {isEditing ? 'Guardar cambios' : 'Crear meta'}
          </button>
        </div>
      </form>
    </div>
  );
}
