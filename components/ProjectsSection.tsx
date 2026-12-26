'use client';

import { useMemo, useState } from 'react';
import {
  PROJECT_STATUSES,
  PROJECT_STATUS_LABELS,
} from '@/lib/config';
import { getProjectCategoryLabel } from '@/lib/projectCategories';
import {
  computeProjectProgress,
  getProjectHorizon,
  PROJECT_HORIZON_DESCRIPTIONS,
  PROJECT_HORIZON_ORDER,
  type ProjectHorizon,
} from '@/lib/projects';
import type {
  PersonalProject,
  ProjectCategory,
  ProjectStatus,
} from '@/lib/types';
import { useFinance, useProjects, useToast } from '@/state/AppProvider';
import { Icon } from './Icon';
import { ProjectCard } from './projects/ProjectCard';
import { ProjectCategoryManager } from './projects/ProjectCategoryManager';
import { ProjectFormModal } from './projects/ProjectFormModal';
import { ProjectsEmptyState } from './projects/ProjectsEmptyState';
import {
  buildTemplateProjectInput,
  type ProjectFormPayload,
  type ProjectTemplate,
} from './projects/projectUi';

type CategoryFilter = ProjectCategory | null;
type StatusFilter = 'todos' | ProjectStatus;
type HorizonFilter = 'todos' | ProjectHorizon;

