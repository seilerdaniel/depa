'use client';

import type { CardAccentColor } from './types';

export type CalendarEventCategory =
  | 'personal'
  | 'trabajo'
  | 'tramite'
  | 'salud'
  | 'hogar'
  | 'otro';

export type CalendarOverlaySource =
  | 'tasks'
  | 'recurring'
  | 'cards'
  | 'maintenance';

export interface CalendarEventItem {
  id: string;
  title: string;
  date: string; // 'YYYY-MM-DD'
  time?: string; // 'HH:mm'
  endTime?: string; // 'HH:mm'
  category: CalendarEventCategory;
  notes?: string;
  color: CardAccentColor;
  completed?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface CalendarOverlaySettings {
  tasks: boolean;
  recurring: boolean;
  cards: boolean;
  maintenance: boolean;
}

export interface CalendarOverlayCandidate {
  id: string;
  source: CalendarOverlaySource;
  title: string;
  date: string; // 'YYYY-MM-DD'
  subtitle?: string;
  done?: boolean;
}

export interface CalendarDisplayEntry {
  id: string;
  kind: 'event' | CalendarOverlaySource;
  title: string;
  date: string; // 'YYYY-MM-DD'
  time?: string;
  subtitle?: string;
  color: CardAccentColor;
  done?: boolean;
  eventRef?: CalendarEventItem;
}

export const CALENDAR_STORAGE_KEY = 'depa.calendar.events.v1';
export const CALENDAR_OVERLAY_STORAGE_KEY = 'depa.calendar.overlays.v1';
export const CALENDAR_EVENTS_CHANGE_EVENT = 'depa:calendar-events-changed';

export const DEFAULT_CALENDAR_OVERLAYS: CalendarOverlaySettings = {
  tasks: true,
  recurring: true,
  cards: true,
  maintenance: true,
};

export const CALENDAR_CATEGORY_LABELS: Record<CalendarEventCategory, string> = {
  personal: 'Personal',
  trabajo: 'Trabajo',
  tramite: 'Trámite',
  salud: 'Salud',
  hogar: 'Hogar',
  otro: 'Otro',
};

export const CALENDAR_OVERLAY_LABELS: Record<CalendarOverlaySource, string> = {
  tasks: 'Tareas',
  recurring: 'Servicios fijos',
  cards: 'Tarjetas',
  maintenance: 'Mantenimiento',
};

const VALID_CATEGORIES = new Set<CalendarEventCategory>([
  'personal',
  'trabajo',
  'tramite',
  'salud',
  'hogar',
  'otro',
]);

const VALID_COLORS = new Set<CardAccentColor>([
  'indigo',
  'emerald',
  'amber',
  'rose',
  'sky',
  'violet',
  'slate',
]);

export function toIsoDateLocal(d: Date = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseIsoDateLocal(iso: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
  if (
    dt.getFullYear() !== y ||
    dt.getMonth() !== (m || 1) - 1 ||
    dt.getDate() !== (d || 1)
  ) {
    return null;
  }
  return dt;
}

export function addDaysIso(iso: string, deltaDays: number): string {
  const base = parseIsoDateLocal(iso) ?? new Date();
  base.setDate(base.getDate() + deltaDays);
  return toIsoDateLocal(base);
}

export function addMonthsIso(iso: string, deltaMonths: number): string {
  const base = parseIsoDateLocal(iso) ?? new Date();
  const targetMonth = base.getMonth() + deltaMonths;
  const targetYear = base.getFullYear() + Math.floor(targetMonth / 12);
  const normalizedMonth = ((targetMonth % 12) + 12) % 12;
  const maxDay = new Date(targetYear, normalizedMonth + 1, 0).getDate();
  const clampedDay = Math.min(base.getDate(), maxDay);
  return toIsoDateLocal(new Date(targetYear, normalizedMonth, clampedDay, 12, 0, 0, 0));
}

export function getStartOfWeekMondayIso(iso: string): string {
  const dt = parseIsoDateLocal(iso) ?? new Date();
  const day = dt.getDay(); // 0=dom ... 1=lun
  const diffFromMonday = day === 0 ? -6 : 1 - day;
  dt.setDate(dt.getDate() + diffFromMonday);
  return toIsoDateLocal(dt);
}

export function formatDayShortAr(iso: string): string {
  const dt = parseIsoDateLocal(iso);
  if (!dt) return iso;
  return dt.toLocaleDateString('es-AR', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  });
}

export function formatMonthYearAr(iso: string): string {
  const dt = parseIsoDateLocal(iso) ?? new Date();
  return dt.toLocaleDateString('es-AR', {
    month: 'long',
    year: 'numeric',
  });
}

export function formatFullDateAr(iso: string): string {
  const dt = parseIsoDateLocal(iso);
  if (!dt) return iso;
  return dt.toLocaleDateString('es-AR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function buildMonthGridIso(anchorIso: string): Array<{
  date: string;
  inCurrentMonth: boolean;
}> {
  const dt = parseIsoDateLocal(anchorIso) ?? new Date();
  const year = dt.getFullYear();
  const month = dt.getMonth();
  const firstOfMonthIso = toIsoDateLocal(new Date(year, month, 1, 12, 0, 0, 0));
  const gridStartIso = getStartOfWeekMondayIso(firstOfMonthIso);
  const gridStart = parseIsoDateLocal(gridStartIso) ?? new Date(year, month, 1, 12, 0, 0, 0);

  const cells: Array<{ date: string; inCurrentMonth: boolean }> = [];
  for (let i = 0; i < 42; i++) {
    const cellDate = new Date(gridStart);
    cellDate.setDate(gridStart.getDate() + i);
    const cellIso = toIsoDateLocal(cellDate);
    cells.push({
      date: cellIso,
      inCurrentMonth: cellDate.getFullYear() === year && cellDate.getMonth() === month,
    });
  }
  return cells;
}

export function buildWeekDaysIso(anchorIso: string): string[] {
  const startIso = getStartOfWeekMondayIso(anchorIso);
  return Array.from({ length: 7 }, (_, idx) => addDaysIso(startIso, idx));
}

export function normalizeCalendarEvent(raw: unknown): CalendarEventItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const title = typeof obj.title === 'string' ? obj.title.trim() : '';
  const dateStr = typeof obj.date === 'string' ? obj.date.trim() : '';
  if (!title || !parseIsoDateLocal(dateStr)) return null;

  const rawCategory = typeof obj.category === 'string' ? obj.category : 'personal';
  const category: CalendarEventCategory = VALID_CATEGORIES.has(
    rawCategory as CalendarEventCategory,
  )
    ? (rawCategory as CalendarEventCategory)
    : 'personal';

  const rawColor = typeof obj.color === 'string' ? obj.color : 'indigo';
  const color: CardAccentColor = VALID_COLORS.has(rawColor as CardAccentColor)
    ? (rawColor as CardAccentColor)
    : 'indigo';

  const time =
    typeof obj.time === 'string' && /^\d{2}:\d{2}$/.test(obj.time.trim())
      ? obj.time.trim()
      : undefined;

  const endTime =
    typeof obj.endTime === 'string' && /^\d{2}:\d{2}$/.test(obj.endTime.trim())
      ? obj.endTime.trim()
      : undefined;

  const notes = typeof obj.notes === 'string' ? obj.notes.trim() : undefined;
  const now = Date.now();
  const createdAt =
    typeof obj.createdAt === 'number' && Number.isFinite(obj.createdAt)
      ? obj.createdAt
      : now;
  const updatedAt =
    typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt)
      ? obj.updatedAt
      : createdAt;

