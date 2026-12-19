import type {
  CardAccentColor,
  HabitCompletionEntry,
  HabitCompletionMode,
  HabitItem,
  HabitSkipReason,
  HabitStats,
  HabitWindowOfDay,
} from './types';
import { createId, normalizeLabel } from './utils';

export const HABIT_STARTER_STORAGE_KEY = 'depa.habits.starter.v1';

export type HabitStarterStatus = 'seeded' | 'dismissed';

export const HABIT_WINDOW_OPTIONS: {
  id: HabitWindowOfDay;
  label: string;
  hint: string;
}[] = [
  { id: 'morning', label: 'Mañana', hint: 'Antes del mediodía' },
  { id: 'afternoon', label: 'Tarde', hint: 'De 12:00 a 18:59' },
  { id: 'evening', label: 'Noche', hint: 'Desde las 19:00' },
  { id: 'anytime', label: 'Cualquier momento', hint: 'Sin franja fija' },
];

export const HABIT_SKIP_REASON_OPTIONS: { id: HabitSkipReason; label: string }[] = [
  { id: 'time', label: 'Falta de tiempo' },
  { id: 'fatigue', label: 'Cansancio' },
  { id: 'friction', label: 'Fricción / arranque' },
  { id: 'priority', label: 'Otra prioridad' },
  { id: 'other', label: 'Otro motivo' },
];

export const HABIT_COMPLETION_MODE_LABELS: Record<HabitCompletionMode, string> = {
  full: 'Cumplido',
  minimum: 'Mínimo viable',
  skipped: 'Omitido',
};

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

const HABIT_COLORS: CardAccentColor[] = [
  'accent',
  'high',
  'medium',
  'low',
  'urgent',
  'neutral',
  'indigo',
  'emerald',
  'amber',
  'rose',
  'sky',
  'violet',
  'slate',
];

const HABIT_COLOR_SET = new Set<string>(HABIT_COLORS);
const HABIT_WINDOW_SET = new Set<string>(['morning', 'afternoon', 'evening', 'anytime']);
const HABIT_SKIP_REASON_SET = new Set<string>([
  'time',
  'fatigue',
  'friction',
  'priority',
  'other',
]);

export function toHabitDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addHabitDays(base: Date, deltaDays: number): Date {
  const copy = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  copy.setDate(copy.getDate() + deltaDays);
  return copy;
}

export function isValidHabitDateKey(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_KEY_RE.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
}

export function getHabitCreatedDateKey(habit: HabitItem): string {
  const createdAt =
    typeof habit.createdAt === 'number' && Number.isFinite(habit.createdAt)
      ? habit.createdAt
      : Date.now();
  return toHabitDateKey(new Date(createdAt));
}

export function getHabitWindowForHour(hour: number): Exclude<HabitWindowOfDay, 'anytime'> {
  if (hour < 12) return 'morning';
  if (hour < 19) return 'afternoon';
  return 'evening';
}

export function getHabitWindowLabel(windowOfDay?: HabitWindowOfDay): string {
  return (
    HABIT_WINDOW_OPTIONS.find((option) => option.id === (windowOfDay ?? 'anytime'))?.label ??
    'Cualquier momento'
  );
}

export function matchesHabitWindow(
  habit: HabitItem,
  window: HabitWindowOfDay,
): boolean {
  const habitWindow = habit.windowOfDay ?? 'anytime';
  return habitWindow === 'anytime' || habitWindow === window;
}

export function isHabitScheduledOnDate(habit: HabitItem, date: Date): boolean {
  if (habit.frequencyMode === 'weekly_days') {
    if (habit.daysOfWeek.length === 0) return true;
    return habit.daysOfWeek.includes(date.getDay());
  }
  return true;
}

export function isHabitPausedOnDate(habit: HabitItem, dateKey: string): boolean {
  if (!isValidHabitDateKey(habit.pausedUntil)) return false;
  if (!isValidHabitDateKey(dateKey)) return false;
  const until = habit.pausedUntil;
  if (isValidHabitDateKey(habit.pausedFrom)) {
    return dateKey >= habit.pausedFrom && dateKey <= until;
  }
  return dateKey <= until;
}

export function isHabitPausedToday(habit: HabitItem, today: Date = new Date()): boolean {
  return isHabitPausedOnDate(habit, toHabitDateKey(today));
}

