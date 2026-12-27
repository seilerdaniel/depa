import { deleteSqliteOrphans, enqueueSqliteSave, getDb, withSqliteRetry } from './sqlite';
import {
  assertStorageLoadSucceeded,
  clearStorageLoadFailure,
  recordStorageLoadFailure,
} from './storageHealth';
import { normalizeProjectCategoryName } from './projectCategories';
import type {
  PersonalProject,
  ProjectCategory,
  ProjectMilestone,
  ProjectPriority,
  ProjectProgressMode,
  ProjectStatus,
} from './types';

export const LS_PROJECTS_KEY = 'depa.projects.v1';

const VALID_STATUSES: ReadonlySet<ProjectStatus> = new Set([
  'activa',
  'pausada',
  'completada',
]);

const LEGACY_STATUS_MAP: Record<string, ProjectStatus> = {
  activa: 'activa',
  activo: 'activa',
  pausada: 'pausada',
  pausado: 'pausada',
  idea: 'pausada',
  mantenimiento: 'activa',
  completada: 'completada',
  completado: 'completada',
};

const VALID_PROGRESS_MODES: ReadonlySet<ProjectProgressMode> = new Set([
  'manual',
  'milestones',
  'linked_savings',
]);

const VALID_PRIORITIES: ReadonlySet<ProjectPriority> = new Set(['alta', 'media', 'baja']);

const MONTH_DATE_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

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

function parseMaybeJson(raw: unknown): unknown {
  if (typeof raw !== 'string') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

function asRecord(raw: unknown): Record<string, unknown> | null {
  const parsed = parseMaybeJson(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  return parsed as Record<string, unknown>;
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

function normalizeTargetDate(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (MONTH_DATE_RE.test(trimmed)) return trimmed;
  if (/^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(trimmed)) return trimmed.slice(0, 7);
  return undefined;
}

function parseMilestones(raw: unknown): ProjectMilestone[] {
  const parsed = parseMaybeJson(raw);
  const values = Array.isArray(parsed) ? parsed : [];
  return values
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return null;
      const r = entry as Record<string, unknown>;
      const title = typeof r.title === 'string' ? r.title.trim().slice(0, 200) : '';
      if (!title) return null;
      const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim() : '';
      const dueDate = normalizeTargetDate(r.dueDate);
      return {
        id: id || `ms-${Math.random().toString(36).slice(2, 10)}`,
        title,
        done: r.done === true,
        ...(dueDate ? { dueDate } : {}),
      } satisfies ProjectMilestone;
    })
    .filter((item): item is ProjectMilestone => item !== null)
    .slice(0, 80);
}

function toOptionalNonNegativeNumber(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return undefined;
  return parsed;
}

function toOptionalPct(value: unknown): number | undefined {
  const parsed = toOptionalNonNegativeNumber(value);
  if (parsed === undefined) return undefined;
  return Math.min(100, Math.round(parsed));
}

function readMeta(raw: unknown): Record<string, unknown> | null {
  return asRecord(raw);
}

export function normalizeProject(raw: unknown): PersonalProject | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;

  const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim() : '';
  if (!id) return null;

  const rawTitle =
    typeof r.title === 'string'
      ? r.title
      : typeof r.name === 'string'
        ? r.name
        : '';
  const title = rawTitle.trim().slice(0, 160);
  if (!title) return null;

  // SQLite guarda la metadata extendida en stackJson (columna existente de v14).
  const meta = readMeta(r.stackJson) ?? readMeta(r.meta);

  const rawStatus = typeof r.status === 'string' ? r.status.trim().toLowerCase() : '';
  const status: ProjectStatus =
    VALID_STATUSES.has(rawStatus as ProjectStatus)
      ? (rawStatus as ProjectStatus)
      : LEGACY_STATUS_MAP[rawStatus] ?? 'activa';

  const rawCategory = r.category ?? meta?.category;
  const category: ProjectCategory = normalizeProjectCategoryName(rawCategory) || 'otro';

  const milestones = parseMilestones(r.milestones ?? r.checklist ?? r.checklistJson);

  const rawLinkedGoal = r.linkedSavingsGoalId ?? meta?.linkedSavingsGoalId;
  const linkedSavingsGoalId =
    typeof rawLinkedGoal === 'string' && rawLinkedGoal.trim()
      ? rawLinkedGoal.trim().slice(0, 120)
      : undefined;

  const rawMode = r.progressMode ?? meta?.progressMode;
  let progressMode: ProjectProgressMode;
  if (typeof rawMode === 'string' && VALID_PROGRESS_MODES.has(rawMode as ProjectProgressMode)) {
    progressMode = rawMode as ProjectProgressMode;
  } else if (linkedSavingsGoalId) {
    progressMode = 'linked_savings';
  } else if (milestones.length > 0) {
    progressMode = 'milestones';
  } else {
    progressMode = 'manual';
  }

  const progressPct = toOptionalPct(r.progressPct ?? meta?.progressPct);
  const currentValue = toOptionalNonNegativeNumber(r.currentValue ?? meta?.currentValue);
  const targetValue = toOptionalNonNegativeNumber(r.targetValue ?? meta?.targetValue);
  const rawUnit = r.unit ?? meta?.unit;
  const unit = typeof rawUnit === 'string' ? rawUnit.trim().slice(0, 24) : '';

  const rawPriority = r.priority;
  const priority: ProjectPriority =
    typeof rawPriority === 'string' && VALID_PRIORITIES.has(rawPriority as ProjectPriority)
      ? (rawPriority as ProjectPriority)
      : 'media';

  const legacyStackRaw = parseMaybeJson(r.stackJson);
  const stack = parseStringList(
    r.stack ??
      meta?.stack ??
      (Array.isArray(legacyStackRaw) ? legacyStackRaw : undefined),
    20,
    40,
  );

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
    title,
    description: typeof r.description === 'string' ? r.description.slice(0, 2000) : '',
    category,
    status,
    targetDate: normalizeTargetDate(r.targetDate ?? meta?.targetDate),
    progressMode,
    ...(progressPct !== undefined ? { progressPct } : {}),
    ...(currentValue !== undefined ? { currentValue } : {}),
    ...(targetValue !== undefined && targetValue > 0 ? { targetValue } : {}),
    ...(unit ? { unit } : {}),
    ...(linkedSavingsGoalId ? { linkedSavingsGoalId } : {}),
    milestones,
    notes: typeof r.notes === 'string' ? r.notes.slice(0, 20000) : '',
    createdAt,
    updatedAt,
    priority,
    stack,
    localPath: typeof r.localPath === 'string' ? r.localPath.trim().slice(0, 1024) : '',
    repoUrl: typeof r.repoUrl === 'string' ? r.repoUrl.trim().slice(0, 2048) : '',
    liveUrl: typeof r.liveUrl === 'string' ? r.liveUrl.trim().slice(0, 2048) : '',
    nextAction: typeof r.nextAction === 'string' ? r.nextAction.trim().slice(0, 300) : '',
  };
}