  return {
    id:
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id.trim()
        : `cal_${createdAt}_${Math.random().toString(36).slice(2, 7)}`,
    title,
    date: dateStr,
    time,
    endTime,
    category,
    notes: notes || undefined,
    color,
    completed: Boolean(obj.completed),
    createdAt,
    updatedAt,
  };
}

export function normalizeCalendarEventsList(raw: unknown): CalendarEventItem[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: CalendarEventItem[] = [];
  for (const item of raw) {
    const norm = normalizeCalendarEvent(item);
    if (!norm || seen.has(norm.id)) continue;
    seen.add(norm.id);
    out.push(norm);
  }
  return out;
}

export function normalizeOverlaySettings(raw: unknown): CalendarOverlaySettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_CALENDAR_OVERLAYS };
  }
  const obj = raw as Record<string, unknown>;
  return {
    tasks: typeof obj.tasks === 'boolean' ? obj.tasks : DEFAULT_CALENDAR_OVERLAYS.tasks,
    recurring:
      typeof obj.recurring === 'boolean'
        ? obj.recurring
        : DEFAULT_CALENDAR_OVERLAYS.recurring,
    cards: typeof obj.cards === 'boolean' ? obj.cards : DEFAULT_CALENDAR_OVERLAYS.cards,
    maintenance:
      typeof obj.maintenance === 'boolean'
        ? obj.maintenance
        : DEFAULT_CALENDAR_OVERLAYS.maintenance,
  };
}