export function getHabitDayMode(habit: HabitItem, dateKey: string): HabitCompletionMode | null {
  const entry = habit.completionLog?.[dateKey];
  if (entry) {
    if (entry.mode === 'skipped') return 'skipped';
    if (entry.mode === 'full' || entry.mode === 'minimum') return entry.mode;
  }
  return habit.completedDates.includes(dateKey) ? 'full' : null;
}

export function getHabitSkipReason(
  habit: HabitItem,
  dateKey: string,
): HabitSkipReason | null {
  const entry = habit.completionLog?.[dateKey];
  if (!entry || entry.mode !== 'skipped') return null;
  return HABIT_SKIP_REASON_SET.has(entry.skipReason ?? '')
    ? (entry.skipReason as HabitSkipReason)
    : 'other';
}

export function formatHabitSkipReason(reason?: HabitSkipReason | null): string {
  return (
    HABIT_SKIP_REASON_OPTIONS.find((option) => option.id === (reason ?? 'other'))?.label ??
    'Otro motivo'
  );
}

export function formatHabitMinTarget(habit: HabitItem): string {
  if (!habit.minTarget || !Number.isFinite(habit.minTarget)) return '';
  return `${habit.minTarget} ${habit.minUnit || 'min'}`;
}

export function formatHabitShortDate(dateKey: string): string {
  if (!isValidHabitDateKey(dateKey)) return dateKey;
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('es-AR', {
    day: '2-digit',
    month: 'short',
  });
}

function normalizeCompletionLog(raw: unknown): Record<string, HabitCompletionEntry> {
  if (!raw || typeof raw !== 'object') return {};
  const result: Record<string, HabitCompletionEntry> = {};
  for (const [dateKey, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!isValidHabitDateKey(dateKey) || !value || typeof value !== 'object') continue;
    const entry = value as Record<string, unknown>;
    if (entry.mode !== 'full' && entry.mode !== 'minimum' && entry.mode !== 'skipped') {
      continue;
    }
    const normalized: HabitCompletionEntry = { mode: entry.mode };
    if (entry.mode === 'skipped') {
      normalized.skipReason =
        typeof entry.skipReason === 'string' && HABIT_SKIP_REASON_SET.has(entry.skipReason)
          ? (entry.skipReason as HabitSkipReason)
          : 'other';
    }
    if (typeof entry.updatedAt === 'number' && Number.isFinite(entry.updatedAt)) {
      normalized.updatedAt = entry.updatedAt;
    }
    result[dateKey] = normalized;
  }
  return result;
}

export function normalizeHabitItem(raw: unknown, fallbackNow = Date.now()): HabitItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  const name = normalizeLabel(value.name, 80);
  if (!name) return null;

  const frequencyMode =
    value.frequencyMode === 'weekly_days' || value.frequencyMode === 'weekly_target'
      ? value.frequencyMode
      : 'daily';

  const daysOfWeek = Array.isArray(value.daysOfWeek)
    ? Array.from(
        new Set(
          value.daysOfWeek
            .map((day) => Number(day))
            .filter((day) => Number.isInteger(day) && day >= 0 && day <= 6),
        ),
      )
    : [1, 2, 3, 4, 5];
  const safeDaysOfWeek = daysOfWeek.length > 0 ? daysOfWeek : [1, 2, 3, 4, 5];

  const weeklyTargetRaw = Number(value.weeklyTarget);
  const weeklyTarget = Number.isFinite(weeklyTargetRaw)
    ? Math.max(1, Math.min(7, Math.round(weeklyTargetRaw)))
    : 3;

  const createdAt =
    typeof value.createdAt === 'number' && Number.isFinite(value.createdAt)
      ? value.createdAt
      : fallbackNow;
  const updatedAt =
    typeof value.updatedAt === 'number' && Number.isFinite(value.updatedAt)
      ? value.updatedAt
      : createdAt;

  const completionLog = normalizeCompletionLog(value.completionLog);
  const effectiveDates = new Set<string>();
  if (Array.isArray(value.completedDates)) {
    for (const dateKey of value.completedDates) {
      if (isValidHabitDateKey(dateKey)) effectiveDates.add(dateKey);
    }
  }
  for (const [dateKey, entry] of Object.entries(completionLog)) {
    if (entry.mode === 'skipped') effectiveDates.delete(dateKey);
    else effectiveDates.add(dateKey);
  }

  const minTargetRaw = Number(value.minTarget);
  const minTarget =
    Number.isFinite(minTargetRaw) && minTargetRaw > 0
      ? Math.max(0.5, Math.round(minTargetRaw * 10) / 10)
      : undefined;
  const minUnit = normalizeLabel(value.minUnit, 24) || undefined;
  const windowOfDay =
    typeof value.windowOfDay === 'string' && HABIT_WINDOW_SET.has(value.windowOfDay)
      ? (value.windowOfDay as HabitWindowOfDay)
      : 'anytime';
  const anchorHint = normalizeLabel(value.anchorHint, 140) || undefined;
  const transitionNote = normalizeLabel(value.transitionNote, 180) || undefined;
  const pausedUntil = isValidHabitDateKey(value.pausedUntil)
    ? value.pausedUntil
    : undefined;
  const pausedFrom = isValidHabitDateKey(value.pausedFrom)
    ? value.pausedFrom
    : pausedUntil
      ? pausedUntil >= toHabitDateKey(new Date(fallbackNow))
        ? toHabitDateKey(new Date(fallbackNow))
        : pausedUntil
      : undefined;

  const color =
    typeof value.color === 'string' && HABIT_COLOR_SET.has(value.color)
      ? (value.color as CardAccentColor)
      : 'accent';

  return {
    id:
      typeof value.id === 'string' && value.id.trim()
        ? value.id
        : createId(),
    name,
    description: normalizeLabel(value.description, 200),
    color,
    frequencyMode,
    daysOfWeek: safeDaysOfWeek,
    weeklyTarget,
    completedDates: [...effectiveDates].sort(),
    completionLog,
    minTarget,
    minUnit,
    windowOfDay,
    anchorHint,
    pausedUntil,
    pausedFrom,
    transitionNote,
    archived: Boolean(value.archived),
    createdAt,
    updatedAt,
  };
}

