import type { CardAccentColor } from '@/lib/types';

export interface CalendarColorStyle {
  value: CardAccentColor;
  label: string;
  dot: string;
  chip: string;
  block: string;
  soft: string;
}

export const CALENDAR_COLOR_STYLES: Record<CardAccentColor, CalendarColorStyle> = {
  indigo: {
    value: 'indigo',
    label: 'Índigo',
    dot: 'bg-indigo-500',
    chip: 'border-indigo-500/35 bg-indigo-500/12 text-indigo-900 dark:text-indigo-100',
    block: 'border-indigo-500/60 bg-indigo-500/20 text-indigo-950 dark:text-indigo-50 hover:bg-indigo-500/30',
    soft: 'border-indigo-500/35 bg-indigo-500/10 text-indigo-900 dark:text-indigo-100',
  },
  emerald: {
    value: 'emerald',
    label: 'Esmeralda',
    dot: 'bg-emerald-500',
    chip: 'border-emerald-500/35 bg-emerald-500/12 text-emerald-900 dark:text-emerald-100',
    block: 'border-emerald-500/60 bg-emerald-500/20 text-emerald-950 dark:text-emerald-50 hover:bg-emerald-500/30',
    soft: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-900 dark:text-emerald-100',
  },
  amber: {
    value: 'amber',
    label: 'Ámbar',
    dot: 'bg-amber-500',
    chip: 'border-amber-500/40 bg-amber-500/15 text-amber-950 dark:text-amber-100',
    block: 'border-amber-500/60 bg-amber-500/20 text-amber-950 dark:text-amber-50 hover:bg-amber-500/30',
    soft: 'border-amber-500/40 bg-amber-500/10 text-amber-950 dark:text-amber-100',
  },
  rose: {
    value: 'rose',
    label: 'Coral',
    dot: 'bg-rose-500',
    chip: 'border-rose-500/35 bg-rose-500/12 text-rose-900 dark:text-rose-100',
    block: 'border-rose-500/60 bg-rose-500/20 text-rose-950 dark:text-rose-50 hover:bg-rose-500/30',
    soft: 'border-rose-500/35 bg-rose-500/10 text-rose-900 dark:text-rose-100',
  },
  sky: {
    value: 'sky',
    label: 'Cielo',
    dot: 'bg-sky-500',
    chip: 'border-sky-500/35 bg-sky-500/12 text-sky-900 dark:text-sky-100',
    block: 'border-sky-500/60 bg-sky-500/20 text-sky-950 dark:text-sky-50 hover:bg-sky-500/30',
    soft: 'border-sky-500/35 bg-sky-500/10 text-sky-900 dark:text-sky-100',
  },
  violet: {
    value: 'violet',
    label: 'Violeta',
    dot: 'bg-violet-500',
    chip: 'border-violet-500/35 bg-violet-500/12 text-violet-900 dark:text-violet-100',
    block: 'border-violet-500/60 bg-violet-500/20 text-violet-950 dark:text-violet-50 hover:bg-violet-500/30',
    soft: 'border-violet-500/35 bg-violet-500/10 text-violet-900 dark:text-violet-100',
  },
  slate: {
    value: 'slate',
    label: 'Neutro',
    dot: 'bg-slate-500',
    chip: 'border-slate-400/40 bg-slate-500/12 text-slate-800 dark:text-slate-100',
    block: 'border-slate-500/60 bg-slate-500/20 text-slate-900 dark:text-slate-50 hover:bg-slate-500/30',
    soft: 'border-slate-400/40 bg-slate-500/10 text-slate-800 dark:text-slate-100',
  },
  accent: {
    value: 'accent',
    label: 'Acento',
    dot: 'bg-accent',
    chip: 'border-accent/40 bg-accent-soft text-accent-ink',
    block: 'border-accent/60 bg-accent-soft text-accent-ink hover:brightness-95',
    soft: 'border-accent/35 bg-accent-soft text-accent-ink',
  },
  high: {
    value: 'high',
    label: 'Prioridad alta',
    dot: 'bg-high',
    chip: 'border-high/40 bg-high-soft text-high',
    block: 'border-high/60 bg-high-soft text-high hover:brightness-95',
    soft: 'border-high/35 bg-high-soft text-high',
  },
  medium: {
    value: 'medium',
    label: 'Prioridad media',
    dot: 'bg-medium',
    chip: 'border-medium/40 bg-medium-soft text-medium',
    block: 'border-medium/60 bg-medium-soft text-medium hover:brightness-95',
    soft: 'border-medium/35 bg-medium-soft text-medium',
  },
  low: {
    value: 'low',
    label: 'Prioridad baja',
    dot: 'bg-low',
    chip: 'border-low/40 bg-low-soft text-low',
    block: 'border-low/60 bg-low-soft text-low hover:brightness-95',
    soft: 'border-low/35 bg-low-soft text-low',
  },
  urgent: {
    value: 'urgent',
    label: 'Urgente',
    dot: 'bg-urgent',
    chip: 'border-urgent/40 bg-urgent-soft text-urgent',
    block: 'border-urgent/60 bg-urgent-soft text-urgent hover:brightness-95',
    soft: 'border-urgent/35 bg-urgent-soft text-urgent',
  },
  neutral: {
    value: 'neutral',
    label: 'Neutro',
    dot: 'bg-slate-400',
    chip: 'border-line-strong bg-surface-2 text-ink',
    block: 'border-line-strong bg-surface-2 text-ink hover:bg-surface-3',
    soft: 'border-line bg-surface-2 text-ink',
  },
};

export const CALENDAR_COLOR_ORDER: CardAccentColor[] = [
  'indigo',
  'emerald',
  'amber',
  'rose',
  'sky',
  'violet',
  'slate',
];
