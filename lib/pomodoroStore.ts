import {
  POMODORO_STORAGE_KEY,
  computeRemainingSec,
  createIdlePomodoroTimer,
  createPomodoroTimer,
  getPhaseDurationSec,
  getPomodoroPreset,
  isPomodoroPresetId,
  loadPomodoroStoredData,
  savePomodoroStoredData,
  type PomodoroHabitMode,
  type PomodoroLastSession,
  type PomodoroLinks,
  type PomodoroLinksPatch,
  type PomodoroPresetId,
  type PomodoroStoredData,
  type PomodoroTimerState,
} from '@/lib/pomodoro';

export interface PomodoroSnapshot {
  timer: PomodoroTimerState;
  remainingSec: number;
  lastSession: PomodoroLastSession | null;
  completion: PomodoroLastSession | null;
  soundEnabled: boolean;
}

const defaultServerTimer = createIdlePomodoroTimer();
const SERVER_SNAPSHOT: PomodoroSnapshot = {
  timer: defaultServerTimer,
  remainingSec: defaultServerTimer.remainingSec,
  lastSession: null,
  completion: null,
  soundEnabled: true,
};

const listeners = new Set<() => void>();
let tickHandle: number | null = null;

function linksFromTimer(timer: PomodoroTimerState): PomodoroLinks {
  return {
    ...(timer.linkedCourseId ? { linkedCourseId: timer.linkedCourseId } : {}),
    ...(timer.linkedCheckpointId
      ? { linkedCheckpointId: timer.linkedCheckpointId }
      : {}),
    ...(timer.linkedHabitId ? { linkedHabitId: timer.linkedHabitId } : {}),
  };
}

function persistSnapshot(snapshot: PomodoroSnapshot): void {
  savePomodoroStoredData({
    version: 1,
    timer: snapshot.timer,
    lastSession: snapshot.lastSession,
  });
}

function notifyListeners(): void {
  for (const listener of listeners) listener();
}

function playCompletionChime(): void {
  if (typeof window === 'undefined') return;

  try {
    const AudioCtor: typeof AudioContext | undefined =
      window.AudioContext ??
      (
        window as typeof window & {
          webkitAudioContext?: typeof AudioContext;
        }
      ).webkitAudioContext;
    if (!AudioCtor) return;

    const context = new AudioCtor();
    const run = () => {
      try {
        const start = context.currentTime;
        const notes = [523.25, 659.25, 783.99];
        notes.forEach((frequency, index) => {
          const oscillator = context.createOscillator();
          const gain = context.createGain();
          const noteStart = start + index * 0.14;
          oscillator.type = 'sine';
          oscillator.frequency.setValueAtTime(frequency, noteStart);
          gain.gain.setValueAtTime(0.0001, noteStart);
          gain.gain.exponentialRampToValueAtTime(0.16, noteStart + 0.025);
          gain.gain.exponentialRampToValueAtTime(0.0001, noteStart + 0.32);
          oscillator.connect(gain);
          gain.connect(context.destination);
          oscillator.start(noteStart);
          oscillator.stop(noteStart + 0.36);
        });
        window.setTimeout(() => {
          try {
            void context.close();
          } catch {
            // El contexto ya estaba cerrado o bloqueado.
          }
        }, 1600);
      } catch {
        try {
          void context.close();
        } catch {
          // Sin AudioContext disponible.
        }
      }
    };

    if (context.state === 'suspended') {
      void context
        .resume()
        .then(run)
        .catch(() => {
          try {
            void context.close();
          } catch {
            // Sin permiso para reproducir audio.
          }
        });
    } else {
      run();
    }
  } catch {
    // AudioContext bloqueado o no soportado: el aviso visual sigue funcionando.
  }
}

function reconcileExpiredRunning(
  data: PomodoroStoredData,
  now: number,
  soundEnabled: boolean,
  allowSound: boolean,
): { snapshot: PomodoroSnapshot; changed: boolean } {
  const { timer, lastSession } = data;
  const remainingSec = computeRemainingSec(timer, now);

  if (timer.status !== 'running' || remainingSec > 0) {
    return {
      snapshot: {
        timer,
        remainingSec,
        lastSession,
        completion: null,
        soundEnabled,
      },
      changed: false,
    };
  }

  const links = linksFromTimer(timer);

  if (timer.phase === 'focus') {
    const preset = getPomodoroPreset(timer.presetId);
    const completedAt = timer.endsAt ?? now;
    const session: PomodoroLastSession = {
      id: `pomo_${completedAt.toString(36)}_${timer.presetId}`,
      completedAt,
      presetId: timer.presetId,
      focusMinutes: preset.focusMinutes,
      ...(links.linkedCourseId ? { courseId: links.linkedCourseId } : {}),
      ...(links.linkedCheckpointId
        ? { checkpointId: links.linkedCheckpointId }
        : {}),
      ...(links.linkedHabitId ? { habitId: links.linkedHabitId } : {}),
    };
    const breakTimer = createPomodoroTimer(timer.presetId, 'break', links);
    if (allowSound && soundEnabled) playCompletionChime();
    return {
      snapshot: {
        timer: breakTimer,
        remainingSec: breakTimer.remainingSec,
        lastSession: session,
        completion: session,
        soundEnabled,
      },
      changed: true,
    };
  }

  const focusTimer = createPomodoroTimer(timer.presetId, 'focus', links);
  return {
    snapshot: {
      timer: focusTimer,
      remainingSec: focusTimer.remainingSec,
      lastSession,
      completion: null,
      soundEnabled,
    },
    changed: true,
  };
}