export function normalizeHabits(raw: unknown, fallbackNow = Date.now()): HabitItem[] {
  if (!Array.isArray(raw)) return [];
  const seenIds = new Set<string>();
  const result: HabitItem[] = [];
  for (const entry of raw) {
    const normalized = normalizeHabitItem(entry, fallbackNow);
    if (!normalized) continue;
    if (seenIds.has(normalized.id)) continue;
    seenIds.add(normalized.id);
    result.push(normalized);
  }
  return result;
}

export function createHabitItem(
  input: Partial<HabitItem> & { name: string },
  now = Date.now(),
): HabitItem {
  const candidate = {
    ...input,
    id: input.id ?? createId(),
    name: normalizeLabel(input.name, 80) || 'Nuevo hábito',
    createdAt: now,
    updatedAt: now,
    completedDates: input.completedDates ?? [],
    archived: Boolean(input.archived),
  };
  const normalized = normalizeHabitItem(candidate, now);
  if (normalized) return normalized;
  return {
    id: candidate.id,
    name: candidate.name,
    description: '',
    color: 'accent',
    frequencyMode: 'daily',
    daysOfWeek: [1, 2, 3, 4, 5],
    weeklyTarget: 3,
    completedDates: [],
    completionLog: {},
    windowOfDay: 'anytime',
    archived: false,
    createdAt: now,
    updatedAt: now,
  };
}

export function applyHabitCompletion(
  habit: HabitItem,
  dateKey: string,
  mode: HabitCompletionMode | null,
  skipReason?: HabitSkipReason,
  now = Date.now(),
): HabitItem {
  const nextLog: Record<string, HabitCompletionEntry> = {
    ...(habit.completionLog ?? {}),
  };
  const nextDates = new Set(habit.completedDates);

  if (mode === null) {
    delete nextLog[dateKey];
    nextDates.delete(dateKey);
  } else if (mode === 'skipped') {
    nextLog[dateKey] = {
      mode: 'skipped',
      skipReason: skipReason ?? 'other',
      updatedAt: now,
    };
    nextDates.delete(dateKey);
  } else {
    nextLog[dateKey] = { mode, updatedAt: now };
    nextDates.add(dateKey);
  }

  return {
    ...habit,
    completedDates: [...nextDates].sort(),
    completionLog: nextLog,
    updatedAt: now,
  };
}

export function toggleHabitDay(
  habit: HabitItem,
  dateKey: string,
  now = Date.now(),
): HabitItem {
  const current = getHabitDayMode(habit, dateKey);
  if (current === 'full' || current === 'minimum') {
    return applyHabitCompletion(habit, dateKey, null, undefined, now);
  }
  return applyHabitCompletion(habit, dateKey, 'full', undefined, now);
}

