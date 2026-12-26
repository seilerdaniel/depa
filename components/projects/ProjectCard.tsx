'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { PROJECT_STATUS_LABELS } from '@/lib/config';
import { getProjectCategoryLabel } from '@/lib/projectCategories';
import {
  computeProjectProgress,
  formatProjectMetric,
  formatProjectNumber,
  formatProjectTargetDate,
} from '@/lib/projects';
import { parsePrice } from '@/lib/utils';
import type { PersonalProject, SavingsGoal } from '@/lib/types';
import { useProjects, useToast } from '@/state/AppProvider';
import { Icon } from '../Icon';
import { getProjectCategoryStyle, STATUS_STYLES } from './projectUi';

export function ProjectCard({
  project,
  savingsGoals,
  onEdit,
  onDelete,
}: {
  project: PersonalProject;
  savingsGoals: SavingsGoal[];
  onEdit: () => void;
  onDelete: () => void;
}) {
  const {
    updateProject,
    addProjectMilestone,
    toggleProjectMilestone,
    deleteProjectMilestone,
  } = useProjects();
  const { showToast } = useToast();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [newMilestone, setNewMilestone] = useState('');

  const progress = useMemo(
    () => computeProjectProgress(project, savingsGoals),
    [project, savingsGoals],
  );

  const quickValueKey =
    project.progressMode === 'manual'
      ? project.targetValue && project.targetValue > 0
        ? String(project.currentValue ?? 0)
        : String(project.progressPct ?? 0)
      : '';

  const handleQuickCheckIn = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (project.progressMode !== 'manual') return;
    const formData = new FormData(event.currentTarget);
    const rawValue = formData.get('quickValue');
    const parsed = parsePrice(typeof rawValue === 'string' ? rawValue : '');
    if (!Number.isFinite(parsed) || parsed < 0) {
      showToast('Ingresá un valor válido para el check-in');
      return;
    }
    if (project.targetValue && project.targetValue > 0) {
      updateProject(project.id, { currentValue: parsed });
      const unit = project.unit?.trim() ? ` ${project.unit.trim()}` : '';
      showToast(`Check-in guardado: ${formatProjectNumber(parsed)}${unit}`);
      return;
    }
    if (parsed > 100) {
      showToast('El progreso manual tiene que estar entre 0 y 100');
      return;
    }
    const nextPct = Math.round(parsed);
    updateProject(project.id, { progressPct: nextPct });
    showToast(`Check-in guardado: ${nextPct}%`);
  };

  const handleAddMilestone = () => {
    const clean = newMilestone.trim();
    if (!clean) return;
    addProjectMilestone(project.id, clean);
    setNewMilestone('');
    showToast('Hito agregado');
  };

  return (
    <article className="flex flex-col gap-4 rounded-3xl border border-line bg-surface p-5 shadow-soft">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-bold leading-snug text-ink">{project.title}</h3>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span
              className={`rounded-full border px-2 py-0.5 text-[0.62rem] font-bold ${getProjectCategoryStyle(
                project.category,
              )}`}
            >
              {getProjectCategoryLabel(project.category)}
            </span>
            <span
              className={`rounded-full border px-2 py-0.5 text-[0.62rem] font-bold ${
                STATUS_STYLES[project.status]
              }`}
            >
              {PROJECT_STATUS_LABELS[project.status]}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {confirmDelete ? (
            <>
              <button
                type="button"
                onClick={onDelete}
                className="min-h-[32px] cursor-pointer rounded-lg bg-danger px-2.5 text-[0.65rem] font-bold text-white"
              >
                Eliminar
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="min-h-[32px] cursor-pointer rounded-lg px-2 text-[0.65rem] font-bold text-muted hover:bg-surface-2"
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
                aria-label={`Editar ${project.title}`}
              >
                <Icon name="edit" size={14} />
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-danger"
                aria-label={`Eliminar ${project.title}`}
              >
                <Icon name="delete" size={14} />
              </button>
            </>
          )}
        </div>
      </div>

      {project.description && (
        <p className="line-clamp-2 text-xs leading-relaxed text-muted">
          {project.description}
        </p>
      )}

      <div>
        <div className="flex items-end justify-between gap-2">
          <span className="text-[0.62rem] font-bold uppercase tracking-wider text-muted">
            Progreso
          </span>
          <span className="text-right text-xs font-bold tabular-nums text-ink">
            {formatProjectMetric(project, progress)}
          </span>
        </div>
        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-3">
          <div
            className="h-full rounded-full bg-accent transition-all duration-300"
            style={{ width: `${progress.pct}%` }}
          />
        </div>
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[0.68rem] text-muted">
          <span className="font-semibold text-ink">{progress.pct}%</span>
          <span>
            {progress.currentMilestone
              ? `Hito actual: ${progress.currentMilestone.title}`
              : progress.totalMilestones > 0
                ? 'Todos los hitos completados'
                : 'Sin hitos definidos'}
          </span>
        </div>
      </div>

      {progress.mode === 'linked_savings' && (
        <div
          className={`rounded-xl border px-3 py-2 text-[0.7rem] ${
            progress.linkedGoal
              ? 'border-accent/25 bg-accent/5'
              : 'border-medium/35 bg-medium/10'
          }`}
        >
          {progress.linkedGoal ? (
            <>
              <span className="font-bold text-accent-ink">Meta de ahorro vinculada:</span>{' '}
              <span className="font-semibold text-ink">{progress.linkedGoal.name}</span>
              <span className="mt-0.5 block text-muted">
                El avance se actualiza desde Mis Finanzas sin duplicar el saldo ahorrado.
              </span>
            </>
          ) : (
            <span className="font-semibold text-medium">
              {progress.linkedGoalMissing
                ? 'La meta de ahorro vinculada ya no existe. Editala para elegir otra o cambiar la medición.'
                : 'Elegí una meta de ahorro en Editar para seguir su avance real.'}
            </span>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.68rem] text-muted">
        <span className="inline-flex items-center gap-1" title={project.targetDate ?? undefined}>
          <Icon name="calendar" size={12} />
          Objetivo: {formatProjectTargetDate(project.targetDate)}
        </span>
        {project.progressMode === 'milestones' && (
          <span className="tabular-nums">
            Hitos: {progress.doneMilestones}/{progress.totalMilestones}
          </span>
        )}
      </div>

      {project.progressMode === 'manual' && (
        <form
          onSubmit={handleQuickCheckIn}
          className="rounded-2xl border border-line bg-surface-2/50 p-3"
        >
          <label className="block">
            <span className="mb-1 block text-[0.62rem] font-bold uppercase tracking-wider text-muted">
              Check-in rápido
            </span>
            <div className="flex items-center gap-2">
              <input
                key={quickValueKey}
                name="quickValue"
                type="number"
                min={0}
                max={project.targetValue && project.targetValue > 0 ? undefined : 100}
                step="any"
                defaultValue={quickValueKey}
                aria-label={
                  project.targetValue && project.targetValue > 0
                    ? `Nuevo valor actual de ${project.title}`
                    : `Nuevo porcentaje de ${project.title}`
                }
                className="h-9 min-w-0 flex-1 rounded-xl border border-line bg-surface px-2.5 text-sm font-semibold tabular-nums text-ink focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/20"
              />
              {project.targetValue && project.targetValue > 0 ? (
                <span className="shrink-0 text-[0.68rem] font-semibold text-muted">
                  {project.unit?.trim() || 'valor'}
                </span>
              ) : (
                <span className="shrink-0 text-[0.68rem] font-semibold text-muted">%</span>
              )}
              <button
                type="submit"
                className="min-h-[36px] shrink-0 cursor-pointer rounded-xl bg-accent px-3 text-[0.68rem] font-bold text-accent-on transition-all hover:brightness-110 active:scale-[0.99]"
              >
                Guardar
              </button>
            </div>
          </label>
        </form>
      )}

      <div>
        <div className="flex items-center justify-between text-[0.65rem] font-bold uppercase tracking-wider text-muted">
          <span>Hitos</span>
          <span className="tabular-nums">
            {progress.doneMilestones}/{progress.totalMilestones}
          </span>
        </div>

        {project.milestones.length > 0 ? (
          <ul className="mt-2 space-y-1">
            {project.milestones.map((milestone) => (
              <li key={milestone.id} className="group flex items-center gap-2">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={milestone.done}
                  onClick={() => toggleProjectMilestone(project.id, milestone.id)}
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
                {milestone.dueDate && (
                  <span className="shrink-0 text-[0.62rem] font-semibold text-muted">
                    {formatProjectTargetDate(milestone.dueDate)}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => deleteProjectMilestone(project.id, milestone.id)}
                  className="cursor-pointer rounded p-0.5 text-muted opacity-0 transition-opacity hover:text-danger group-hover:opacity-100 focus-visible:opacity-100"
                  aria-label={`Quitar hito ${milestone.title}`}
                >
                  <Icon name="cancel" size={11} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1.5 text-[0.7rem] text-muted">
            Agregá hitos para dividir la meta en pasos concretos.
          </p>
        )}

        <div className="mt-2 flex items-center gap-1.5">
          <input
            value={newMilestone}
            onChange={(event) => setNewMilestone(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                handleAddMilestone();
              }
            }}
            placeholder="Agregar hito..."
            maxLength={200}
            className="h-8 min-w-0 flex-1 rounded-lg border border-line bg-surface-2 px-2.5 text-[0.7rem] text-ink placeholder:text-muted focus:border-accent focus:outline-none"
          />
          <button
            type="button"
            onClick={handleAddMilestone}
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-surface-2 text-muted transition-colors hover:text-ink"
            aria-label="Agregar hito"
          >
            <Icon name="plus" size={12} />
          </button>
        </div>
      </div>

      {project.notes && (
        <p className="line-clamp-2 border-t border-line/70 pt-3 text-[0.7rem] text-muted">
          {project.notes}
        </p>
      )}
    </article>
  );
}
