import type { HabitCompletionMode } from '@/lib/types';

export type PomodoroPresetId = 'classic' | 'deep' | 'minimum';
export type PomodoroPhase = 'focus' | 'break';
export type PomodoroStatus = 'idle' | 'running' | 'paused';
export type PomodoroHabitMode = Extract<HabitCompletionMode, 'full' | 'minimum'>;

export interface PomodoroPreset {
  id: PomodoroPresetId;
  label: string;
  shortLabel: string;
  description: string;
  focusMinutes: number;
  breakMinutes: number;
}

export const POMODORO_PRESETS: readonly PomodoroPreset[] = [
  {
    id: 'classic',
    label: 'Clásico',
    shortLabel: '25/5',
    description: '25 min de enfoque y 5 min de descanso',
    focusMinutes: 25,
    breakMinutes: 5,
  },
  {
    id: 'deep',
    label: 'Profundo',
    shortLabel: '50/10',
    description: '50 min de enfoque y 10 min de descanso',
    focusMinutes: 50,
    breakMinutes: 10,
  },
  {
    id: 'minimum',
    label: 'Mínimo viable',
    shortLabel: '15',
    description: '15 min de enfoque y 5 min de descanso',
    focusMinutes: 15,
    breakMinutes: 5,
  },
];

export const DEFAULT_POMODORO_PRESET_ID: PomodoroPresetId = 'classic';
export const POMODORO_STORAGE_KEY = 'depa.pomodoro.v1';

export interface PomodoroLinks {
  linkedCourseId?: string;
  linkedCheckpointId?: string;
  linkedHabitId?: string;
}

export interface PomodoroLinksPatch {
  linkedCourseId?: string | null;
  linkedCheckpointId?: string | null;
  linkedHabitId?: string | null;
}

export interface PomodoroTimerState extends PomodoroLinks {
  presetId: PomodoroPresetId;
  phase: PomodoroPhase;
  status: PomodoroStatus;
  startedAt: number | null;
  endsAt: number | null;
  remainingSec: number;
}

export interface PomodoroLastSession {
  id: string;
  completedAt: number;
  presetId: PomodoroPresetId;
  focusMinutes: number;
  courseId?: string;
  checkpointId?: string;
  habitId?: string;
  habitMode?: PomodoroHabitMode;
  sessionLogged?: boolean;
}

export interface PomodoroStoredData {
  version: 1;
  timer: PomodoroTimerState;
  lastSession: PomodoroLastSession | null;
}

export function isPomodoroPresetId(value: unknown): value is PomodoroPresetId {
  return (
    typeof value === 'string' &&
    POMODORO_PRESETS.some((preset) => preset.id === value)
  );
}

export function isPomodoroHabitMode(value: unknown): value is PomodoroHabitMode {
  return value === 'full' || value === 'minimum';
}

export function getPomodoroPreset(id: PomodoroPresetId): PomodoroPreset {
  return (
    POMODORO_PRESETS.find((preset) => preset.id === id) ??
    POMODORO_PRESETS[0]
  );
}

export function getPhaseDurationSec(
  presetId: PomodoroPresetId,
  phase: PomodoroPhase,
): number {
  const preset = getPomodoroPreset(presetId);
  const minutes = phase === 'break' ? preset.breakMinutes : preset.focusMinutes;
  return Math.max(1, Math.round(minutes * 60));
}

export function createPomodoroTimer(
  presetId: PomodoroPresetId = DEFAULT_POMODORO_PRESET_ID,
  phase: PomodoroPhase = 'focus',
  links: PomodoroLinks = {},
): PomodoroTimerState {
  return {
    presetId,
    phase,
    status: 'idle',
    startedAt: null,
    endsAt: null,
    remainingSec: getPhaseDurationSec(presetId, phase),
    ...(links.linkedCourseId ? { linkedCourseId: links.linkedCourseId } : {}),
    ...(links.linkedCheckpointId
      ? { linkedCheckpointId: links.linkedCheckpointId }
      : {}),
    ...(links.linkedHabitId ? { linkedHabitId: links.linkedHabitId } : {}),
  };
}

export function createIdlePomodoroTimer(
  presetId: PomodoroPresetId = DEFAULT_POMODORO_PRESET_ID,
  links: PomodoroLinks = {},
): PomodoroTimerState {
  return createPomodoroTimer(presetId, 'focus', links);
}

function asFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return null;
}

function normalizeTimestamp(value: unknown): number | null {
  const parsed = asFiniteNumber(value);
  return parsed !== null && parsed > 0 ? parsed : null;
}

function normalizeOptionalId(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, 160) : undefined;
}

function normalizeLinks(record: Record<string, unknown>): PomodoroLinks {
  const linkedCourseId = normalizeOptionalId(record.linkedCourseId);
  const linkedCheckpointId = normalizeOptionalId(record.linkedCheckpointId);
  const linkedHabitId = normalizeOptionalId(record.linkedHabitId);
  return {
    ...(linkedCourseId ? { linkedCourseId } : {}),
    ...(linkedCheckpointId ? { linkedCheckpointId } : {}),
    ...(linkedHabitId ? { linkedHabitId } : {}),
  };
}

