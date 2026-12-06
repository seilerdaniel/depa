import { getDb } from './sqlite';
import type {
  CardAccentColor,
  HabitFrequencyMode,
  HabitItem,
  TaskItem,
  TaskList,
  TaskSubtask,
} from './types';

const LS_TASK_LISTS_KEY = 'depa.taskLists.v1';
const LS_TASKS_KEY = 'depa.tasks.v1';
const LS_HABITS_KEY = 'depa.habits.v1';

const VALID_COLORS: ReadonlySet<CardAccentColor> = new Set([
  'accent',
  'high',
  'medium',
  'low',
  'urgent',
  'neutral',
]);

const VALID_MODES: ReadonlySet<HabitFrequencyMode> = new Set([
  'daily',
  'weekly_days',
  'weekly_target',
]);

export interface StorageWriteResult {
  success: boolean;
  error?: unknown;
}

function isTauriEnv(): boolean {
  return (
    typeof window !== 'undefined' &&
    ('__TAURI_INTERNALS__' in window || '__TAURI__' in window)
  );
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

export function normalizeTaskList(raw: unknown): TaskList | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim() : '';
  const name = typeof r.name === 'string' ? r.name.trim().slice(0, 60) : '';
  if (!id || !name) return null;

  const color: CardAccentColor = VALID_COLORS.has(r.color as CardAccentColor)
    ? (r.color as CardAccentColor)
    : 'accent';
  const createdAt =
    typeof r.createdAt === 'number' && Number.isFinite(r.createdAt) && r.createdAt > 0
      ? r.createdAt
      : Date.now();

  return { id, name, color, createdAt };
}

export function normalizeTask(raw: unknown): TaskItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim() : '';
  const title = typeof r.title === 'string' ? r.title.trim().slice(0, 200) : '';
  if (!id || !title) return null;

  const listId =
    typeof r.listId === 'string' && r.listId.trim() ? r.listId.trim() : 'personal';
  const notes = typeof r.notes === 'string' ? r.notes.slice(0, 2000) : '';
  const dueDate =
    typeof r.dueDate === 'string' && r.dueDate.trim() ? r.dueDate.trim() : null;

  const rawSubtasks = parseJsonArray(r.subtasks ?? r.subtasksJson);
  const subtasks: TaskSubtask[] = [];
  for (let idx = 0; idx < rawSubtasks.length; idx++) {
    const s = rawSubtasks[idx];
    if (!s || typeof s !== 'object') continue;
    const st = s as Record<string, unknown>;
    const stTitle = typeof st.title === 'string' ? st.title.trim().slice(0, 160) : '';
    if (!stTitle) continue;
    subtasks.push({
      id: typeof st.id === 'string' && st.id.trim() ? st.id.trim() : `${id}-sub-${idx}`,
      title: stTitle,
      done: Boolean(st.done ?? st.completed),
    });
  }

  const completed = Boolean(r.completed);
  const completedAt =
    typeof r.completedAt === 'number' && Number.isFinite(r.completedAt)
      ? r.completedAt
      : completed
        ? Date.now()
        : null;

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
    listId,
    title,
    notes,
    dueDate,
    completed,
    completedAt,
    important: Boolean(r.important),
    subtasks,
    createdAt,
    updatedAt,
  };
}

