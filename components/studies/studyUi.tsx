'use client';

import { useEffect } from 'react';
import {
  isStudyDateKey,
  localStudyDateKey,
  STUDY_MODALITY_LABELS,
  STUDY_PROVIDER_LABELS,
} from '@/lib/studyCourses';
import type {
  StudyCourseModality,
  StudyCourseProvider,
  StudyCourseStatus,
} from '@/lib/types';

export type StudiesTab = 'cursos' | 'sesiones' | 'checkpoints' | 'biblioteca';

export const INPUT_CLASS =
  'w-full min-h-[40px] rounded-xl border border-line bg-surface-2/60 px-3 text-sm text-ink placeholder:text-muted outline-none transition-colors focus:border-accent focus:ring-4 focus:ring-accent/20';
export const TEXTAREA_CLASS = `${INPUT_CLASS} min-h-[92px] resize-y py-2`;
export const LABEL_CLASS =
  'mb-1 block text-[0.68rem] font-bold uppercase tracking-wider text-muted';
export const PRIMARY_BUTTON =
  'inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-accent px-3.5 text-xs font-bold text-accent-on shadow-sm transition-all hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40';
export const SECONDARY_BUTTON =
  'inline-flex min-h-[36px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink transition-colors hover:border-line-strong hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40';
export const GHOST_BUTTON =
  'inline-flex min-h-[32px] cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 text-[0.68rem] font-bold text-muted transition-colors hover:bg-surface-2 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40';

export const COURSE_STATUS_STYLES: Record<StudyCourseStatus, string> = {
  active: 'border-accent/30 bg-accent/10 text-accent-ink',
  paused: 'border-medium/30 bg-medium/10 text-medium',
  completed: 'border-low/30 bg-low/10 text-low',
  pending: 'border-line bg-surface-2 text-muted',
};

export const PROVIDER_STYLES: Record<StudyCourseProvider, string> = {
  codigofacilito: 'border-high/30 bg-high/10 text-high',
  lectura: 'border-accent/30 bg-accent/10 text-accent-ink',
  musica: 'border-medium/30 bg-medium/10 text-medium',
  otro: 'border-line bg-surface-2 text-muted',
};

export const MODALITY_STYLES: Record<StudyCourseModality, string> = {
  live_max: 'border-urgent/30 bg-urgent/10 text-urgent',
  recorded: 'border-line bg-surface-2 text-muted',
  practice: 'border-low/30 bg-low/10 text-low',
};

const DATE_SHORT_FORMAT = new Intl.DateTimeFormat('es-AR', {
  day: '2-digit',
  month: 'short',
  year: '2-digit',
});

export function stampId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function formatDateKey(key: string): string {
  if (!isStudyDateKey(key)) return key;
  const [year, month, day] = key.split('-').map(Number);
  const date = new Date(year, month - 1, day, 12, 0, 0, 0);
  if (Number.isNaN(date.getTime())) return key;
  return DATE_SHORT_FORMAT.format(date).replace('.', '');
}

export function timestampToDateLabel(timestamp: number): string {
  if (!Number.isFinite(timestamp) || timestamp <= 0) return '—';
  return formatDateKey(localStudyDateKey(new Date(timestamp)));
}

export function parseCheckpointLines(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export function useEscapeClose(onClose: () => void, enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, enabled]);
}

export function ProviderBadge({ provider }: { provider: StudyCourseProvider }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[0.62rem] font-bold ${PROVIDER_STYLES[provider]}`}
    >
      {STUDY_PROVIDER_LABELS[provider]}
    </span>
  );
}

export function ModalityBadge({ modality }: { modality: StudyCourseModality }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[0.62rem] font-semibold ${MODALITY_STYLES[modality]}`}
    >
      {STUDY_MODALITY_LABELS[modality]}
    </span>
  );
}
