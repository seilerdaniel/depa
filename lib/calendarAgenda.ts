'use client';

import type { CardAccentColor, View } from './types';
import {
  readLocalJsonValue,
  writeLocalJsonValue,
  type LocalWriteResult,
} from './localStorageSafe';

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

export type CalendarRecurrenceFrequency =
  | 'none'
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'yearly';

export type CalendarRecurrenceEndType = 'never' | 'until' | 'count';

/** 0 = domingo, 1 = lunes, ..., 6 = sábado (igual que Date#getDay). */
export type CalendarWeekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface CalendarRecurrence {
  freq: CalendarRecurrenceFrequency;
  interval?: number;
  byWeekday?: CalendarWeekday[];
  endType?: CalendarRecurrenceEndType;
  until?: string; // 'YYYY-MM-DD'
  count?: number;
  exceptions?: string[]; // 'YYYY-MM-DD' excluidos de la serie
}

export interface CalendarEventItem {
  id: string;
  title: string;
  date: string; // 'YYYY-MM-DD'
  time?: string; // 'HH:mm'
  endTime?: string; // 'HH:mm'
  allDay?: boolean;
  location?: string;
  description?: string;
  category: CalendarEventCategory;
  notes?: string;
  color: CardAccentColor;
  completed?: boolean;
  createdAt: number;
  updatedAt: number;
  recurrence?: CalendarRecurrence;
  reminders?: number[];
  seriesId?: string;
  occurrenceDate?: string; // 'YYYY-MM-DD'
}

export interface CalendarEventDraft {
  title: string;
  date: string;
  time?: string;
  endTime?: string;
  allDay?: boolean;
  location?: string;
  description?: string;
  notes?: string;
  category: CalendarEventCategory;
  color: CardAccentColor;
  recurrence?: CalendarRecurrence;
  reminders?: number[];
}

export type CalendarEditScope = 'single' | 'series';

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
  originView?: View;
  taskId?: string;
}

export interface CalendarDisplayEntry {
  id: string;
  kind: 'event' | CalendarOverlaySource;
  title: string;
  date: string; // 'YYYY-MM-DD'
  time?: string;
  endTime?: string;
  allDay?: boolean;
  location?: string;
  description?: string;
  notes?: string;
  reminders?: number[];
  subtitle?: string;
  color: CardAccentColor;
  done?: boolean;
  eventRef?: CalendarEventItem;
  seriesId?: string;
  occurrenceDate?: string;
  overlayTaskId?: string;
  overlayOriginView?: View;
}

export const CALENDAR_STORAGE_KEY = 'depa.calendar.events.v1';
export const CALENDAR_OVERLAY_STORAGE_KEY = 'depa.calendar.overlays.v1';
export const CALENDAR_EVENTS_CHANGE_EVENT = 'depa:calendar-events-changed';

export const MAX_RECURRENCE_WINDOW_DAYS = 366;
export const MAX_RECURRENCE_OCCURRENCES = 600;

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

export const CALENDAR_RECURRENCE_LABELS: Record<CalendarRecurrenceFrequency, string> = {
  none: 'No se repite',
  daily: 'Diaria',
  weekly: 'Semanal',
  monthly: 'Mensual',
  yearly: 'Anual',
};

export const CALENDAR_WEEKDAY_OPTIONS: ReadonlyArray<{
  value: CalendarWeekday;
  label: string;
  short: string;
}> = [
  { value: 1, label: 'Lunes', short: 'Lun' },
  { value: 2, label: 'Martes', short: 'Mar' },
  { value: 3, label: 'Miércoles', short: 'Mié' },
  { value: 4, label: 'Jueves', short: 'Jue' },
  { value: 5, label: 'Viernes', short: 'Vie' },
  { value: 6, label: 'Sábado', short: 'Sáb' },
  { value: 0, label: 'Domingo', short: 'Dom' },
];

export const CALENDAR_REMINDER_OPTIONS: ReadonlyArray<{
  minutes: number;
  label: string;
}> = [
  { minutes: 10, label: '10 min antes' },
  { minutes: 30, label: '30 min antes' },
  { minutes: 60, label: '1 hora antes' },
  { minutes: 1440, label: '1 día antes' },
];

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