function hydrateInitialSnapshot(): PomodoroSnapshot {
  const data = loadPomodoroStoredData();
  const built = reconcileExpiredRunning(data, Date.now(), true, false);
  if (built.changed) persistSnapshot(built.snapshot);
  return built.snapshot;
}

let snapshot: PomodoroSnapshot =
  typeof window === 'undefined' ? SERVER_SNAPSHOT : hydrateInitialSnapshot();

function stopTicker(): void {
  if (typeof window === 'undefined') return;
  if (tickHandle !== null) {
    window.clearInterval(tickHandle);
    tickHandle = null;
  }
}

function ensureTicker(): void {
  if (typeof window === 'undefined') return;
  if (snapshot.timer.status === 'running') {
    if (tickHandle === null) {
      tickHandle = window.setInterval(tickPomodoro, 250);
    }
  } else {
    stopTicker();
  }
}

function tickPomodoro(): void {
  if (typeof window === 'undefined') return;
  const timer = snapshot.timer;
  if (timer.status !== 'running') {
    stopTicker();
    return;
  }

  const now = Date.now();
  const remainingSec = computeRemainingSec(timer, now);

  if (remainingSec <= 0) {
    const data: PomodoroStoredData = {
      version: 1,
      timer,
      lastSession: snapshot.lastSession,
    };
    const built = reconcileExpiredRunning(
      data,
      now,
      snapshot.soundEnabled,
      true,
    );
    if (!built.changed) return;
    snapshot = built.snapshot;
    persistSnapshot(snapshot);
    ensureTicker();
    notifyListeners();
    return;
  }

  if (remainingSec !== snapshot.remainingSec) {
    snapshot = { ...snapshot, remainingSec };
    notifyListeners();
  }
}

function syncFromStorage(): void {
  if (typeof window === 'undefined') return;
  const data = loadPomodoroStoredData();
  const built = reconcileExpiredRunning(
    data,
    Date.now(),
    snapshot.soundEnabled,
    false,
  );
  snapshot = built.snapshot;
  if (built.changed) persistSnapshot(snapshot);
  ensureTicker();
  notifyListeners();
}

function normalizeLinkValue(value: string | null | undefined): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, 160) : undefined;
}

function setRecordLink(
  record: PomodoroLastSession,
  timerKey: keyof PomodoroLinks,
  value: string | undefined,
): void {
  if (timerKey === 'linkedCourseId') {
    if (value) record.courseId = value;
    else delete record.courseId;
  } else if (timerKey === 'linkedCheckpointId') {
    if (value) record.checkpointId = value;
    else delete record.checkpointId;
  } else {
    if (value) record.habitId = value;
    else delete record.habitId;
  }
}