export function normalizePomodoroTimer(raw: unknown): PomodoroTimerState {
  if (!raw || typeof raw !== 'object') return createIdlePomodoroTimer();

  const record = raw as Record<string, unknown>;
  const presetId = isPomodoroPresetId(record.presetId)
    ? record.presetId
    : DEFAULT_POMODORO_PRESET_ID;
  const phase: PomodoroPhase = record.phase === 'break' ? 'break' : 'focus';
  const requestedStatus: PomodoroStatus =
    record.status === 'running' || record.status === 'paused'
      ? record.status
      : 'idle';
  const durationSec = getPhaseDurationSec(presetId, phase);
  const rawRemaining = asFiniteNumber(record.remainingSec);
  let remainingSec =
    rawRemaining !== null ? Math.round(rawRemaining) : durationSec;
  if (!Number.isFinite(remainingSec) || remainingSec <= 0) {
    remainingSec = durationSec;
  }
  const startedAt = normalizeTimestamp(record.startedAt);
  const endsAt = normalizeTimestamp(record.endsAt);
  const base = createPomodoroTimer(presetId, phase, normalizeLinks(record));

  if (requestedStatus === 'running' && endsAt !== null) {
    return {
      ...base,
      status: 'running',
      startedAt: startedAt ?? Math.max(0, endsAt - durationSec * 1000),
      endsAt,
      remainingSec,
    };
  }

  if (requestedStatus === 'paused') {
    return {
      ...base,
      status: 'paused',
      startedAt,
      endsAt: null,
      remainingSec,
    };
  }

  return {
    ...base,
    status: 'idle',
    startedAt: null,
    endsAt: null,
    remainingSec: durationSec,
  };
}

export function normalizePomodoroLastSession(
  raw: unknown,
): PomodoroLastSession | null {
  if (!raw || typeof raw !== 'object') return null;

  const record = raw as Record<string, unknown>;
  const completedAt = normalizeTimestamp(record.completedAt);
  if (completedAt === null) return null;

  const presetId = isPomodoroPresetId(record.presetId)
    ? record.presetId
    : DEFAULT_POMODORO_PRESET_ID;
  const preset = getPomodoroPreset(presetId);
  const rawMinutes = asFiniteNumber(record.focusMinutes);
  const focusMinutes =
    rawMinutes !== null && rawMinutes > 0
      ? Math.max(1, Math.round(rawMinutes))
      : preset.focusMinutes;
  const courseId = normalizeOptionalId(record.courseId);
  const checkpointId = normalizeOptionalId(record.checkpointId);
  const habitId = normalizeOptionalId(record.habitId);
  const habitMode = isPomodoroHabitMode(record.habitMode)
    ? record.habitMode
    : undefined;

  return {
    id:
      normalizeOptionalId(record.id) ??
      `pomo_${completedAt.toString(36)}_${presetId}`,
    completedAt,
    presetId,
    focusMinutes,
    ...(courseId ? { courseId } : {}),
    ...(checkpointId ? { checkpointId } : {}),
    ...(habitId ? { habitId } : {}),
    ...(habitId && habitMode ? { habitMode } : {}),
    ...(record.sessionLogged === true ? { sessionLogged: true } : {}),
  };
}

export function createDefaultPomodoroData(): PomodoroStoredData {
  return {
    version: 1,
    timer: createIdlePomodoroTimer(),
    lastSession: null,
  };
}

export function normalizePomodoroStoredData(raw: unknown): PomodoroStoredData {
  if (!raw || typeof raw !== 'object') return createDefaultPomodoroData();

  const record = raw as Record<string, unknown>;
  return {
    version: 1,
    timer: normalizePomodoroTimer(record.timer),
    lastSession: normalizePomodoroLastSession(record.lastSession),
  };
}

export function loadPomodoroStoredData(): PomodoroStoredData {
  if (typeof window === 'undefined') return createDefaultPomodoroData();

  try {
    const raw = window.localStorage.getItem(POMODORO_STORAGE_KEY);
    if (!raw) return createDefaultPomodoroData();
    return normalizePomodoroStoredData(JSON.parse(raw));
  } catch {
    return createDefaultPomodoroData();
  }
}

export function savePomodoroStoredData(data: PomodoroStoredData): void {
  if (typeof window === 'undefined') return;

  try {
    window.localStorage.setItem(POMODORO_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Si el almacenamiento está bloqueado, el temporizador sigue en memoria.
  }
}

export function computeRemainingSec(
  timer: PomodoroTimerState,
  now = Date.now(),
): number {
  if (timer.status === 'running' && timer.endsAt !== null) {
    return Math.max(0, Math.ceil((timer.endsAt - now) / 1000));
  }
  return Math.max(0, Math.ceil(timer.remainingSec));
}

export function formatPomodoroClock(totalSeconds: number): string {
  const safeSeconds = Number.isFinite(totalSeconds)
    ? Math.max(0, Math.ceil(totalSeconds))
    : 0;
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function getPomodoroProgress(
  timer: PomodoroTimerState,
  remainingSec: number,
): number {
  const total = getPhaseDurationSec(timer.presetId, timer.phase);
  if (total <= 0) return 0;
  const elapsed = Math.min(total, Math.max(0, total - remainingSec));
  return elapsed / total;
}
