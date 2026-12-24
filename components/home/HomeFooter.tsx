'use client';

import type { Item } from '@/lib/types';

export function HomeFooter({
  urgentPendingItem,
  fmt,
  onOpenSettings,
}: {
  urgentPendingItem: Item | null;
  fmt: (amount: number) => string;
  onOpenSettings: () => void;
}) {
  return (
    <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-line/70 pt-4 text-xs text-muted">
      <span>
        {urgentPendingItem
          ? `Próximo artículo en Compras: ${urgentPendingItem.name} (${fmt(
              urgentPendingItem.price,
            )})`
          : 'Sin compras marcadas como urgentes pendientes'}
      </span>
      <span className="flex flex-wrap items-center gap-2 font-mono text-[0.68rem]">
        <span>Ctrl + K Buscar · Alt + ← Volver</span>
        <span aria-hidden="true">·</span>
        <button
          type="button"
          onClick={onOpenSettings}
          className="cursor-pointer font-sans font-semibold text-muted underline-offset-2 hover:text-ink hover:underline"
        >
          Configuración
        </button>
      </span>
    </footer>
  );
}