export function ProjectsSection() {
  const {
    projects,
    projectCategories,
    isLoading,
    addProject,
    updateProject,
    deleteProject,
    addProjectCategory,
    updateProjectCategory,
    deleteProjectCategory,
  } = useProjects();
  const finance = useFinance();
  const { showToast } = useToast();

  const savingsGoals = useMemo(
    () => (Array.isArray(finance.savingsGoals) ? finance.savingsGoals : []),
    [finance.savingsGoals],
  );

  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('todos');
  const [horizonFilter, setHorizonFilter] = useState<HorizonFilter>('todos');
  const [query, setQuery] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [categoryManagerOpen, setCategoryManagerOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<PersonalProject | null>(null);

  const activeCategoryFilter =
    categoryFilter !== null && projectCategories.includes(categoryFilter)
      ? categoryFilter
      : null;

  const summary = useMemo(() => {
    const activeProjects = projects.filter((project) => project.status === 'activa');
    const avgProgress =
      activeProjects.length > 0
        ? Math.round(
            activeProjects.reduce(
              (acc, project) =>
                acc + computeProjectProgress(project, savingsGoals).pct,
              0,
            ) / activeProjects.length,
          )
        : 0;
    const pendingMilestones = activeProjects.reduce(
      (acc, project) =>
        acc + project.milestones.filter((milestone) => !milestone.done).length,
      0,
    );
    const completedCount = projects.filter(
      (project) => project.status === 'completada',
    ).length;
    return {
      activeCount: activeProjects.length,
      avgProgress,
      pendingMilestones,
      completedCount,
    };
  }, [projects, savingsGoals]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const category of projectCategories) counts[category] = 0;
    for (const project of projects) {
      counts[project.category] = (counts[project.category] ?? 0) + 1;
    }
    return counts;
  }, [projects, projectCategories]);

  const statusCounts = useMemo(() => {
    const counts: Record<ProjectStatus, number> = {
      activa: 0,
      pausada: 0,
      completada: 0,
    };
    for (const project of projects) counts[project.status] += 1;
    return counts;
  }, [projects]);

  const horizonCounts = useMemo(() => {
    const counts: Record<ProjectHorizon, number> = {
      '2027': 0,
      '2028+': 0,
      'Sin fecha': 0,
      Completados: 0,
    };
    for (const project of projects) counts[getProjectHorizon(project)] += 1;
    return counts;
  }, [projects]);

  const horizonOptions = useMemo<readonly HorizonFilter[]>(() => {
    const options: HorizonFilter[] = ['todos', '2027', '2028+', 'Completados'];
    if (horizonCounts['Sin fecha'] > 0 || horizonFilter === 'Sin fecha') {
      options.push('Sin fecha');
    }
    return options;
  }, [horizonCounts, horizonFilter]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase('es');
    const statusOrder: Record<ProjectStatus, number> = {
      activa: 0,
      pausada: 1,
      completada: 2,
    };
    return projects
      .filter(
        (project) => activeCategoryFilter === null || project.category === activeCategoryFilter,
      )
      .filter((project) => statusFilter === 'todos' || project.status === statusFilter)
      .filter(
        (project) =>
          horizonFilter === 'todos' || getProjectHorizon(project) === horizonFilter,
      )
      .filter((project) => {
        if (!needle) return true;
        const blob = [
          project.title,
          project.description,
          project.notes,
          project.unit ?? '',
          project.milestones.map((milestone) => milestone.title).join(' '),
        ]
          .join(' ')
          .toLocaleLowerCase('es');
        return blob.includes(needle);
      })
      .sort(
        (a, b) =>
          statusOrder[a.status] - statusOrder[b.status] || b.updatedAt - a.updatedAt,
      );
  }, [projects, activeCategoryFilter, statusFilter, horizonFilter, query]);

  const grouped = useMemo(
    () =>
      PROJECT_HORIZON_ORDER.map((horizon) => {
        const groupProjects = filtered.filter(
          (project) => getProjectHorizon(project) === horizon,
        );
        const avgProgress =
          groupProjects.length > 0
            ? Math.round(
                groupProjects.reduce(
                  (acc, project) =>
                    acc + computeProjectProgress(project, savingsGoals).pct,
                  0,
                ) / groupProjects.length,
              )
            : 0;
        return { horizon, projects: groupProjects, avgProgress };
      }).filter((group) => group.projects.length > 0),
    [filtered, savingsGoals],
  );

  const closeForm = () => {
    setFormOpen(false);
    setEditingProject(null);
  };

  const openCreate = () => {
    setEditingProject(null);
    setFormOpen(true);
  };

  const openEdit = (project: PersonalProject) => {
    setEditingProject(project);
    setFormOpen(true);
  };

  const handleSave = (payload: ProjectFormPayload) => {
    if (editingProject) {
      updateProject(editingProject.id, payload);
      showToast(`Meta "${payload.title}" actualizada`);
    } else {
      addProject(payload);
      showToast(`Meta "${payload.title}" creada`);
    }
    closeForm();
  };

  const handleUseTemplate = (template: ProjectTemplate) => {
    const created = addProject(buildTemplateProjectInput(template));
    showToast(`Meta creada: ${created.title}`);
  };

  const handleDelete = (project: PersonalProject) => {
    deleteProject(project.id);
    showToast(`Meta "${project.title}" eliminada`);
  };

  const clearFilters = () => {
    setCategoryFilter(null);
    setStatusFilter('todos');
    setHorizonFilter('todos');
    setQuery('');
  };

  const hasActiveFilters =
    activeCategoryFilter !== null ||
    statusFilter !== 'todos' ||
    horizonFilter !== 'todos' ||
    query.trim().length > 0;

  if (isLoading) {
    return (
      <p className="animate-pulse rounded-2xl border border-line bg-surface p-6 text-center text-sm text-muted">
        Cargando metas personales...
      </p>
    );
  }

  if (projects.length === 0) {
    return (
      <>
        <ProjectsEmptyState
          onCreate={openCreate}
          onUseTemplate={handleUseTemplate}
          onManageCategories={() => setCategoryManagerOpen(true)}
        />
        {categoryManagerOpen && (
          <ProjectCategoryManager
            categories={projectCategories}
            projects={projects}
            onAdd={addProjectCategory}
            onUpdate={updateProjectCategory}
            onDelete={deleteProjectCategory}
            onClose={() => setCategoryManagerOpen(false)}
          />
        )}
        {formOpen && (
          <ProjectFormModal
            key={editingProject?.id ?? 'new'}
            project={editingProject}
            categories={projectCategories}
            savingsGoals={savingsGoals}
            onClose={closeForm}
            onSave={handleSave}
          />
        )}
      </>
    );
  }

  return (
    <section className="space-y-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-line bg-surface p-4 shadow-soft">
          <span className="text-[0.68rem] font-bold uppercase tracking-wider text-muted">
            Proyectos activos
          </span>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-ink">
            {summary.activeCount}
          </p>
          <p className="mt-0.5 text-[0.68rem] text-muted">
            {summary.completedCount > 0
              ? `${summary.completedCount} completada${summary.completedCount === 1 ? '' : 's'}`
              : 'Metas en marcha este año'}
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4 shadow-soft">
          <span className="text-[0.68rem] font-bold uppercase tracking-wider text-muted">
            Progreso promedio
          </span>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-accent-ink">
            {summary.avgProgress}%
          </p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-3">
            <div
              className="h-full rounded-full bg-accent transition-all duration-300"
              style={{ width: `${summary.avgProgress}%` }}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4 shadow-soft">
          <span className="text-[0.68rem] font-bold uppercase tracking-wider text-muted">
            Hitos pendientes
          </span>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-ink">
            {summary.pendingMilestones}
          </p>
          <p className="mt-0.5 text-[0.68rem] text-muted">
            En metas activas
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-3 shadow-soft">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="group"
            aria-label="Filtrar metas por categoría"
            className="flex flex-wrap gap-1.5"
          >
            {([null, ...projectCategories] as const).map((category) => {
              const active = activeCategoryFilter === category;
              const count =
                category === null ? projects.length : categoryCounts[category] ?? 0;
              return (
                <button
                  key={category ?? '__todas__'}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setCategoryFilter(category)}
                  className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl px-3 text-[0.7rem] font-bold transition-colors ${
                    active
                      ? 'bg-accent text-accent-on shadow-sm'
                      : 'bg-surface-2 text-muted hover:text-ink'
                  }`}
                >
                  {category === null
                    ? 'Todas'
                    : getProjectCategoryLabel(category)}
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[0.6rem] tabular-nums ${
                      active ? 'bg-accent-on/20' : 'bg-surface-3 text-muted'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="relative min-w-0 flex-1 lg:w-52">
              <span className="sr-only">Buscar metas personales</span>
              <Icon
                name="search"
                size={14}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
              />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Buscar meta o hito..."
                className="h-[38px] w-full rounded-xl border border-line bg-surface-2 pl-8 pr-3 text-xs text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/20"
              />
            </label>
            <button
              type="button"
              onClick={() => setCategoryManagerOpen(true)}
              className="inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-xs font-bold text-ink shadow-sm transition-colors hover:border-line-strong hover:bg-surface-2"
            >
              <Icon name="settings" size={13} />
              Categorías
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-3.5 text-xs font-bold text-accent-on shadow-sm transition-all hover:brightness-110 active:scale-[0.99]"
            >
              <Icon name="plus" size={14} />
              Nueva meta
            </button>
          </div>
        </div>

        <div
          role="group"
          aria-label="Filtrar metas por horizonte temporal"
          className="flex flex-wrap items-center gap-1.5 border-t border-line/70 pt-2.5"
        >
          <span className="mr-1 text-[0.62rem] font-bold uppercase tracking-wider text-muted">
            Horizonte
          </span>
          {horizonOptions.map((horizon) => {
            const active = horizonFilter === horizon;
            const count =
              horizon === 'todos' ? projects.length : horizonCounts[horizon];
            return (
              <button
                key={horizon}
                type="button"
                aria-pressed={active}
                onClick={() => setHorizonFilter(horizon)}
                className={`inline-flex min-h-[32px] cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-[0.68rem] font-bold transition-colors ${
                  active
                    ? 'border-accent bg-accent/10 text-accent-ink'
                    : 'border-line bg-surface-2 text-muted hover:border-line-strong hover:text-ink'
                }`}
              >
                {horizon === 'todos' ? 'Todos' : horizon}
                <span className="tabular-nums opacity-75">{count}</span>
              </button>
            );
          })}
        </div>

        <div
          role="group"
          aria-label="Filtrar metas por estado"
          className="flex flex-wrap items-center gap-1.5 border-t border-line/70 pt-2.5"
        >
          {(['todos', ...PROJECT_STATUSES] as const).map((status) => {
            const active = statusFilter === status;
            const count = status === 'todos' ? projects.length : statusCounts[status];
            return (
              <button
                key={status}
                type="button"
                aria-pressed={active}
                onClick={() => setStatusFilter(status)}
                className={`inline-flex min-h-[32px] cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-[0.68rem] font-bold transition-colors ${
                  active
                    ? 'bg-ink text-surface'
                    : 'text-muted hover:bg-surface-2 hover:text-ink'
                }`}
              >
                {status === 'todos' ? 'Todos' : PROJECT_STATUS_LABELS[status]}
                <span className="tabular-nums opacity-75">{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-surface-2/30 p-8 text-center">
          <p className="text-sm font-bold text-ink">
            No encontramos metas con estos filtros
          </p>
          <p className="mt-1 text-xs text-muted">
            Probá con otra categoría, estado, horizonte o búsqueda.
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="mt-4 inline-flex min-h-[38px] cursor-pointer items-center rounded-xl border border-line-strong bg-surface px-4 text-xs font-bold text-ink transition-colors hover:bg-surface-2"
            >
              Limpiar filtros
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-7">
          {grouped.map((group) => (
            <section
              key={group.horizon}
              aria-label={`Metas por horizonte: ${group.horizon}`}
              className="space-y-3"
            >
              <div className="flex flex-col gap-2.5 rounded-2xl border border-line bg-surface px-4 py-3 shadow-soft sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <h3 className="text-sm font-extrabold text-ink">{group.horizon}</h3>
                  <span className="rounded-full border border-line bg-surface-2 px-2 py-0.5 text-[0.62rem] font-bold tabular-nums text-muted">
                    {group.projects.length}{' '}
                    {group.projects.length === 1 ? 'meta' : 'metas'}
                  </span>
                  <span className="text-[0.68rem] text-muted">
                    {PROJECT_HORIZON_DESCRIPTIONS[group.horizon]}
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <span className="text-[0.62rem] font-bold uppercase tracking-wider text-muted">
                    Progreso promedio
                  </span>
                  <span className="text-xs font-extrabold tabular-nums text-accent-ink">
                    {group.avgProgress}%
                  </span>
                  <div className="h-1.5 w-20 overflow-hidden rounded-full bg-surface-3">
                    <div
                      className="h-full rounded-full bg-accent transition-all duration-300"
                      style={{ width: `${group.avgProgress}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                {group.projects.map((project) => (
                  <ProjectCard
                    key={project.id}
                    project={project}
                    savingsGoals={savingsGoals}
                    onEdit={() => openEdit(project)}
                    onDelete={() => handleDelete(project)}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {categoryManagerOpen && (
        <ProjectCategoryManager
          categories={projectCategories}
          projects={projects}
          onAdd={addProjectCategory}
          onUpdate={updateProjectCategory}
          onDelete={deleteProjectCategory}
          onClose={() => setCategoryManagerOpen(false)}
        />
      )}

      {formOpen && (
        <ProjectFormModal
          key={editingProject?.id ?? 'new'}
          project={editingProject}
          categories={projectCategories}
          savingsGoals={savingsGoals}
          onClose={closeForm}
          onSave={handleSave}
        />
      )}
    </section>
  );
}