export function normalizeHabit(raw: unknown): HabitItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim() : '';
  const name = typeof r.name === 'string' ? r.name.trim().slice(0, 80) : '';
  if (!id || !name) return null;

  const frequencyMode: HabitFrequencyMode = VALID_MODES.has(
    r.frequencyMode as HabitFrequencyMode,
  )
    ? (r.frequencyMode as HabitFrequencyMode)
    : 'daily';

  const daysOfWeek = Array.from(
    new Set(
      parseJsonArray(r.daysOfWeek ?? r.daysOfWeekJson)
        .map((d) => Number(d))
        .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6),
    ),
  ).sort((a, b) => a - b);

  const rawTarget = Number(r.weeklyTarget);
  const weeklyTarget =
    Number.isFinite(rawTarget) && rawTarget >= 1 && rawTarget <= 7
      ? Math.round(rawTarget)
      : 4;

  const completedDates = Array.from(
    new Set(
      parseJsonArray(r.completedDates ?? r.completedDatesJson)
        .map((d) => (typeof d === 'string' ? d.trim() : ''))
        .filter((s) => /^\d{4}-\d{2}-\d{2}$/.test(s)),
    ),
  ).sort();

  const color: CardAccentColor = VALID_COLORS.has(r.color as CardAccentColor)
    ? (r.color as CardAccentColor)
    : 'accent';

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
    description: typeof r.description === 'string' ? r.description.trim().slice(0, 240) : '',
    color,
    frequencyMode,
    daysOfWeek: daysOfWeek.length > 0 ? daysOfWeek : [1, 2, 3, 4, 5],
    weeklyTarget,
    completedDates,
    archived: Boolean(r.archived),
    createdAt,
    updatedAt,
  };
}

