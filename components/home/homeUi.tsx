'use client';

import { useMemo } from 'react';
import { HOME_MODULES } from '@/lib/config';
import type { Currency, HomeCardConfig, HomeModuleId } from '@/lib/types';
import {
  ACCENT_HOVER_BORDER,
  ACCENT_THEMES,
  SURFACE_THEMES,
  accentSurfaceClass,
} from '../homeCardTheme';
import { Icon } from '../Icon';

export const DAY_MS = 24 * 60 * 60 * 1000;
export const FOURTEEN_DAYS_MS = 14 * DAY_MS;
export const SEVEN_DAYS_MS = 7 * DAY_MS;

export type AccentKey = keyof typeof ACCENT_THEMES;
export type SurfaceKey = keyof typeof SURFACE_THEMES;

export interface ModuleKpi {
  label: string;
  value: string;
  danger?: boolean;
  secondary: { label: string; value: string; tone?: 'low' | 'danger' }[];
  micro?: { label: string; value: string; tone?: 'low' | 'danger' };
  progress?: { ratio: number; tone?: 'accent' | 'medium' | 'danger'; label?: string };
  flow?: { incomeLabel: string; expensesLabel: string; ratio: number };
  hoverPreview?: {
    label: string;
    value: string;
    tone?: 'low' | 'danger' | 'accent';
  };
}

export interface HomeModuleView {
  id: HomeModuleId;
  title: string;
  description: string;
  status: 'active' | 'soon';
  config: HomeCardConfig;
  kpi: ModuleKpi | null;
  hasActivity?: boolean;
  onOpen: () => void;
}

export interface RadarAlert {
  id: string;
  title: string;
  detail: string;
  tone: 'urgent' | 'medium' | 'accent';
  actionLabel: string;
  onAction: () => void;
}

export type QuickActionKind = 'expense' | 'purchase' | null;

export const TONE: Record<'low' | 'danger', string> = {
  low: 'text-low',
  danger: 'text-danger',
};

const HOVER_TONE: Record<'low' | 'danger' | 'accent', string> = {
  low: 'text-low',
  danger: 'text-danger',
  accent: 'text-accent-ink',
};

export const ALERT_STYLES: Record<
  RadarAlert['tone'],
  { box: string; badge: string; btn: string }
> = {
  urgent: {
    box: 'border-danger/35 bg-danger-soft/35',
    badge: 'bg-danger-soft text-danger',
    btn: 'border-danger/40 bg-surface text-danger hover:bg-danger-soft',
  },
  medium: {
    box: 'border-medium/35 bg-medium-soft/35',
    badge: 'bg-medium-soft text-medium',
    btn: 'border-medium/40 bg-surface text-ink hover:bg-medium-soft/60',
  },
  accent: {
    box: 'border-accent/35 bg-accent-soft/35',
    badge: 'bg-accent-soft text-accent-ink',
    btn: 'border-accent/40 bg-surface text-accent-ink hover:bg-accent-soft/60',
  },
};

export function resolveAccentKey(color: unknown): AccentKey {
  if (
    typeof color === 'string' &&
    color in ACCENT_THEMES &&
    color in ACCENT_HOVER_BORDER
  ) {
    return color as AccentKey;
  }
  if ('emerald' in ACCENT_THEMES && 'emerald' in ACCENT_HOVER_BORDER) {
    return 'emerald' as AccentKey;
  }
  return Object.keys(ACCENT_THEMES)[0] as AccentKey;
}

function resolveSurfaceKey(surface: unknown): SurfaceKey {
  if (typeof surface === 'string' && surface in SURFACE_THEMES) {
    return surface as SurfaceKey;
  }
  if ('tinted' in SURFACE_THEMES) {
    return 'tinted' as SurfaceKey;
  }
  return Object.keys(SURFACE_THEMES)[0] as SurfaceKey;
}

export function normalizeCardConfig(
  rawConfig: Partial<HomeCardConfig> | undefined,
  fallbackModule?: (typeof HOME_MODULES)[number],
): HomeCardConfig {
  const raw = (rawConfig ?? {}) as Record<string, unknown>;
  const color = resolveAccentKey(
    raw.color ?? fallbackModule?.defaultColor,
  );
  const surface = resolveSurfaceKey(
    raw.surface ?? fallbackModule?.defaultSurface,
  );
  const rawIcon = raw.icon ?? fallbackModule?.defaultIcon ?? 'grid';
  const icon = (
    typeof rawIcon === 'string' && rawIcon.trim() ? rawIcon : 'grid'
  ) as HomeCardConfig['icon'];

  return {
    ...(raw as unknown as HomeCardConfig),
    color,
    surface,
    icon,
    visible:
      typeof raw.visible === 'boolean'
        ? raw.visible
        : (fallbackModule?.defaultVisible ?? true),
  };
}

