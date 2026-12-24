'use client';

import type { HomeLayout } from '@/lib/types';
import { LAYOUT_GRID } from '../homeCardTheme';
import { Icon } from '../Icon';
import { CompactModuleCard, LargeModuleCard, ListModuleCard } from './ModuleCards';
import type { HomeModuleView } from './homeUi';

export function HomeModuleGrid({
  visibleModules,
  homeLayout,
  onOpenSettings,
}: {
  visibleModules: HomeModuleView[];
  homeLayout: HomeLayout;
  onOpenSettings: () => void;
}) {
  const gridSpacing = homeLayout === 'cards-lg' ? 'gap-6 sm:gap-8' : 'gap-4 sm:gap-5';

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

  return (
    <div className={`${LAYOUT_GRID[homeLayout]} ${gridSpacing}`}>
      {visibleModules.map((module) => {
        if (homeLayout === 'cards-lg') {
          return <LargeModuleCard key={module.id} module={module} />;
        }
        if (homeLayout === 'cards-sm') {
          return <CompactModuleCard key={module.id} module={module} />;
        }
        return <ListModuleCard key={module.id} module={module} />;
      })}
    </div>
  );
}
