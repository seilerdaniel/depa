import { enqueueSqliteWrite, getDb, withSqliteRetry } from './sqlite';
import type {
  PersonalProject,
  ProjectChecklistItem,
  ProjectPriority,
  ProjectStatus,
} from './types';

export const LS_PROJECTS_KEY = 'depa.projects.v1';

const VALID_STATUSES: ReadonlySet<ProjectStatus> = new Set([
  'activo',
  'pausado',
  'idea',
  'mantenimiento',
  'completado',
]);

const VALID_PRIORITIES: ReadonlySet<ProjectPriority> = new Set(['alta', 'media', 'baja']);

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

function parseStringList(raw: unknown, max: number, maxLength: number): string[] {
  let values: unknown[] = [];
  if (Array.isArray(raw)) {
    values = raw;
  } else if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) values = parsed;
    } catch {
      values = raw.split(',');
    }
  }

  return Array.from(
    new Set(
      values
        .map((value) => (typeof value === 'string' ? value.trim().slice(0, maxLength) : ''))
        .filter(Boolean),
    ),
  ).slice(0, max);
}

function parseChecklist(raw: unknown): ProjectChecklistItem[] {
  let values: unknown[] = [];
  if (Array.isArray(raw)) {
    values = raw;
  } else if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) values = parsed;
    } catch {
      values = [];
    }
  }

  return values
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return null;
      const r = entry as Record<string, unknown>;
      const title = typeof r.title === 'string' ? r.title.trim().slice(0, 200) : '';
      if (!title) return null;
      const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim() : '';
      return {
        id: id || `check-${Math.random().toString(36).slice(2, 10)}`,
        title,
        done: r.done === true,
      } satisfies ProjectChecklistItem;
    })
    .filter((item): item is ProjectChecklistItem => item !== null)
    .slice(0, 60);
}

export function normalizeProject(raw: unknown): PersonalProject | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;

  const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim() : '';
  if (!id) return null;

  const name = typeof r.name === 'string' ? r.name.trim().slice(0, 160) : '';
  if (!name) return null;

  const status: ProjectStatus = VALID_STATUSES.has(r.status as ProjectStatus)
    ? (r.status as ProjectStatus)
    : 'activo';
  const priority: ProjectPriority = VALID_PRIORITIES.has(r.priority as ProjectPriority)
    ? (r.priority as ProjectPriority)
    : 'media';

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
    description: typeof r.description === 'string' ? r.description.slice(0, 2000) : '',
    stack: parseStringList(r.stack ?? r.stackJson, 20, 40),
    status,
    priority,
    localPath: typeof r.localPath === 'string' ? r.localPath.trim().slice(0, 1024) : '',
    repoUrl: typeof r.repoUrl === 'string' ? r.repoUrl.trim().slice(0, 2048) : '',
    liveUrl: typeof r.liveUrl === 'string' ? r.liveUrl.trim().slice(0, 2048) : '',
    nextAction: typeof r.nextAction === 'string' ? r.nextAction.trim().slice(0, 300) : '',
    checklist: parseChecklist(r.checklist ?? r.checklistJson),
    notes: typeof r.notes === 'string' ? r.notes.slice(0, 20000) : '',
    createdAt,
    updatedAt,
  };
}

function normalizeList(raw: unknown): PersonalProject[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(normalizeProject).filter((project): project is PersonalProject => project !== null);
}

export async function loadProjects(): Promise<PersonalProject[]> {
  if (!isTauriEnv()) {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(LS_PROJECTS_KEY);
      if (!raw) return [];
      return normalizeList(JSON.parse(raw));
    } catch {
      return [];
    }
  }

  try {
    const db = await getDb();
    const rows = await withSqliteRetry(() =>
      db.select<Record<string, unknown>[]>(
        'SELECT * FROM personal_projects ORDER BY updatedAt DESC',
      ),
    );
    if (rows.length > 0) return normalizeList(rows);

    // Primera ejecución en Tauri: migra el espejo de localStorage si existe.
    if (typeof window !== 'undefined') {
      const raw = window.localStorage.getItem(LS_PROJECTS_KEY);
      if (raw) return normalizeList(JSON.parse(raw));
    }
    return [];
  } catch (error) {
    console.error('Error cargando proyectos desde SQLite:', error);
    return [];
  }
}

export async function saveProjects(projects: PersonalProject[]): Promise<StorageWriteResult> {
  // Mirror to localStorage even in Tauri: the automatic backup reads localStorage.
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LS_PROJECTS_KEY, JSON.stringify(projects));
    } catch (error) {
      if (!isTauriEnv()) return { success: false, error };
    }
  }

  if (!isTauriEnv()) return { success: true };

  try {
    await enqueueSqliteWrite(async () => {
      const db = await getDb();
      await db.execute('BEGIN IMMEDIATE');
      try {
        if (projects.length === 0) {
          await db.execute('DELETE FROM personal_projects');
        } else {
          const placeholders = projects.map((_, i) => `$${i + 1}`).join(', ');
          await db.execute(
            `DELETE FROM personal_projects WHERE id NOT IN (${placeholders})`,
            projects.map((project) => project.id),
          );
          for (const project of projects) {
            await db.execute(
              `INSERT INTO personal_projects (
                 id, name, description, stackJson, status, priority, localPath, repoUrl,
                 liveUrl, nextAction, checklistJson, notes, createdAt, updatedAt
               ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
               ON CONFLICT(id) DO UPDATE SET
                 name = excluded.name,
                 description = excluded.description,
                 stackJson = excluded.stackJson,
                 status = excluded.status,
                 priority = excluded.priority,
                 localPath = excluded.localPath,
                 repoUrl = excluded.repoUrl,
                 liveUrl = excluded.liveUrl,
                 nextAction = excluded.nextAction,
                 checklistJson = excluded.checklistJson,
                 notes = excluded.notes,
                 updatedAt = excluded.updatedAt`,
              [
                project.id,
                project.name,
                project.description,
                JSON.stringify(project.stack),
                project.status,
                project.priority,
                project.localPath,
                project.repoUrl,
                project.liveUrl,
                project.nextAction,
                JSON.stringify(project.checklist),
                project.notes,
                project.createdAt,
                project.updatedAt,
              ],
            );
          }
        }
        await db.execute('COMMIT');
      } catch (error) {
        try {
          await db.execute('ROLLBACK');
        } catch {
          // Ignorar fallo en rollback.
        }
        throw error;
      }
    });
    return { success: true };
  } catch (error) {
    console.error('Error guardando proyectos en SQLite:', error);
    return { success: false, error };
  }
}