export function formatCurrencyValue(
  amount: number,
  currency: Currency,
  usdRate?: number | null,
): string {
  const rate = usdRate && usdRate > 0 ? usdRate : 1200;
  const converted = currency === 'USD' ? amount / rate : amount;
  const formatted = new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: currency === 'USD' ? 2 : 0,
    maximumFractionDigits: currency === 'USD' ? 2 : 0,
  }).format(Math.round(converted * 100) / 100);
  return currency === 'USD' ? `US$ ${formatted}` : `$ ${formatted}`;
}

/** Devuelve una lista estable a partir de un valor opcional del contexto. */
export function useSafeList<T>(value: T[] | null | undefined): T[] {
  return useMemo(() => (Array.isArray(value) ? value : []), [value]);
}

export function HoverPreviewBanner({ preview }: { preview?: ModuleKpi['hoverPreview'] }) {
  if (!preview) return null;

  return (
    <span className="mt-2.5 flex max-h-0 items-center justify-between gap-2 overflow-hidden border-t border-transparent pt-0 text-[0.68rem] opacity-0 transition-all duration-200 group-hover:max-h-12 group-hover:border-line/70 group-hover:pt-2 group-hover:opacity-100 group-focus-visible:max-h-12 group-focus-visible:border-line/70 group-focus-visible:pt-2 group-focus-visible:opacity-100">
      <span className="truncate font-semibold uppercase tracking-wide text-muted">
        {preview.label}
      </span>
      <span
        className={`truncate font-bold tabular-nums ${
          preview.tone ? HOVER_TONE[preview.tone] : 'text-ink'
        }`}
      >
        {preview.value}
      </span>
    </span>
  );
}

export function SoonBadge() {
  return (
    <span className="rounded-full bg-surface-3 px-2 py-0.5 text-[0.6rem] font-bold uppercase tracking-wide text-muted">
      Próximamente
    </span>
  );
}

export function CardIcon({ config, large }: { config: HomeCardConfig; large?: boolean }) {
  const safeColor = resolveAccentKey(config?.color);
  const accent = ACCENT_THEMES[safeColor];

  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center rounded-2xl shadow-sm transition-transform duration-300 ${
        large ? 'h-14 w-14' : 'h-11 w-11'
      } ${accent?.tile ?? ''}`}
    >
      <Icon name={config?.icon ?? 'grid'} size={large ? 28 : 20} />
    </span>
  );
}

export function cardClasses(config: HomeCardConfig, extra = ''): string {
  const safeColor = resolveAccentKey(config?.color);
  const safeSurface = resolveSurfaceKey(config?.surface);
  const accent = ACCENT_THEMES[safeColor];
  const surfaceClass = SURFACE_THEMES[safeSurface] ?? '';
  const accentSurface =
    accent && typeof accentSurfaceClass === 'function'
      ? accentSurfaceClass(safeSurface, accent)
      : '';
  const hoverClass = ACCENT_HOVER_BORDER[safeColor] ?? '';

  return [surfaceClass, accentSurface, hoverClass, extra].filter(Boolean).join(' ');
}

export function ProgressBar({
  ratio,
  tone = 'accent',
}: {
  ratio: number;
  tone?: 'accent' | 'medium' | 'danger';
}) {
  const clamped = Math.max(0, Math.min(100, ratio * 100));
  const fill =
    tone === 'danger' ? 'bg-danger' : tone === 'medium' ? 'bg-medium' : 'bg-accent';

  return (
    <span
      aria-hidden="true"
      className="mt-3 block h-1.5 w-full overflow-hidden rounded-full bg-surface-3"
    >
      <span
        className={`block h-full rounded-full transition-all duration-300 ${fill}`}
        style={{ width: `${clamped}%` }}
      />
    </span>
  );
}

export function FlowCompareBar({ flow }: { flow: NonNullable<ModuleKpi['flow']> }) {
  const clamped = Math.max(0, Math.min(100, flow.ratio * 100));

  return (
    <span className="mt-3 block">
      <span className="flex items-center justify-between gap-2 text-[0.65rem] font-bold tabular-nums">
        <span className="text-low">↑ {flow.incomeLabel}</span>
        <span className="text-danger">↓ {flow.expensesLabel}</span>
      </span>
      <span
        aria-hidden="true"
        className="mt-1 flex h-1.5 w-full overflow-hidden rounded-full bg-danger/60"
      >
        <span
          className="h-full rounded-full bg-low transition-all duration-300"
          style={{ width: `${clamped}%` }}
        />
      </span>
      <span className="mt-1 block text-[0.62rem] font-semibold uppercase tracking-wide text-muted">
        Ingresos vs. gastos del mes
      </span>
    </span>
  );
}