export async function loadTaskLists(): Promise<TaskList[]> {
  if (!isTauriEnv()) {
    try {
      const raw = window.localStorage.getItem(LS_TASK_LISTS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.map(normalizeTaskList).filter((x): x is TaskList => x !== null)
        : [];
    } catch {
      return [];
    }
  }
  try {
    const db = await getDb();
    const rows = await db.select<Record<string, unknown>[]>(
      'SELECT * FROM task_lists ORDER BY createdAt ASC',
    );
    return rows.map(normalizeTaskList).filter((x): x is TaskList => x !== null);
  } catch (err) {
    console.error('Error cargando listas de tareas desde SQLite:', err);
    return [];
  }
}

export async function saveTaskLists(lists: TaskList[]): Promise<StorageWriteResult> {
  if (!isTauriEnv()) {
    try {
      window.localStorage.setItem(LS_TASK_LISTS_KEY, JSON.stringify(lists));
      return { success: true };
    } catch (error) {
      return { success: false, error };
    }
  }
  let db;
  try {
    db = await getDb();
    await db.execute('BEGIN TRANSACTION');
    if (lists.length === 0) {
      await db.execute('DELETE FROM task_lists');
    } else {
      const placeholders = lists.map((_, i) => `$${i + 1}`).join(', ');
      await db.execute(
        `DELETE FROM task_lists WHERE id NOT IN (${placeholders})`,
        lists.map((l) => l.id),
      );
      for (const l of lists) {
        await db.execute(
          `INSERT INTO task_lists (id, name, color, createdAt)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT(id) DO UPDATE SET
             name = excluded.name,
             color = excluded.color`,
          [l.id, l.name, l.color, l.createdAt],
        );
      }
    }
    await db.execute('COMMIT');
    return { success: true };
  } catch (error) {
    console.error('Error guardando listas de tareas en SQLite:', error);
    try {
      if (db) await db.execute('ROLLBACK');
    } catch {
      // ignorar fallo en rollback
    }
    return { success: false, error };
  }
}

export async function loadTasks(): Promise<TaskItem[]> {
  if (!isTauriEnv()) {
    try {
      const raw = window.localStorage.getItem(LS_TASKS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.map(normalizeTask).filter((x): x is TaskItem => x !== null)
        : [];
    } catch {
      return [];
    }
  }
  try {
    const db = await getDb();
    const rows = await db.select<Record<string, unknown>[]>(
      'SELECT * FROM tasks ORDER BY createdAt DESC',
    );
    return rows.map(normalizeTask).filter((x): x is TaskItem => x !== null);
  } catch (err) {
    console.error('Error cargando tareas desde SQLite:', err);
    return [];
  }
}

export async function saveTasks(tasks: TaskItem[]): Promise<StorageWriteResult> {
  if (!isTauriEnv()) {
    try {
      window.localStorage.setItem(LS_TASKS_KEY, JSON.stringify(tasks));
      return { success: true };
    } catch (error) {
      return { success: false, error };
    }
  }
  let db;
  try {
    db = await getDb();
    await db.execute('BEGIN TRANSACTION');
    if (tasks.length === 0) {
      await db.execute('DELETE FROM tasks');
    } else {
      const placeholders = tasks.map((_, i) => `$${i + 1}`).join(', ');
      await db.execute(
        `DELETE FROM tasks WHERE id NOT IN (${placeholders})`,
        tasks.map((t) => t.id),
      );
      for (const t of tasks) {
        await db.execute(
          `INSERT INTO tasks (
             id, listId, title, notes, dueDate, completed, important, subtasksJson, createdAt, updatedAt
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
           ON CONFLICT(id) DO UPDATE SET
             listId = excluded.listId,
             title = excluded.title,
             notes = excluded.notes,
             dueDate = excluded.dueDate,
             completed = excluded.completed,
             important = excluded.important,
             subtasksJson = excluded.subtasksJson,
             updatedAt = excluded.updatedAt`,
          [
            t.id,
            t.listId,
            t.title,
            t.notes,
            t.dueDate,
            t.completed ? 1 : 0,
            t.important ? 1 : 0,
            JSON.stringify(t.subtasks),
            t.createdAt,
            t.updatedAt,
          ],
        );
      }
    }
    await db.execute('COMMIT');
    return { success: true };
  } catch (error) {
    console.error('Error guardando tareas en SQLite:', error);
    try {
      if (db) await db.execute('ROLLBACK');
    } catch {
      // ignorar fallo en rollback
    }
    return { success: false, error };
  }
}

export async function loadHabits(): Promise<HabitItem[]> {
  if (!isTauriEnv()) {
    try {
      const raw = window.localStorage.getItem(LS_HABITS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.map(normalizeHabit).filter((x): x is HabitItem => x !== null)
        : [];
    } catch {
      return [];
    }
  }
  try {
    const db = await getDb();
    const rows = await db.select<Record<string, unknown>[]>(
      'SELECT * FROM habits ORDER BY createdAt ASC',
    );
    return rows.map(normalizeHabit).filter((x): x is HabitItem => x !== null);
  } catch (err) {
    console.error('Error cargando hábitos desde SQLite:', err);
    return [];
  }
}

export async function saveHabits(habits: HabitItem[]): Promise<StorageWriteResult> {
  if (!isTauriEnv()) {
    try {
      window.localStorage.setItem(LS_HABITS_KEY, JSON.stringify(habits));
      return { success: true };
    } catch (error) {
      return { success: false, error };
    }
  }
  let db;
  try {
    db = await getDb();
    await db.execute('BEGIN TRANSACTION');
    if (habits.length === 0) {
      await db.execute('DELETE FROM habits');
    } else {
      const placeholders = habits.map((_, i) => `$${i + 1}`).join(', ');
      await db.execute(
        `DELETE FROM habits WHERE id NOT IN (${placeholders})`,
        habits.map((h) => h.id),
      );
      for (const h of habits) {
        await db.execute(
          `INSERT INTO habits (
             id, name, description, color, frequencyMode, daysOfWeekJson, weeklyTarget, completedDatesJson, archived, createdAt, updatedAt
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
           ON CONFLICT(id) DO UPDATE SET
             name = excluded.name,
             description = excluded.description,
             color = excluded.color,
             frequencyMode = excluded.frequencyMode,
             daysOfWeekJson = excluded.daysOfWeekJson,
             weeklyTarget = excluded.weeklyTarget,
             completedDatesJson = excluded.completedDatesJson,
             archived = excluded.archived,
             updatedAt = excluded.updatedAt`,
          [
            h.id,
            h.name,
            h.description,
            h.color,
            h.frequencyMode,
            JSON.stringify(h.daysOfWeek),
            h.weeklyTarget,
            JSON.stringify(h.completedDates),
            h.archived ? 1 : 0,
            h.createdAt,
            h.updatedAt,
          ],
        );
      }
    }
    await db.execute('COMMIT');
    return { success: true };
  } catch (error) {
    console.error('Error guardando hábitos en SQLite:', error);
    try {
      if (db) await db.execute('ROLLBACK');
    } catch {
      // ignorar fallo en rollback
    }
    return { success: false, error };
  }
}