export function subscribePomodoro(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getPomodoroSnapshot(): PomodoroSnapshot {
  return snapshot;
}

export function getPomodoroServerSnapshot(): PomodoroSnapshot {
  return SERVER_SNAPSHOT;
}

export function startPomodoro(): void {
  if (typeof window === 'undefined') return;
  if (snapshot.timer.status === 'running') return;

  const now = Date.now();
  const timer = snapshot.timer;
  let remainingSec: number;

  if (timer.status === 'paused') {
    remainingSec = Math.max(
      1,
      Math.ceil(snapshot.remainingSec || timer.remainingSec),
    );
  } else {
    remainingSec = getPhaseDurationSec(timer.presetId, timer.phase);
  }

  const nextTimer: PomodoroTimerState = {
    ...timer,
    status: 'running',
    startedAt: now,
    endsAt: now + remainingSec * 1000,
    remainingSec,
  };

  snapshot = {
    ...snapshot,
    timer: nextTimer,
    remainingSec,
    completion: nextTimer.phase === 'focus' ? null : snapshot.completion,
  };
  persistSnapshot(snapshot);
  ensureTicker();
  notifyListeners();
}

export function pausePomodoro(): void {
  if (typeof window === 'undefined' || snapshot.timer.status !== 'running') {
    return;
  }

  const now = Date.now();
  const remainingSec = computeRemainingSec(snapshot.timer, now);
  if (remainingSec <= 0) {
    tickPomodoro();
    return;
  }

  const nextTimer: PomodoroTimerState = {
    ...snapshot.timer,
    status: 'paused',
    endsAt: null,
    remainingSec,
  };

  snapshot = { ...snapshot, timer: nextTimer, remainingSec };
  persistSnapshot(snapshot);
  ensureTicker();
  notifyListeners();
}

export function resetPomodoro(): void {
  if (typeof window === 'undefined') return;

  const timer = createIdlePomodoroTimer(
    snapshot.timer.presetId,
    linksFromTimer(snapshot.timer),
  );
  snapshot = {
    ...snapshot,
    timer,
    remainingSec: timer.remainingSec,
    completion: null,
  };
  persistSnapshot(snapshot);
  ensureTicker();
  notifyListeners();
}

export function selectPomodoroPreset(presetId: PomodoroPresetId): void {
  if (typeof window === 'undefined') return;
  if (!isPomodoroPresetId(presetId)) return;
  if (presetId === snapshot.timer.presetId) return;

  const timer = createIdlePomodoroTimer(
    presetId,
    linksFromTimer(snapshot.timer),
  );
  snapshot = {
    ...snapshot,
    timer,
    remainingSec: timer.remainingSec,
    completion: null,
  };
  persistSnapshot(snapshot);
  ensureTicker();
  notifyListeners();
}

export function skipPomodoroBreak(): void {
  if (typeof window === 'undefined') return;
  if (snapshot.timer.phase !== 'break') return;

  const timer = createIdlePomodoroTimer(
    snapshot.timer.presetId,
    linksFromTimer(snapshot.timer),
  );
  snapshot = {
    ...snapshot,
    timer,
    remainingSec: timer.remainingSec,
    completion: null,
  };
  persistSnapshot(snapshot);
  ensureTicker();
  notifyListeners();
}

export function updatePomodoroLinks(patch: PomodoroLinksPatch): void {
  if (typeof window === 'undefined') return;

  const timer: PomodoroTimerState = { ...snapshot.timer };
  let changed = false;

  const entries: Array<[keyof PomodoroLinks, string | null | undefined]> = [
    ['linkedCourseId', patch.linkedCourseId],
    ['linkedCheckpointId', patch.linkedCheckpointId],
    ['linkedHabitId', patch.linkedHabitId],
  ];

  for (const [key, rawValue] of entries) {
    if (rawValue === undefined) continue;
    const value = normalizeLinkValue(rawValue);
    if (timer[key] === value) continue;
    if (value) timer[key] = value;
    else delete timer[key];
    changed = true;
  }

  if (!changed) return;

  let completion = snapshot.completion;
  let lastSession = snapshot.lastSession;

  if (completion) {
    const nextCompletion: PomodoroLastSession = { ...completion };
    for (const [key, rawValue] of entries) {
      if (rawValue === undefined) continue;
      setRecordLink(nextCompletion, key, normalizeLinkValue(rawValue));
      if (key === 'linkedHabitId') delete nextCompletion.habitMode;
    }
    completion = nextCompletion;
    lastSession =
      snapshot.lastSession && snapshot.lastSession.id === nextCompletion.id
        ? nextCompletion
        : snapshot.lastSession;
  }

  snapshot = { ...snapshot, timer, completion, lastSession };
  persistSnapshot(snapshot);
  notifyListeners();
}

export function setPomodoroSoundEnabled(enabled: boolean): void {
  if (snapshot.soundEnabled === enabled) return;
  snapshot = { ...snapshot, soundEnabled: enabled };
  notifyListeners();
}

export function dismissPomodoroCompletion(): void {
  if (!snapshot.completion) return;
  snapshot = { ...snapshot, completion: null };
  notifyListeners();
}

export function markPomodoroSessionLogged(): void {
  if (!snapshot.completion) return;
  const record: PomodoroLastSession = {
    ...snapshot.completion,
    sessionLogged: true,
  };
  snapshot = {
    ...snapshot,
    completion: record,
    lastSession:
      snapshot.lastSession?.id === record.id ? record : snapshot.lastSession,
  };
  persistSnapshot(snapshot);
  notifyListeners();
}

export function markPomodoroHabit(
  habitId: string,
  mode: PomodoroHabitMode | null,
): void {
  if (!snapshot.completion) return;
  const targetId = habitId.trim();
  if (!targetId) return;

  const record: PomodoroLastSession = {
    ...snapshot.completion,
    habitId: targetId,
  };
  if (mode) record.habitMode = mode;
  else delete record.habitMode;

  snapshot = {
    ...snapshot,
    completion: record,
    lastSession:
      snapshot.lastSession?.id === record.id ? record : snapshot.lastSession,
  };
  persistSnapshot(snapshot);
  notifyListeners();
}

if (typeof window !== 'undefined') {
  ensureTicker();
  window.addEventListener('storage', (event) => {
    if (event.key !== null && event.key !== POMODORO_STORAGE_KEY) return;
    syncFromStorage();
  });
}