interface AdherenceWindow {
  rate: number;
  floorRate: number;
  minimumCount: number;
  fullCount: number;
}

function computeAdherenceWindow(
  habit: HabitItem,
  today: Date,
  days: number,
): AdherenceWindow {
  const todayKey = toHabitDateKey(today);
  const createdKey = getHabitCreatedDateKey(habit);
  let done = 0;
  let minimumCount = 0;
  let fullCount = 0;
  let expected = 0;
  let eligibleDays = 0;

  for (let i = days - 1; i >= 0; i--) {
    const date = addHabitDays(today, -i);
    const key = toHabitDateKey(date);
    if (key < createdKey || key > todayKey) continue;
    if (isHabitPausedOnDate(habit, key)) continue;

    const scheduled = isHabitScheduledOnDate(habit, date);
    if (scheduled) {
      expected += 1;
      eligibleDays += 1;
    }

    const mode = getHabitDayMode(habit, key);
    if (mode === 'full' || mode === 'minimum') {
      done += 1;
      if (mode === 'minimum') minimumCount += 1;
      else fullCount += 1;
    }
  }

  const denominator =
    habit.frequencyMode === 'weekly_target'
      ? Math.max(1, Math.round((habit.weeklyTarget / 7) * Math.max(1, eligibleDays)))
      : Math.max(1, expected);
  const rate = Math.min(100, Math.round((done / denominator) * 100));
  const floorRate = Math.min(
    rate,
    Math.round((minimumCount / denominator) * 100),
  );

  return { rate, floorRate, minimumCount, fullCount };
}

function computeMissedDays(habit: HabitItem, today: Date): number {
  const todayKey = toHabitDateKey(today);
  if (isHabitPausedOnDate(habit, todayKey)) return 0;
  if (getHabitDayMode(habit, todayKey) !== null) return 0;

  const createdKey = getHabitCreatedDateKey(habit);
  let missed = 0;
  for (let i = 1; i < 365; i++) {
    const date = addHabitDays(today, -i);
    const key = toHabitDateKey(date);
    if (key < createdKey) break;
    if (isHabitPausedOnDate(habit, key)) break;
    if (!isHabitScheduledOnDate(habit, date)) continue;
    if (getHabitDayMode(habit, key) !== null) break;
    missed += 1;
  }
  return missed;
}

export function computeHabitStats(habit: HabitItem, today: Date): HabitStats {
  const todayKey = toHabitDateKey(today);
  const createdKey = getHabitCreatedDateKey(habit);
  const modeToday = getHabitDayMode(habit, todayKey);
  const completedToday = modeToday === 'full' || modeToday === 'minimum';
  const paused = isHabitPausedOnDate(habit, todayKey);

  const weekStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const dayOfWeek = weekStart.getDay();
  weekStart.setDate(weekStart.getDate() + (dayOfWeek === 0 ? -6 : 1 - dayOfWeek));

  let weekDone = 0;
  for (let i = 0; i < 7; i++) {
    const date = addHabitDays(weekStart, i);
    const key = toHabitDateKey(date);
    const mode = getHabitDayMode(habit, key);
    if (mode === 'full' || mode === 'minimum') weekDone += 1;
  }

  const weekTarget =
    habit.frequencyMode === 'daily'
      ? 7
      : habit.frequencyMode === 'weekly_days'
        ? Math.max(1, habit.daysOfWeek.length)
        : Math.min(7, Math.max(1, habit.weeklyTarget));

  let currentStreak = 0;
  for (let i = 0; i < 365; i++) {
    const date = addHabitDays(today, -i);
    const key = toHabitDateKey(date);
    if (key < createdKey) break;
    if (isHabitPausedOnDate(habit, key)) continue;
    if (!isHabitScheduledOnDate(habit, date)) continue;
    const mode = getHabitDayMode(habit, key);
    if (mode === 'full' || mode === 'minimum') {
      currentStreak += 1;
      continue;
    }
    if (i === 0 && mode === null) continue;
    break;
  }

  let bestStreak = currentStreak;
  let running = 0;
  for (let i = 180; i >= 0; i--) {
    const date = addHabitDays(today, -i);
    const key = toHabitDateKey(date);
    if (key < createdKey || key > todayKey) continue;
    if (isHabitPausedOnDate(habit, key)) continue;
    if (habit.frequencyMode === 'weekly_days' && !isHabitScheduledOnDate(habit, date)) {
      continue;
    }
    const mode = getHabitDayMode(habit, key);
    if (mode === 'full' || mode === 'minimum') {
      running += 1;
      if (running > bestStreak) bestStreak = running;
    } else if (mode === 'skipped' || key < todayKey) {
      running = 0;
    }
  }

  const window14 = computeAdherenceWindow(habit, today, 14);
  const window30 = computeAdherenceWindow(habit, today, 30);
  const missedDays = computeMissedDays(habit, today);

  return {
    completedToday,
    completionModeToday: modeToday,
    skipReasonToday: modeToday === 'skipped' ? getHabitSkipReason(habit, todayKey) : null,
    currentStreak,
    bestStreak,
    last14Rate: window14.rate,
    last30Rate: window30.rate,
    floorRate14: window14.floorRate,
    floorRate30: window30.floorRate,
    minimumCount14: window14.minimumCount,
    minimumCount30: window30.minimumCount,
    missedDays,
    paused,
    weeklyProgress: { done: weekDone, target: weekTarget },
  };
}

