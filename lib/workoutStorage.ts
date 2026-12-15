import { enqueueSqliteWrite, getDb, withSqliteRetry } from './sqlite';
import type {
  EffortLevel,
  ExerciseSetLog,
  WorkoutExerciseLog,
  WorkoutFocus,
  WorkoutRoutine,
  WorkoutRoutineTemplateExercise,
  WorkoutSession,
} from './types';

const LS_ROUTINES_KEY = 'depa.workoutRoutines.v1';
const LS_SESSIONS_KEY = 'depa.workoutSessions.v1';

const VALID_FOCUS: ReadonlySet<WorkoutFocus> = new Set([
  'fuerza',
  'movilidad',
  'cardio',
  'full_body',
]);

const VALID_EFFORT: ReadonlySet<EffortLevel> = new Set([
  'suave',
  'moderado',
  'intenso',
]);

function isTauriEnv(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

let tablesReadyPromise: Promise<void> | null = null;

async function ensureWorkoutTables() {
  if (!tablesReadyPromise) {
    tablesReadyPromise = withSqliteRetry(async () => {
      const db = await getDb();
      await db.execute(`
        CREATE TABLE IF NOT EXISTS workout_routines (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          focus TEXT NOT NULL,
          estimatedMinutes INTEGER NOT NULL,
          equipmentJson TEXT NOT NULL,
          exercisesJson TEXT NOT NULL,
          archived INTEGER NOT NULL DEFAULT 0,
          createdAt INTEGER NOT NULL,
          updatedAt INTEGER NOT NULL
        )
      `);
      await db.execute(`
        CREATE TABLE IF NOT EXISTS workout_sessions (
          id TEXT PRIMARY KEY,
          routineId TEXT,
          title TEXT NOT NULL,
          date TEXT NOT NULL,
          durationMinutes INTEGER NOT NULL,
          effort TEXT NOT NULL,
          notes TEXT NOT NULL,
          exercisesJson TEXT NOT NULL,
          createdAt INTEGER NOT NULL
        )
      `);
    }).catch((err) => {
      tablesReadyPromise = null;
      throw err;
    });
  }
  await tablesReadyPromise;
  return getDb();
}

function parseJsonArray(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function toOptionalPositiveNumber(val: unknown): number | undefined {
  if (val === null || val === undefined || val === '') return undefined;
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

export function normalizeRoutine(raw: unknown): WorkoutRoutine | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim() : '';
  const name = typeof r.name === 'string' ? r.name.trim().slice(0, 80) : '';
  if (!id || !name) return null;

  const focus: WorkoutFocus = VALID_FOCUS.has(r.focus as WorkoutFocus)
    ? (r.focus as WorkoutFocus)
    : 'full_body';

  const rawMinutes = Number(r.estimatedMinutes);
  const estimatedMinutes =
    Number.isFinite(rawMinutes) && rawMinutes >= 5 && rawMinutes <= 240
      ? Math.round(rawMinutes)
      : 45;

  const equipment = Array.from(
    new Set(
      parseJsonArray(r.equipment ?? r.equipmentJson)
        .map((e) => (typeof e === 'string' ? e.trim().slice(0, 40) : ''))
        .filter(Boolean),
    ),
  );

  const rawExercises = parseJsonArray(r.exercises ?? r.exercisesJson);
  const exercises: WorkoutRoutineTemplateExercise[] = [];
  for (let i = 0; i < rawExercises.length; i++) {
    const ex = rawExercises[i];
    if (!ex || typeof ex !== 'object') continue;
    const item = ex as Record<string, unknown>;
    const exName = typeof item.name === 'string' ? item.name.trim().slice(0, 100) : '';
    if (!exName) continue;
    const rawSets = Number(item.targetSets);
    exercises.push({
      id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `${id}-ex-${i}`,
      name: exName,
      muscleGroup:
        typeof item.muscleGroup === 'string' && item.muscleGroup.trim()
          ? item.muscleGroup.trim().slice(0, 40)
          : 'General',
      targetSets:
        Number.isFinite(rawSets) && rawSets >= 1 && rawSets <= 15 ? Math.round(rawSets) : 3,
      targetRepsOrTime:
        typeof item.targetRepsOrTime === 'string' && item.targetRepsOrTime.trim()
          ? item.targetRepsOrTime.trim().slice(0, 40)
          : '10-12 reps',
      notes: typeof item.notes === 'string' ? item.notes.trim().slice(0, 200) : '',
    });
  }

  const now = Date.now();
  const createdAt =
    typeof r.createdAt === 'number' && Number.isFinite(r.createdAt) && r.createdAt > 0
      ? r.createdAt
      : now;
  const updatedAt =
    typeof r.updatedAt === 'number' && Number.isFinite(r.updatedAt) && r.updatedAt > 0
      ? r.updatedAt
      : createdAt;

  return {
    id,
    name,
    focus,
    estimatedMinutes,
    equipment,
    exercises,
    archived: Boolean(r.archived),
    createdAt,
    updatedAt,
  };
}

export function normalizeSession(raw: unknown): WorkoutSession | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim() : '';
  const title = typeof r.title === 'string' ? r.title.trim().slice(0, 100) : '';
  if (!id || !title) return null;

  const rawDate = typeof r.date === 'string' ? r.date.trim() : '';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
    ? rawDate
    : new Date().toISOString().slice(0, 10);

  const rawDuration = Number(r.durationMinutes);
  const durationMinutes =
    Number.isFinite(rawDuration) && rawDuration >= 1 && rawDuration <= 300
      ? Math.round(rawDuration)
      : 45;

  const effort: EffortLevel = VALID_EFFORT.has(r.effort as EffortLevel)
    ? (r.effort as EffortLevel)
    : 'moderado';

  const rawExercises = parseJsonArray(r.exercises ?? r.exercisesJson);
  const exercises: WorkoutExerciseLog[] = [];

  for (let i = 0; i < rawExercises.length; i++) {
    const ex = rawExercises[i];
    if (!ex || typeof ex !== 'object') continue;
    const item = ex as Record<string, unknown>;
    const exName = typeof item.name === 'string' ? item.name.trim().slice(0, 100) : '';
    if (!exName) continue;

    const rawSets = parseJsonArray(item.sets);
    const sets: ExerciseSetLog[] = [];
    for (let sIdx = 0; sIdx < rawSets.length; sIdx++) {
      const s = rawSets[sIdx];
      if (!s || typeof s !== 'object') continue;
      const st = s as Record<string, unknown>;
      sets.push({
        id:
          typeof st.id === 'string' && st.id.trim()
            ? st.id.trim()
            : `${id}-ex${i}-s${sIdx}`,
        reps: toOptionalPositiveNumber(st.reps),
        seconds: toOptionalPositiveNumber(st.seconds),
        weightKg: toOptionalPositiveNumber(st.weightKg),
        completed: st.completed !== undefined ? Boolean(st.completed) : true,
      });
    }

    exercises.push({
      id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `${id}-ex-${i}`,
      name: exName,
      muscleGroup:
        typeof item.muscleGroup === 'string' && item.muscleGroup.trim()
          ? item.muscleGroup.trim().slice(0, 40)
          : 'General',
      notes: typeof item.notes === 'string' ? item.notes.trim().slice(0, 200) : '',
      sets,
    });
  }

  const createdAt =
    typeof r.createdAt === 'number' && Number.isFinite(r.createdAt) && r.createdAt > 0
      ? r.createdAt
      : Date.now();

  return {
    id,
    routineId: typeof r.routineId === 'string' && r.routineId.trim() ? r.routineId.trim() : null,
    title,
    date,
    durationMinutes,
    effort,
    notes: typeof r.notes === 'string' ? r.notes.trim().slice(0, 500) : '',
    exercises,
    createdAt,
  };
}

export async function loadWorkoutRoutines(): Promise<WorkoutRoutine[]> {
  if (!isTauriEnv()) {
    try {
      const raw = window.localStorage.getItem(LS_ROUTINES_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.map(normalizeRoutine).filter((x): x is WorkoutRoutine => x !== null)
        : [];
    } catch {
      return [];
    }
  }
  try {
    const db = await ensureWorkoutTables();
    const rows = await withSqliteRetry(() =>
      db.select<Record<string, unknown>[]>(
        'SELECT * FROM workout_routines ORDER BY createdAt ASC',
      ),
    );
    return rows.map(normalizeRoutine).filter((x): x is WorkoutRoutine => x !== null);
  } catch (err) {
    console.error('Error cargando rutinas desde SQLite:', err);
    return [];
  }
}

export async function saveWorkoutRoutines(routines: WorkoutRoutine[]): Promise<void> {
  if (!isTauriEnv()) {
    try {
      window.localStorage.setItem(LS_ROUTINES_KEY, JSON.stringify(routines));
    } catch { }
    return;
  }
  try {
    await enqueueSqliteWrite(async () => {
      const db = await ensureWorkoutTables();
      if (routines.length === 0) {
        await db.execute('DELETE FROM workout_routines');
        return;
      }
      const placeholders = routines.map((_, i) => `$${i + 1}`).join(', ');
      await db.execute(
        `DELETE FROM workout_routines WHERE id NOT IN (${placeholders})`,
        routines.map((r) => r.id),
      );
      for (const r of routines) {
        await db.execute(
          `INSERT INTO workout_routines (
             id, name, focus, estimatedMinutes, equipmentJson, exercisesJson, archived, createdAt, updatedAt
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
           ON CONFLICT(id) DO UPDATE SET
             name = excluded.name,
             focus = excluded.focus,
             estimatedMinutes = excluded.estimatedMinutes,
             equipmentJson = excluded.equipmentJson,
             exercisesJson = excluded.exercisesJson,
             archived = excluded.archived,
             updatedAt = excluded.updatedAt`,
          [
            r.id,
            r.name,
            r.focus,
            r.estimatedMinutes,
            JSON.stringify(r.equipment),
            JSON.stringify(r.exercises),
            r.archived ? 1 : 0,
            r.createdAt,
            r.updatedAt,
          ],
        );
      }
    });
  } catch (err) {
    console.error('Error guardando rutinas en SQLite:', err);
  }
}

export async function loadWorkoutSessions(): Promise<WorkoutSession[]> {
  if (!isTauriEnv()) {
    try {
      const raw = window.localStorage.getItem(LS_SESSIONS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.map(normalizeSession).filter((x): x is WorkoutSession => x !== null)
        : [];
    } catch {
      return [];
    }
  }
  try {
    const db = await ensureWorkoutTables();
    const rows = await withSqliteRetry(() =>
      db.select<Record<string, unknown>[]>(
        'SELECT * FROM workout_sessions ORDER BY date DESC, createdAt DESC',
      ),
    );
    return rows.map(normalizeSession).filter((x): x is WorkoutSession => x !== null);
  } catch (err) {
    console.error('Error cargando sesiones de entrenamiento desde SQLite:', err);
    return [];
  }
}

export async function saveWorkoutSessions(sessions: WorkoutSession[]): Promise<void> {
  if (!isTauriEnv()) {
    try {
      window.localStorage.setItem(LS_SESSIONS_KEY, JSON.stringify(sessions));
    } catch { }
    return;
  }
  try {
    await enqueueSqliteWrite(async () => {
      const db = await ensureWorkoutTables();
      if (sessions.length === 0) {
        await db.execute('DELETE FROM workout_sessions');
        return;
      }
      const placeholders = sessions.map((_, i) => `$${i + 1}`).join(', ');
      await db.execute(
        `DELETE FROM workout_sessions WHERE id NOT IN (${placeholders})`,
        sessions.map((s) => s.id),
      );
      for (const s of sessions) {
        await db.execute(
          `INSERT INTO workout_sessions (
             id, routineId, title, date, durationMinutes, effort, notes, exercisesJson, createdAt
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
           ON CONFLICT(id) DO UPDATE SET
             routineId = excluded.routineId,
             title = excluded.title,
             date = excluded.date,
             durationMinutes = excluded.durationMinutes,
             effort = excluded.effort,
             notes = excluded.notes,
             exercisesJson = excluded.exercisesJson`,
          [
            s.id,
            s.routineId,
            s.title,
            s.date,
            s.durationMinutes,
            s.effort,
            s.notes,
            JSON.stringify(s.exercises),
            s.createdAt,
          ],
        );
      }
    });
  } catch (err) {
    console.error('Error guardando sesiones de entrenamiento en SQLite:', err);
  }
}