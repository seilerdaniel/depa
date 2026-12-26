'use client';

import { getProjectCategoryLabel } from '@/lib/projectCategories';
import { Icon } from '../Icon';
import {
  getProjectCategoryStyle,
  PROJECT_TEMPLATES,
  type ProjectTemplate,
} from './projectUi';

export function ProjectsEmptyState({
  onCreate,
  onUseTemplate,
  onManageCategories,
}: {
  onCreate: () => void;
  onUseTemplate: (template: ProjectTemplate) => void;
  onManageCategories: () => void;
}) {
  return (
    <div className="space-y-5">
      <div className="rounded-3xl border border-dashed border-line-strong bg-surface p-8 text-center shadow-soft sm:p-10">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-accent-soft text-accent-ink">
          <Icon name="grid" size={26} />
        </div>
        <h3 className="mt-4 text-lg font-bold text-ink">
          Organizá tus metas personales de 2027
        </h3>
        <p className="mx-auto mt-2 max-w-[56ch] text-sm text-muted">
          Reuní objetivos financieros, salud, lectura, estudios y música en un solo
          lugar. Empezá con una plantilla rápida o creá una meta a medida.
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={onCreate}
            className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl bg-accent px-5 text-xs font-bold text-accent-on shadow-sm transition-all hover:brightness-110 active:scale-[0.99]"
          >
            <Icon name="plus" size={14} />
            Crear meta personalizada
          </button>
          <button
            type="button"
            onClick={onManageCategories}
            className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-line bg-surface px-4 text-xs font-bold text-ink transition-colors hover:border-line-strong hover:bg-surface-2"
          >
            <Icon name="settings" size={14} />
            Administrar categorías
          </button>
        </div>
      </div>

      <section aria-labelledby="project-templates-title">
        <div className="mb-3">
          <h3
            id="project-templates-title"
            className="text-xs font-bold uppercase tracking-wider text-muted"
          >
            Plantillas rápidas 2027
          </h3>
          <p className="mt-0.5 text-xs text-muted">
            Un clic crea la meta con plazo diciembre 2027, hitos y seguimiento listos.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {PROJECT_TEMPLATES.map((template) => (
            <button
              key={template.id}
              type="button"
              onClick={() => onUseTemplate(template)}
              className="group flex cursor-pointer flex-col gap-2 rounded-2xl border border-line bg-surface p-4 text-left shadow-soft transition-all hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-lg"
            >
              <span className="flex items-center justify-between gap-2">
                <span
                  className={`rounded-full border px-2 py-0.5 text-[0.62rem] font-bold ${getProjectCategoryStyle(
                    template.category,
                  )}`}
                >
                  {getProjectCategoryLabel(template.category)}
                </span>
                <span className="inline-flex items-center gap-1 text-[0.65rem] font-bold text-accent-ink opacity-80 transition-opacity group-hover:opacity-100">
                  <Icon name="plus" size={12} />
                  Usar
                </span>
              </span>
              <span className="text-sm font-bold text-ink">{template.title}</span>
              <span className="text-xs leading-relaxed text-muted">
                {template.subtitle}
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