export function loadCalendarEvents(): CalendarEventItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CALENDAR_STORAGE_KEY);
    if (!raw) return [];
    return normalizeCalendarEventsList(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveCalendarEvents(events: CalendarEventItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      CALENDAR_STORAGE_KEY,
      JSON.stringify(normalizeCalendarEventsList(events)),
    );
    window.dispatchEvent(new Event(CALENDAR_EVENTS_CHANGE_EVENT));
  } catch {
    // Ignorar errores de cuota/almacenamiento en entorno local
  }
}

export function loadCalendarOverlays(): CalendarOverlaySettings {
  if (typeof window === 'undefined') return { ...DEFAULT_CALENDAR_OVERLAYS };
  try {
    const raw = window.localStorage.getItem(CALENDAR_OVERLAY_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CALENDAR_OVERLAYS };
    return normalizeOverlaySettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_CALENDAR_OVERLAYS };
  }
}

export function saveCalendarOverlays(settings: CalendarOverlaySettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      CALENDAR_OVERLAY_STORAGE_KEY,
      JSON.stringify(normalizeOverlaySettings(settings)),
    );
  } catch {
    // Ignorar errores de cuota/almacenamiento en entorno local
  }
}

const OVERLAY_COLOR_MAP: Record<CalendarOverlaySource, CardAccentColor> = {
  tasks: 'sky',
  recurring: 'amber',
  cards: 'rose',
  maintenance: 'emerald',
};

export function buildCalendarEntriesForRange(params: {
  startIso: string;
  endIso: string;
  events: CalendarEventItem[];
  overlays: CalendarOverlaySettings;
  candidates?: CalendarOverlayCandidate[];
}): Record<string, CalendarDisplayEntry[]> {
  const { startIso, endIso, events, overlays, candidates = [] } = params;
  const map: Record<string, CalendarDisplayEntry[]> = {};

  const pushEntry = (date: string, entry: CalendarDisplayEntry) => {
    if (date < startIso || date > endIso) return;
    if (!map[date]) map[date] = [];
    map[date].push(entry);
  };

  for (const ev of events) {
    if (!parseIsoDateLocal(ev.date)) continue;
    pushEntry(ev.date, {
      id: ev.id,
      kind: 'event',
      title: ev.title,
      date: ev.date,
      time: ev.time,
      subtitle: ev.notes || CALENDAR_CATEGORY_LABELS[ev.category],
      color: ev.color,
      done: Boolean(ev.completed),
      eventRef: ev,
    });
  }

  for (const cand of candidates) {
    if (!parseIsoDateLocal(cand.date)) continue;
    if (!overlays[cand.source]) continue;
    pushEntry(cand.date, {
      id: `overlay_${cand.source}_${cand.id}_${cand.date}`,
      kind: cand.source,
      title: cand.title,
      date: cand.date,
      subtitle: cand.subtitle || CALENDAR_OVERLAY_LABELS[cand.source],
      color: OVERLAY_COLOR_MAP[cand.source],
      done: Boolean(cand.done),
    });
  }

  for (const dateKey of Object.keys(map)) {
    map[dateKey].sort((a, b) => {
      if (a.time && b.time) return a.time.localeCompare(b.time);
      if (a.time && !b.time) return -1;
      if (!a.time && b.time) return 1;
      return a.title.localeCompare(b.title, 'es');
    });
  }

  return map;
}