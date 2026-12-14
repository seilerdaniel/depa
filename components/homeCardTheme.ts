import type { CardAccentColor, CardSurfaceStyle } from '@/lib/types';

export interface AccentTheme {
  tile: string;
  glow: string;
  soft: string;
  border: string;
  text: string;
  onSwatch: string;
}

export const ACCENT_THEMES: Record<CardAccentColor, AccentTheme> = {
  accent: {
    tile: 'bg-accent text-accent-on',
    glow: 'bg-accent-soft',
    soft: 'bg-accent-soft',
    border: 'border-accent/50',
    text: 'text-accent-ink',
    onSwatch: 'text-accent-on',
  },
  high: {
    tile: 'bg-high text-surface',
    glow: 'bg-high-soft',
    soft: 'bg-high-soft',
    border: 'border-high/50',
    text: 'text-high',
    onSwatch: 'text-surface',
  },
  medium: {
    tile: 'bg-medium text-surface',
    glow: 'bg-medium-soft',
    soft: 'bg-medium-soft',
    border: 'border-medium/50',
    text: 'text-medium',
    onSwatch: 'text-surface',
  },
  low: {
    tile: 'bg-low text-surface',
    glow: 'bg-low-soft',
    soft: 'bg-low-soft',
    border: 'border-low/50',
    text: 'text-low',
    onSwatch: 'text-surface',
  },
  urgent: {
    tile: 'bg-urgent text-surface',
    glow: 'bg-urgent-soft',
    soft: 'bg-urgent-soft',
    border: 'border-urgent/50',
    text: 'text-urgent',
    onSwatch: 'text-surface',
  },
  neutral: {
    tile: 'bg-surface-3 text-ink-soft',
    glow: 'bg-surface-3',
    soft: 'bg-surface-2',
    border: 'border-line-strong',
    text: 'text-ink-soft',
    onSwatch: 'text-ink-soft',
  },
  indigo: {
    tile: 'bg-indigo-500 text-white',
    glow: 'bg-indigo-500/15',
    soft: 'bg-indigo-500/10',
    border: 'border-indigo-500/30',
    text: 'text-indigo-600 dark:text-indigo-400',
    onSwatch: 'text-white',
  },
  emerald: {
    tile: 'bg-emerald-500 text-white',
    glow: 'bg-emerald-500/15',
    soft: 'bg-emerald-500/10',
    border: 'border-emerald-500/30',
    text: 'text-emerald-600 dark:text-emerald-400',
    onSwatch: 'text-white',
  },
  amber: {
    tile: 'bg-amber-500 text-white',
    glow: 'bg-amber-500/15',
    soft: 'bg-amber-500/10',
    border: 'border-amber-500/30',
    text: 'text-amber-600 dark:text-amber-400',
    onSwatch: 'text-white',
  },
  rose: {
    tile: 'bg-rose-500 text-white',
    glow: 'bg-rose-500/15',
    soft: 'bg-rose-500/10',
    border: 'border-rose-500/30',
    text: 'text-rose-600 dark:text-rose-400',
    onSwatch: 'text-white',
  },
  sky: {
    tile: 'bg-sky-500 text-white',
    glow: 'bg-sky-500/15',
    soft: 'bg-sky-500/10',
    border: 'border-sky-500/30',
    text: 'text-sky-600 dark:text-sky-400',
    onSwatch: 'text-white',
  },
  violet: {
    tile: 'bg-violet-500 text-white',
    glow: 'bg-violet-500/15',
    soft: 'bg-violet-500/10',
    border: 'border-violet-500/30',
    text: 'text-violet-600 dark:text-violet-400',
    onSwatch: 'text-white',
  },
  slate: {
    tile: 'bg-slate-500 text-white',
    glow: 'bg-slate-500/15',
    soft: 'bg-slate-500/10',
    border: 'border-slate-500/30',
    text: 'text-slate-600 dark:text-slate-400',
    onSwatch: 'text-white',
  },
};

export const SURFACE_THEMES: Record<CardSurfaceStyle, string> = {
  default: 'border border-line bg-surface shadow-soft',
  bordered: 'border-2 bg-surface shadow-soft',
  tinted: 'border border-line shadow-soft',
  outlined: 'border border-line-strong bg-surface',
  elevated: 'border border-line bg-surface shadow-md',
  minimal: 'border border-line/60 bg-transparent',
};

export function accentSurfaceClass(surface: CardSurfaceStyle, accent: AccentTheme): string {
  if (surface === 'bordered') return accent.border;
  if (surface === 'tinted') return accent.soft;
  return '';
}

export const ACCENT_HOVER_BORDER: Record<CardAccentColor, string> = {
  accent: 'hover:border-accent/40',
  high: 'hover:border-high/40',
  medium: 'hover:border-medium/40',
  low: 'hover:border-low/40',
  urgent: 'hover:border-urgent/40',
  neutral: 'hover:border-line-strong',
  indigo: 'hover:border-indigo-500/50',
  emerald: 'hover:border-emerald-500/50',
  amber: 'hover:border-amber-500/50',
  rose: 'hover:border-rose-500/50',
  sky: 'hover:border-sky-500/50',
  violet: 'hover:border-violet-500/50',
  slate: 'hover:border-slate-500/50',
};

export const LAYOUT_GRID: Record<'cards-lg' | 'cards-sm' | 'list', string> = {
  'cards-lg': 'grid grid-cols-1 gap-7 md:grid-cols-2 md:gap-8',
  'cards-sm': 'grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3',
  list: 'flex flex-col gap-3.5',
};