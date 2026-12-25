'use client';

import { useState } from 'react';
import type { HomeLayout, HomeModuleId } from '@/lib/types';
import { LAYOUT_GRID } from '../homeCardTheme';
import { Icon } from '../Icon';
import { CompactModuleCard, LargeModuleCard, ListModuleCard } from './ModuleCards';
import type { HomeModuleView } from './homeUi';

const NUCLEO_ORDER: HomeModuleId[] = ['finanzas', 'compras', 'hogar', 'tareas'];
const GROWTH_ORDER: HomeModuleId[] = [
  'habitos',
  'estudios',
  'proyectos',
  'notas',
  'entrenamiento',
  'salud',
  'agenda',
];

function sortByOrder(modules: HomeModuleView[], order: HomeModuleId[]): HomeModuleView[] {
  const rank = new Map(order.map((id, index) => [id, index] as const));
  return [...modules].sort(
    (a, b) => (rank.get(a.id) ?? order.length) - (rank.get(b.id) ?? order.length),
  );
}

export function HomeModuleGrid({
  visibleModules,
  homeLayout,
  onOpenSettings,
}: {
  visibleModules: HomeModuleView[];
  homeLayout: HomeLayout;
  onOpenSettings: () => void;
}) {
  const [scope, setScope] = useState<'active' | 'all'>('active');

  if (visibleModules.length === 0) {
    return (
      <div className="rounded-3xl border border-dashed border-line-strong bg-surface p-10 text-center">
        <Icon name="grid" size={40} className="mx-auto text-muted opacity-40" />
        <h3 className="mt-4 text-base font-semibold text-ink">Tu Inicio está vacío</h3>
        <p className="mx-auto mt-2 max-w-[42ch] text-sm text-muted">
          Ocultaste todos los módulos. Activá al menos uno desde Configuración para volver a verlos.
        </p>
        <button
          type="button"
          onClick={onOpenSettings}
          className="mt-6 inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-line-strong bg-surface px-5 font-semibold text-ink transition-colors hover:bg-surface-2"
        >
          <Icon name="settings" size={16} />
          Abrir configuración
        </button>
      </div>
    );
  }

  const filteredModules =
    scope === 'all' ? visibleModules : visibleModules.filter((module) => module.hasActivity);
  const nucleo = sortByOrder(
    filteredModules.filter((module) => NUCLEO_ORDER.includes(module.id)),
    NUCLEO_ORDER,
  );
  const growth = sortByOrder(
    filteredModules.filter((module) => !NUCLEO_ORDER.includes(module.id)),
    GROWTH_ORDER,
  );

  const nucleoGrid =
    homeLayout === 'cards-lg'
      ? 'grid grid-cols-1 gap-5 md:grid-cols-2 md:gap-6'
      : homeLayout === 'cards-sm'
        ? 'grid grid-cols-1 gap-4 sm:grid-cols-2'
        : 'flex flex-col gap-3';
  const growthGrid =
    homeLayout === 'cards-lg'
      ? 'grid grid-cols-1 gap-6 sm:gap-7 md:grid-cols-2'
      : homeLayout === 'cards-sm'
        ? `${LAYOUT_GRID['cards-sm']} gap-4 sm:gap-5`
        : LAYOUT_GRID.list;

  const renderCard = (module: HomeModuleView, featured: boolean) => {
    if (homeLayout === 'cards-lg') {
      return <LargeModuleCard key={module.id} module={module} />;
    }
    if (homeLayout === 'cards-sm') {
      return <CompactModuleCard key={module.id} module={module} featured={featured} />;
    }
    return <ListModuleCard key={module.id} module={module} featured={featured} />;
  };

  return (
    <div>
      <div className="mb-4 flex items-center justify-end">
        <div
          role="group"
          aria-label="Filtrar módulos por actividad"
          className="inline-flex items-center rounded-xl border border-line bg-surface p-0.5 text-[0.68rem] font-bold"
        >
          <button
            type="button"
            aria-pressed={scope === 'active'}
            onClick={() => setScope('active')}
            title="Ocultar módulos sin actividad"
            className={`cursor-pointer rounded-lg px-2.5 py-1 transition-colors ${
              scope === 'active' ? 'bg-ink text-surface' : 'text-muted hover:text-ink'
            }`}
          >
            Activos
          </button>
          <button
            type="button"
            aria-pressed={scope === 'all'}
            onClick={() => setScope('all')}
            title="Mostrar todos los módulos"
            className={`cursor-pointer rounded-lg px-2.5 py-1 transition-colors ${
              scope === 'all' ? 'bg-ink text-surface' : 'text-muted hover:text-ink'
            }`}
          >
            Todos
          </button>
        </div>
      </div>

      {filteredModules.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-line-strong bg-surface p-8 text-center">
          <p className="text-sm font-semibold text-ink">Sin módulos con actividad todavía</p>
          <p className="mx-auto mt-1 max-w-[40ch] text-xs text-muted">
            Usá “Todos” para ver los módulos que aún no registran datos.
          </p>
          <button
            type="button"
            onClick={() => setScope('all')}
            className="mt-4 inline-flex min-h-[40px] cursor-pointer items-center rounded-xl border border-line-strong bg-surface px-4 text-xs font-bold text-ink transition-colors hover:bg-surface-2"
          >
            Mostrar todos
          </button>
        </div>
      ) : (
        <>
          {nucleo.length > 0 && (
            <section
              aria-labelledby="home-group-nucleo"
              className="rounded-3xl border border-line bg-surface-2/30 p-3 shadow-sm sm:p-4"
            >
              <div className="mb-3 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <h3
                  id="home-group-nucleo"
                  className="text-xs font-bold uppercase tracking-wider text-ink"
                >
                  Núcleo
                </h3>
                <p className="text-[0.68rem] text-muted">Finanzas, compras y hogar</p>
              </div>
              <div className={nucleoGrid}>
                {nucleo.map((module) => renderCard(module, true))}
              </div>
            </section>
          )}

          {growth.length > 0 && (
            <section
              aria-labelledby="home-group-growth"
              className={nucleo.length > 0 ? 'mt-7' : ''}
            >
              <div className="mb-3 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <h3
                  id="home-group-growth"
                  className="text-[0.68rem] font-bold uppercase tracking-wider text-muted"
                >
                  Vida y crecimiento
                </h3>
              </div>
              <div className={growthGrid}>
                {growth.map((module) => renderCard(module, false))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