export interface HabitMissedAlert {
  days: number;
  tone: 'amber' | 'red';
  label: string;
  detail: string;
}

export function getHabitMissedAlert(
  habit: HabitItem,
  today: Date,
): HabitMissedAlert | null {
  const missedDays = computeMissedDays(habit, today);
  if (missedDays <= 0) return null;
  if (missedDays === 1) {
    return {
      days: 1,
      tone: 'amber',
      label: '1 día sin marcar',
      detail: 'Marcá el mínimo viable hoy para no cortar la cadena.',
    };
  }
  return {
    days: missedDays,
    tone: 'red',
    label: `${missedDays} días seguidos sin marcar`,
    detail: 'Retomá hoy con el mínimo viable o registrá el motivo.',
  };
}

export function readHabitStarterStatus(): HabitStarterStatus | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(HABIT_STARTER_STORAGE_KEY);
    if (!raw) return null;
    if (raw === 'seeded' || raw === 'dismissed') return raw;
    const parsed = JSON.parse(raw) as { status?: unknown };
    if (parsed?.status === 'seeded' || parsed?.status === 'dismissed') {
      return parsed.status;
    }
    return 'seeded';
  } catch {
    return null;
  }
}

export function writeHabitStarterStatus(status: HabitStarterStatus): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      HABIT_STARTER_STORAGE_KEY,
      JSON.stringify({ status }),
    );
  } catch {
    // Ignorar cuota llena o modo privado
  }
}

export function createStarterHabits(now = Date.now()): HabitItem[] {
  return [
    createHabitItem(
      {
        name: 'Leer todos los días',
        description: 'Meta: 30 min diarios · Mínimo viable: 10 min',
        color: 'emerald',
        frequencyMode: 'daily',
        daysOfWeek: [1, 2, 3, 4, 5, 6, 0],
        weeklyTarget: 7,
        minTarget: 10,
        minUnit: 'min',
        windowOfDay: 'evening',
        anchorHint: 'Después de cenar, con el libro a mano',
      },
      now,
    ),
    createHabitItem(
      {
        name: 'Entrenar en casa',
        description: 'Meta: rutina en casa completa · Mínimo: 10-15 min de movilidad',
        color: 'high',
        frequencyMode: 'weekly_target',
        daysOfWeek: [1, 2, 3, 4, 5],
        weeklyTarget: 4,
        minTarget: 10,
        minUnit: 'min',
        windowOfDay: 'afternoon',
        anchorHint: 'Al volver del trabajo, ropa deportiva lista',
        transitionNote: 'Hasta suscripción de gimnasio',
      },
      now,
    ),
    createHabitItem(
      {
        name: 'Meditar a diario',
        description: 'Meta: 10 min diarios · Mínimo viable: 3-5 min',
        color: 'sky',
        frequencyMode: 'daily',
        daysOfWeek: [1, 2, 3, 4, 5, 6, 0],
        weeklyTarget: 7,
        minTarget: 3,
        minUnit: 'min',
        windowOfDay: 'morning',
        anchorHint: 'Al despertar, antes de mirar el celular',
      },
      now,
    ),
  ];
}