const VALID_RECURRENCE_FREQS = new Set<CalendarRecurrenceFrequency>([
  'none',
  'daily',
  'weekly',
  'monthly',
  'yearly',
]);

const VALID_RECURRENCE_END_TYPES = new Set<CalendarRecurrenceEndType>([
  'never',
  'until',
  'count',
]);

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function toIsoDateLocal(d: Date = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseIsoDateLocal(iso: string): Date | null {
  if (!DATE_RE.test(iso)) return null;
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

export function diffIsoDays(fromIso: string, toIso: string): number {
  const from = parseIsoDateLocal(fromIso);
  const to = parseIsoDateLocal(toIso);
  if (!from || !to) return 0;
  const fromUtc = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const toUtc = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((toUtc - fromUtc) / 86400000);
}

export function getWeekdayFromIso(iso: string): CalendarWeekday {
  const dt = parseIsoDateLocal(iso);
  return (dt ? dt.getDay() : 0) as CalendarWeekday;
}

export function isRecurringEvent(event: CalendarEventItem | null | undefined): boolean {
  return Boolean(event?.recurrence && event.recurrence.freq !== 'none');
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

/** Devuelve el primer día de cada mes que solapa el rango indicado (máximo 240 meses). */
export function buildMonthAnchorsForRange(startIso: string, endIso: string): string[] {
  const start = parseIsoDateLocal(startIso);
  const end = parseIsoDateLocal(endIso);
  if (!start || !end || endIso < startIso) return [];
  const out: string[] = [];
  const cursor = new Date(start.getFullYear(), start.getMonth(), 1, 12, 0, 0, 0);
  const endMonth = new Date(end.getFullYear(), end.getMonth(), 1, 12, 0, 0, 0);
  let guard = 0;
  while (cursor.getTime() <= endMonth.getTime() && guard < 240) {
    out.push(toIsoDateLocal(cursor));
    cursor.setMonth(cursor.getMonth() + 1);
    guard += 1;
  }
  return out;
}

export function normalizeRecurrence(raw: unknown): CalendarRecurrence | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const rawFreq = typeof obj.freq === 'string' ? obj.freq : '';
  if (!VALID_RECURRENCE_FREQS.has(rawFreq as CalendarRecurrenceFrequency)) return undefined;
  const freq = rawFreq as CalendarRecurrenceFrequency;
  if (freq === 'none') return undefined;

  const rawInterval = Number(obj.interval);
  const interval =
    Number.isFinite(rawInterval) && rawInterval >= 1
      ? Math.min(365, Math.floor(rawInterval))
      : 1;

  let byWeekday: CalendarWeekday[] | undefined;
  if (Array.isArray(obj.byWeekday)) {
    const unique = new Set<CalendarWeekday>();
    for (const value of obj.byWeekday) {
      const n = Number(value);
      if (Number.isInteger(n) && n >= 0 && n <= 6) unique.add(n as CalendarWeekday);
    }
    if (unique.size > 0) {
      byWeekday = Array.from(unique).sort(
        (a, b) => ((a + 6) % 7) - ((b + 6) % 7),
      );
    }
  }

  const rawEndType = typeof obj.endType === 'string' ? obj.endType : '';
  let endType: CalendarRecurrenceEndType = VALID_RECURRENCE_END_TYPES.has(
    rawEndType as CalendarRecurrenceEndType,
  )
    ? (rawEndType as CalendarRecurrenceEndType)
    : 'never';

  const until =
    typeof obj.until === 'string' && parseIsoDateLocal(obj.until.trim())
      ? obj.until.trim()
      : undefined;
  const rawCount = Number(obj.count);
  const count =
    Number.isFinite(rawCount) && rawCount >= 1
      ? Math.min(999, Math.floor(rawCount))
      : undefined;

  if (endType === 'until' && !until) endType = 'never';
  if (endType === 'count' && !count) endType = 'never';

  let exceptions: string[] | undefined;
  if (Array.isArray(obj.exceptions)) {
    const unique = new Set<string>();
    for (const value of obj.exceptions) {
      if (typeof value === 'string' && parseIsoDateLocal(value)) unique.add(value);
    }
    if (unique.size > 0) exceptions = Array.from(unique).sort();
  }

  return {
    freq,
    interval,
    ...(byWeekday ? { byWeekday } : {}),
    endType,
    ...(endType === 'until' && until ? { until } : {}),
    ...(endType === 'count' && count ? { count } : {}),
    ...(exceptions ? { exceptions } : {}),
  };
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

  const allDay = Boolean(obj.allDay);

  const time =
    !allDay &&
    typeof obj.time === 'string' &&
    TIME_RE.test(obj.time.trim())
      ? obj.time.trim()
      : undefined;

  let endTime =
    !allDay &&
    typeof obj.endTime === 'string' &&
    TIME_RE.test(obj.endTime.trim())
      ? obj.endTime.trim()
      : undefined;
  if (!time || (endTime && endTime <= time)) endTime = undefined;

  const cleanText = (value: unknown): string | undefined => {
    if (typeof value !== 'string') return undefined;
    const trimmed = value.trim();
    return trimmed ? trimmed : undefined;
  };

  const notes = cleanText(obj.notes);
  const description = cleanText(obj.description);
  const location = cleanText(obj.location);

  const recurrence = normalizeRecurrence(obj.recurrence);

  let reminders: number[] | undefined;
  if (Array.isArray(obj.reminders)) {
    const unique = new Set<number>();
    for (const value of obj.reminders) {
      const n = Number(value);
      if (Number.isFinite(n) && n >= 0 && n <= 40320) unique.add(Math.floor(n));
    }
    if (unique.size > 0) reminders = Array.from(unique).sort((a, b) => a - b);
  }

  const seriesId = cleanText(obj.seriesId);
  const rawOccurrenceDate = cleanText(obj.occurrenceDate);
  const occurrenceDate =
    rawOccurrenceDate && parseIsoDateLocal(rawOccurrenceDate)
      ? rawOccurrenceDate
      : undefined;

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
    ...(time ? { time } : {}),
    ...(endTime ? { endTime } : {}),
    ...(allDay ? { allDay: true } : {}),
    ...(location ? { location } : {}),
    ...(description ? { description } : {}),
    category,
    ...(notes ? { notes } : {}),
    color,
    completed: Boolean(obj.completed),
    createdAt,
    updatedAt,
    ...(recurrence ? { recurrence } : {}),
    ...(reminders ? { reminders } : {}),
    ...(seriesId ? { seriesId } : {}),
    ...(occurrenceDate ? { occurrenceDate } : {}),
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
  return readLocalJsonValue(
    CALENDAR_STORAGE_KEY,
    'calendar_events',
    (parsed) => normalizeCalendarEventsList(parsed),
    () => [],
    {
      requireArray: true,
      invalidMessage: 'Los eventos del calendario guardados tienen un formato inválido.',
    },
  );
}

export function saveCalendarEvents(events: CalendarEventItem[]): LocalWriteResult {
  return writeLocalJsonValue(
    CALENDAR_STORAGE_KEY,
    'calendar_events',
    normalizeCalendarEventsList(events),
    CALENDAR_EVENTS_CHANGE_EVENT,
  );
}

export function loadCalendarOverlays(): CalendarOverlaySettings {
  return readLocalJsonValue(
    CALENDAR_OVERLAY_STORAGE_KEY,
    'calendar_overlays',
    (parsed) => normalizeOverlaySettings(parsed),
    () => ({ ...DEFAULT_CALENDAR_OVERLAYS }),
  );
}

export function saveCalendarOverlays(
  settings: CalendarOverlaySettings,
): LocalWriteResult {
  return writeLocalJsonValue(
    CALENDAR_OVERLAY_STORAGE_KEY,
    'calendar_overlays',
    normalizeOverlaySettings(settings),
  );
}

function daysInMonth(year: number, month0: number): number {
  return new Date(year, month0 + 1, 0).getDate();
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function isoFromParts(year: number, month0: number, day: number): string {
  return `${year}-${pad2(month0 + 1)}-${pad2(day)}`;
}

/**
 * Expande una serie recurrente dentro de un rango acotado (máximo 366 días).
 * Función pura: no modifica el evento original ni depende de la hora actual.
 */
export function expandRecurringEvent(
  event: CalendarEventItem,
  rangeStartIso: string,
  rangeEndIso: string,
): CalendarEventItem[] {
  if (
    !parseIsoDateLocal(event.date) ||
    !parseIsoDateLocal(rangeStartIso) ||
    !parseIsoDateLocal(rangeEndIso) ||
    rangeEndIso < rangeStartIso
  ) {
    return [];
  }

  const maxEndIso = addDaysIso(rangeStartIso, MAX_RECURRENCE_WINDOW_DAYS - 1);
  const windowEnd = rangeEndIso > maxEndIso ? maxEndIso : rangeEndIso;

  const rule = event.recurrence;
  if (!rule || rule.freq === 'none') {
    return event.date >= rangeStartIso && event.date <= windowEnd ? [event] : [];
  }

  const effectiveStart = rangeStartIso > event.date ? rangeStartIso : event.date;
  if (effectiveStart > windowEnd) return [];

  const until =
    rule.endType === 'until' && rule.until && parseIsoDateLocal(rule.until)
      ? rule.until
      : undefined;
  const effectiveEnd = until && until < windowEnd ? until : windowEnd;
  if (effectiveStart > effectiveEnd) return [];

  const countLimit =
    rule.endType === 'count' && typeof rule.count === 'number' && rule.count > 0
      ? Math.floor(rule.count)
      : undefined;
  const interval =
    typeof rule.interval === 'number' && rule.interval >= 1
      ? Math.floor(rule.interval)
      : 1;
  const exceptions = new Set(
    (rule.exceptions ?? []).filter((dateIso) => Boolean(parseIsoDateLocal(dateIso))),
  );

  const dates: string[] = [];
  const addDate = (dateIso: string) => {
    if (dateIso < effectiveStart || dateIso > effectiveEnd) return;
    dates.push(dateIso);
  };

  if (rule.freq === 'daily') {
    const daysToStart = Math.max(0, diffIsoDays(event.date, effectiveStart));
    const daysToEnd = Math.max(0, diffIsoDays(event.date, effectiveEnd));
    const firstIndex = Math.ceil(daysToStart / interval);
    const lastIndex = Math.floor(daysToEnd / interval);
    for (let n = firstIndex; n <= lastIndex; n += 1) {
      if (countLimit !== undefined && n >= countLimit) break;
      addDate(addDaysIso(event.date, n * interval));
      if (dates.length >= MAX_RECURRENCE_OCCURRENCES) break;
    }
  } else if (rule.freq === 'weekly') {
    const seriesStartWeek = getStartOfWeekMondayIso(event.date);
    const startWeekday = getWeekdayFromIso(event.date);
    const rawWeekdays = (rule.byWeekday ?? [])
      .map(Number)
      .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6) as CalendarWeekday[];
    const uniqueWeekdays = Array.from(new Set(rawWeekdays));
    const weekdays = (uniqueWeekdays.length > 0 ? uniqueWeekdays : [startWeekday]).sort(
      (a, b) => ((a + 6) % 7) - ((b + 6) % 7),
    );
    const maxWeekOffset = Math.floor(diffIsoDays(seriesStartWeek, effectiveEnd) / 7);
    let occurrenceCounter = 0;
    let stopped = false;

    for (let step = 0, guard = 0; guard < 20000; step += 1, guard += 1) {
      const weekOffset = step * interval * 7;
      if (weekOffset > maxWeekOffset * 7 + 6) break;
      const weekStartIso = addDaysIso(seriesStartWeek, weekOffset);
      if (weekStartIso > effectiveEnd) break;

      for (const weekday of weekdays) {
        const dayOffset = (weekday + 6) % 7; // lunes = 0 ... domingo = 6
        const candidate = addDaysIso(weekStartIso, dayOffset);
        if (candidate < event.date) continue;
        if (candidate > effectiveEnd) {
          stopped = true;
          break;
        }
        occurrenceCounter += 1;
        if (countLimit !== undefined && occurrenceCounter > countLimit) {
          stopped = true;
          break;
        }
        addDate(candidate);
        if (dates.length >= MAX_RECURRENCE_OCCURRENCES) {
          stopped = true;
          break;
        }
      }
      if (stopped) break;
    }
  } else if (rule.freq === 'monthly') {
    const startDt = parseIsoDateLocal(event.date);
    const endDt = parseIsoDateLocal(effectiveEnd);
    if (!startDt || !endDt) return [];
    const startYear = startDt.getFullYear();
    const startMonth0 = startDt.getMonth();
    const startDay = startDt.getDate();
    const maxMonthDiff =
      (endDt.getFullYear() - startYear) * 12 + (endDt.getMonth() - startMonth0);
    let occurrenceCounter = 0;

    for (let diff = 0, guard = 0; diff <= maxMonthDiff && guard < 50000; diff += interval, guard += 1) {
      const absoluteMonth = startMonth0 + diff;
      const year = startYear + Math.floor(absoluteMonth / 12);
      const month0 = ((absoluteMonth % 12) + 12) % 12;
      if (startDay > daysInMonth(year, month0)) continue;
      const candidate = isoFromParts(year, month0, startDay);
      if (candidate < event.date) continue;
      if (candidate > effectiveEnd) break;
      occurrenceCounter += 1;
      if (countLimit !== undefined && occurrenceCounter > countLimit) break;
      addDate(candidate);
      if (dates.length >= MAX_RECURRENCE_OCCURRENCES) break;
    }
  } else if (rule.freq === 'yearly') {
    const startDt = parseIsoDateLocal(event.date);
    const endDt = parseIsoDateLocal(effectiveEnd);
    if (!startDt || !endDt) return [];
    const startYear = startDt.getFullYear();
    const startMonth0 = startDt.getMonth();
    const startDay = startDt.getDate();
    let occurrenceCounter = 0;

    for (
      let diff = 0, guard = 0;
      startYear + diff <= endDt.getFullYear() && guard < 5000;
      diff += interval, guard += 1
    ) {
      const year = startYear + diff;
      if (startMonth0 === 1 && startDay === 29 && !isLeapYear(year)) continue;
      const candidate = isoFromParts(year, startMonth0, startDay);
      if (candidate < event.date) continue;
      if (candidate > effectiveEnd) break;
      occurrenceCounter += 1;
      if (countLimit !== undefined && occurrenceCounter > countLimit) break;
      addDate(candidate);
      if (dates.length >= MAX_RECURRENCE_OCCURRENCES) break;
    }
  }

  const seriesId = event.seriesId ?? event.id;
  return dates
    .filter((dateIso) => !exceptions.has(dateIso))
    .map((dateIso) => {
      const recurrenceCopy: CalendarRecurrence = { ...rule };
      if (rule.exceptions) recurrenceCopy.exceptions = [...rule.exceptions];
      return {
        ...event,
        date: dateIso,
        seriesId,
        occurrenceDate: dateIso,
        recurrence: recurrenceCopy,
        ...(event.reminders ? { reminders: [...event.reminders] } : {}),
      };
    });
}

export function expandCalendarEventsForRange(
  events: CalendarEventItem[],
  startIso: string,
  endIso: string,
): CalendarEventItem[] {
  const out: CalendarEventItem[] = [];
  for (const event of events) {
    out.push(...expandRecurringEvent(event, startIso, endIso));
  }
  return out;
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

  for (const ev of expandCalendarEventsForRange(events, startIso, endIso)) {
    const occurrenceDate = ev.occurrenceDate;
    pushEntry(ev.date, {
      id: occurrenceDate ? `event_${ev.id}_${occurrenceDate}` : `event_${ev.id}_${ev.date}`,
      kind: 'event',
      title: ev.title,
      date: ev.date,
      time: ev.time,
      endTime: ev.endTime,
      allDay: Boolean(ev.allDay),
      location: ev.location,
      description: ev.description,
      notes: ev.notes,
      reminders: ev.reminders,
      subtitle:
        ev.description ||
        ev.notes ||
        CALENDAR_CATEGORY_LABELS[ev.category],
      color: ev.color,
      done: Boolean(ev.completed),
      eventRef: ev,
      seriesId: ev.seriesId,
      occurrenceDate,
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
      overlayTaskId: cand.taskId,
      overlayOriginView: cand.originView,
    });
  }

  for (const dateKey of Object.keys(map)) {
    map[dateKey].sort((a, b) => {
      const aAllDay = a.allDay || !a.time;
      const bAllDay = b.allDay || !b.time;
      if (aAllDay !== bAllDay) return aAllDay ? -1 : 1;
      if (a.time && b.time) return a.time.localeCompare(b.time);
      return a.title.localeCompare(b.title, 'es');
    });
  }

  return map;
}

function cleanOptionalText(value: string | undefined): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function buildEventFromDraft(params: {
  draft: CalendarEventDraft;
  now: number;
  base?: CalendarEventItem | null;
  seriesId?: string;
  occurrenceDate?: string;
  id?: string;
}): CalendarEventItem | null {
  const { draft, now, base, seriesId, occurrenceDate, id } = params;
  const cleanDescription = cleanOptionalText(draft.description ?? draft.notes);
  const raw = {
    id: id ?? base?.id ?? `cal_${now}_${Math.random().toString(36).slice(2, 7)}`,
    title: draft.title,
    date: draft.date,
    time: draft.allDay ? undefined : draft.time,
    endTime: draft.allDay ? undefined : draft.endTime,
    allDay: Boolean(draft.allDay),
    location: draft.location,
    description: cleanDescription,
    notes: cleanDescription ?? cleanOptionalText(draft.notes),
    category: draft.category,
    color: draft.color,
    completed: Boolean(base?.completed),
    createdAt: base?.createdAt ?? now,
    updatedAt: now,
    recurrence: draft.recurrence,
    reminders: draft.reminders,
    seriesId,
    occurrenceDate,
  };
  return normalizeCalendarEvent(raw);
}

function withException(
  master: CalendarEventItem,
  occurrenceDate: string,
): CalendarEventItem {
  const rule = master.recurrence;
  if (!rule) return master;
  const exceptions = new Set(rule.exceptions ?? []);
  exceptions.add(occurrenceDate);
  return {
    ...master,
    updatedAt: Date.now(),
    recurrence: {
      ...rule,
      exceptions: Array.from(exceptions).sort(),
    },
  };
}

/**
 * Guarda un alta o edición aplicando el alcance elegido para series recurrentes.
 * - single: en una ocurrencia recurrente crea una excepción + evento independiente.
 * - series: actualiza el evento maestro (y desplaza la serie si se movió la fecha).
 */
export function saveCalendarEventDraft(params: {
  events: CalendarEventItem[];
  draft: CalendarEventDraft;
  editing?: { eventId: string; occurrenceDate?: string } | null;
  scope?: CalendarEditScope;
  now?: number;
}): CalendarEventItem[] {
  const { events, draft, editing, scope = 'single' } = params;
  const now = params.now ?? Date.now();

  if (!editing) {
    const created = buildEventFromDraft({ draft, now });
    return created ? [...events, created] : events;
  }

  const stored = events.find((event) => event.id === editing.eventId) ?? null;
  if (!stored) {
    const created = buildEventFromDraft({ draft, now });
    return created ? [...events, created] : events;
  }

  const occurrenceDate = editing.occurrenceDate;
  const editingRecurringOccurrence = isRecurringEvent(stored) && Boolean(occurrenceDate);

  if (!editingRecurringOccurrence) {
    const draftIsRecurring = Boolean(
      draft.recurrence && draft.recurrence.freq !== 'none',
    );
    const keepSeriesLink =
      !draftIsRecurring && stored.seriesId && stored.occurrenceDate && !isRecurringEvent(stored);
    const updated = buildEventFromDraft({
      draft,
      now,
      base: stored,
      id: stored.id,
      seriesId: keepSeriesLink ? stored.seriesId : undefined,
      occurrenceDate: keepSeriesLink ? stored.occurrenceDate : undefined,
    });
    if (!updated) return events;
    return events.map((event) => (event.id === stored.id ? updated : event));
  }

  const master = stored;
  const originalOccurrenceDate = occurrenceDate as string;
  const masterKey = master.seriesId ?? master.id;

  if (scope === 'series') {
    const deltaDays = diffIsoDays(originalOccurrenceDate, draft.date);
    const nextMasterDate = addDaysIso(master.date, deltaDays);
    const updatedMaster = buildEventFromDraft({
      draft: { ...draft, date: nextMasterDate },
      now,
      base: master,
      id: master.id,
      seriesId: master.seriesId,
      occurrenceDate: undefined,
    });
    if (!updatedMaster) return events;
    const withoutMaster = events.map((event) =>
      event.id === master.id ? updatedMaster : event,
    );
    return withoutMaster;
  }

  const masterWithException: CalendarEventItem = {
    ...withException(master, originalOccurrenceDate),
    updatedAt: now,
  };
  const draftWithoutRecurrence: CalendarEventDraft = {
    ...draft,
    recurrence: undefined,
  };
  const existingOverride = events.find(
    (event) =>
      event.id !== master.id &&
      event.seriesId === masterKey &&
      event.occurrenceDate === originalOccurrenceDate,
  );
  const overrideId =
    existingOverride?.id ?? `cal_${now}_${Math.random().toString(36).slice(2, 7)}`;
  const overrideBase: CalendarEventItem = existingOverride ?? {
    ...master,
    id: overrideId,
    completed: false,
    createdAt: now,
    updatedAt: now,
  };
  const override = buildEventFromDraft({
    draft: draftWithoutRecurrence,
    now,
    base: overrideBase,
    id: overrideId,
    seriesId: masterKey,
    occurrenceDate: originalOccurrenceDate,
  });
  if (!override) return events;
  const next = events.map((event) => {
    if (event.id === master.id) return masterWithException;
    if (existingOverride && event.id === existingOverride.id) return override;
    return event;
  });
  if (!existingOverride) next.push(override);
  return next;
}

export function deleteCalendarEventFromList(params: {
  events: CalendarEventItem[];
  eventId: string;
  occurrenceDate?: string;
  scope?: CalendarEditScope;
  now?: number;
}): CalendarEventItem[] {
  const { events, eventId, occurrenceDate, scope = 'single' } = params;
  const now = params.now ?? Date.now();
  const stored = events.find((event) => event.id === eventId);
  if (!stored) return events;

  if (!isRecurringEvent(stored) || !occurrenceDate) {
    return events.filter((event) => event.id !== stored.id);
  }

  const master = stored;
  const masterKey = master.seriesId ?? master.id;

  if (scope === 'series') {
    return events.filter(
      (event) => event.id !== master.id && event.seriesId !== masterKey,
    );
  }

  const updatedMaster: CalendarEventItem = {
    ...withException(master, occurrenceDate),
    updatedAt: now,
  };
  return events
    .filter(
      (event) =>
        !(
          event.id !== master.id &&
          event.seriesId === masterKey &&
          event.occurrenceDate === occurrenceDate
        ),
    )
    .map((event) => (event.id === master.id ? updatedMaster : event));
}

export function toggleCalendarEventCompleted(params: {
  events: CalendarEventItem[];
  eventId: string;
  occurrenceDate?: string;
  now?: number;
}): CalendarEventItem[] {
  const { events, eventId, occurrenceDate } = params;
  const now = params.now ?? Date.now();
  const stored = events.find((event) => event.id === eventId);
  if (!stored) return events;

  if (!isRecurringEvent(stored) || !occurrenceDate) {
    return events.map((event) =>
      event.id === stored.id
        ? { ...event, completed: !event.completed, updatedAt: now }
        : event,
    );
  }

  const masterKey = stored.seriesId ?? stored.id;
  const existingOverride = events.find(
    (event) =>
      event.id !== stored.id &&
      event.seriesId === masterKey &&
      event.occurrenceDate === occurrenceDate,
  );
  if (existingOverride) {
    return events.map((event) =>
      event.id === existingOverride.id
        ? { ...event, completed: !event.completed, updatedAt: now }
        : event,
    );
  }

  const updatedMaster: CalendarEventItem = {
    ...withException(stored, occurrenceDate),
    updatedAt: now,
  };
  const override: CalendarEventItem = {
    ...stored,
    id: `cal_${now}_${Math.random().toString(36).slice(2, 7)}`,
    date: occurrenceDate,
    seriesId: masterKey,
    occurrenceDate,
    recurrence: undefined,
    completed: !stored.completed,
    createdAt: now,
    updatedAt: now,
  };
  return [
    ...events.map((event) => (event.id === stored.id ? updatedMaster : event)),
    override,
  ];
}