export function normalizeProjectList(raw: unknown): PersonalProject[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map(normalizeProject)
    .filter((project): project is PersonalProject => project !== null);
}

function serializeProjectMeta(project: PersonalProject): string {
  return JSON.stringify({
    __depaProjectMeta: 1,
    category: project.category,
    targetDate: project.targetDate ?? null,
    progressMode: project.progressMode,
    progressPct: project.progressPct ?? null,
    currentValue: project.currentValue ?? null,
    targetValue: project.targetValue ?? null,
    unit: project.unit ?? '',
    linkedSavingsGoalId: project.linkedSavingsGoalId ?? null,
    stack: project.stack ?? [],
  });
}

export async function loadProjects(): Promise<PersonalProject[]> {
  if (!isTauriEnv()) {
    if (typeof window === 'undefined') {
      clearStorageLoadFailure('projects');
      return [];
    }
    try {
      const raw = window.localStorage.getItem(LS_PROJECTS_KEY);
      if (!raw) {
        clearStorageLoadFailure('projects');
        return [];
      }
      const parsed = normalizeProjectList(JSON.parse(raw));
      clearStorageLoadFailure('projects');
      return parsed;
    } catch (error) {
      recordStorageLoadFailure('projects', error);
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
    if (rows.length > 0) {
      const normalized = normalizeProjectList(rows);
      // Mantiene el espejo de localStorage alineado para el respaldo JSON automático.
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(LS_PROJECTS_KEY, JSON.stringify(normalized));
        } catch {
          // Ignorar si localStorage no está disponible.
        }
      }
      clearStorageLoadFailure('projects');
      return normalized;
    }

    // Primera ejecución en Tauri: migra el espejo de localStorage si existe.
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(LS_PROJECTS_KEY);
        if (raw) {
          const parsed = normalizeProjectList(JSON.parse(raw));
          clearStorageLoadFailure('projects');
          return parsed;
        }
      } catch (mirrorError) {
        recordStorageLoadFailure('projects', mirrorError);
        return [];
      }
    }
    clearStorageLoadFailure('projects');
    return [];
  } catch (error) {
    console.error('Error cargando proyectos desde SQLite:', error);
    recordStorageLoadFailure('projects', error);
    return [];
  }
}

export async function saveProjects(projects: PersonalProject[]): Promise<StorageWriteResult> {
  try {
    assertStorageLoadSucceeded('projects');
  } catch (error) {
    return { success: false, error };
  }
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
    const result = await enqueueSqliteSave(async () => {
      const db = await getDb();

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
            project.title,
            project.description,
            serializeProjectMeta(project),
            project.status,
            project.priority ?? 'media',
            project.localPath ?? '',
            project.repoUrl ?? '',
            project.liveUrl ?? '',
            project.nextAction ?? '',
            JSON.stringify(project.milestones),
            project.notes,
            project.createdAt,
            project.updatedAt,
          ],
        );
      }

      // Purga de huérfanos al final: si el guardado falla antes, no se pierden filas.
      await deleteSqliteOrphans(
        db,
        'personal_projects',
        'id',
        projects.map((project) => project.id),
      );
    });
    if (!result.success) console.error('Error guardando proyectos en SQLite:', result.error);
    return result;
  } catch (error) {
    console.error('Error guardando proyectos en SQLite:', error);
    return { success: false, error };
  }
}
