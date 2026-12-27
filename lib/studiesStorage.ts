import { deleteSqliteOrphans, enqueueSqliteSave, getDb, withSqliteRetry } from './sqlite';
import {
  assertStorageLoadSucceeded,
  clearStorageLoadFailure,
  recordStorageLoadFailure,
} from './storageHealth';
import type { StudyItem, StudyKind, StudyStatus } from './types';

export const LS_STUDIES_KEY = 'depa.studies.v1';

const VALID_KINDS: ReadonlySet<StudyKind> = new Set(['course', 'university', 'note']);
const VALID_STATUSES: ReadonlySet<StudyStatus> = new Set([
  'pendiente',
  'en_curso',
  'completado',
  'pausado',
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

function clampProgress(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function parseTags(raw: unknown): string[] {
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

  return Array.from(
    new Set(
      values
        .map((tag) => (typeof tag === 'string' ? tag.trim().replace(/^#/, '').slice(0, 24) : ''))
        .filter(Boolean),
    ),
  ).slice(0, 12);
}

export function normalizeStudy(raw: unknown): StudyItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;

  const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim() : '';
  if (!id) return null;

  const title = typeof r.title === 'string' ? r.title.trim().slice(0, 160) : '';
  if (!title) return null;

  const kind: StudyKind = VALID_KINDS.has(r.kind as StudyKind)
    ? (r.kind as StudyKind)
    : 'course';
  const status: StudyStatus = VALID_STATUSES.has(r.status as StudyStatus)
    ? (r.status as StudyStatus)
    : 'pendiente';

  const rawGrade = Number(r.grade);
  const grade =
    r.grade !== null && r.grade !== undefined && Number.isFinite(rawGrade) && rawGrade >= 0
      ? rawGrade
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
    kind,
    title,
    description: typeof r.description === 'string' ? r.description.slice(0, 2000) : '',
    status,
    platform: typeof r.platform === 'string' ? r.platform.trim().slice(0, 120) : '',
    instructor: typeof r.instructor === 'string' ? r.instructor.trim().slice(0, 120) : '',
    url: typeof r.url === 'string' ? r.url.trim().slice(0, 2048) : '',
    progress: clampProgress(r.progress),
    institution: typeof r.institution === 'string' ? r.institution.trim().slice(0, 120) : '',
    period: typeof r.period === 'string' ? r.period.trim().slice(0, 80) : '',
    grade,
    content: typeof r.content === 'string' ? r.content.slice(0, 20000) : '',
    tags: parseTags(r.tags ?? r.tagsJson),
    createdAt,
    updatedAt,
  };
}

function normalizeList(raw: unknown): StudyItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(normalizeStudy).filter((study): study is StudyItem => study !== null);
}

export async function loadStudies(): Promise<StudyItem[]> {
  if (!isTauriEnv()) {
    if (typeof window === 'undefined') {
      clearStorageLoadFailure('studies');
      return [];
    }
    try {
      const raw = window.localStorage.getItem(LS_STUDIES_KEY);
      if (!raw) {
        clearStorageLoadFailure('studies');
        return [];
      }
      const parsed = normalizeList(JSON.parse(raw));
      clearStorageLoadFailure('studies');
      return parsed;
    } catch (error) {
      recordStorageLoadFailure('studies', error);
      return [];
    }
  }

  try {
    const db = await getDb();
    const rows = await withSqliteRetry(() =>
      db.select<Record<string, unknown>[]>(
        'SELECT * FROM study_items ORDER BY updatedAt DESC',
      ),
    );
    if (rows.length > 0) {
      clearStorageLoadFailure('studies');
      return normalizeList(rows);
    }

    // Primera ejecución en Tauri: migra el espejo de localStorage si existe.
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(LS_STUDIES_KEY);
        if (raw) {
          const parsed = normalizeList(JSON.parse(raw));
          clearStorageLoadFailure('studies');
          return parsed;
        }
      } catch (mirrorError) {
        recordStorageLoadFailure('studies', mirrorError);
        return [];
      }
    }
    clearStorageLoadFailure('studies');
    return [];
  } catch (error) {
    console.error('Error cargando estudios desde SQLite:', error);
    recordStorageLoadFailure('studies', error);
    return [];
  }
}

export async function saveStudies(studies: StudyItem[]): Promise<StorageWriteResult> {
  try {
    assertStorageLoadSucceeded('studies');
  } catch (error) {
    return { success: false, error };
  }
  // Mirror to localStorage even in Tauri: the automatic backup reads localStorage.
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LS_STUDIES_KEY, JSON.stringify(studies));
    } catch (error) {
      if (!isTauriEnv()) return { success: false, error };
    }
  }

  if (!isTauriEnv()) return { success: true };

  try {
    const result = await enqueueSqliteSave(async () => {
      const db = await getDb();

      for (const study of studies) {
        await db.execute(
          `INSERT INTO study_items (
             id, kind, title, description, status, platform, instructor, url, progress,
             institution, period, grade, content, tagsJson, createdAt, updatedAt
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
           ON CONFLICT(id) DO UPDATE SET
             kind = excluded.kind,
             title = excluded.title,
             description = excluded.description,
             status = excluded.status,
             platform = excluded.platform,
             instructor = excluded.instructor,
             url = excluded.url,
             progress = excluded.progress,
             institution = excluded.institution,
             period = excluded.period,
             grade = excluded.grade,
             content = excluded.content,
             tagsJson = excluded.tagsJson,
             updatedAt = excluded.updatedAt`,
          [
            study.id,
            study.kind,
            study.title,
            study.description,
            study.status,
            study.platform,
            study.instructor,
            study.url,
            study.progress,
            study.institution,
            study.period,
            study.grade,
            study.content,
            JSON.stringify(study.tags),
            study.createdAt,
            study.updatedAt,
          ],
        );
      }

      // Purga de huérfanos al final: si el guardado falla antes, no se pierden filas.
      await deleteSqliteOrphans(db, 'study_items', 'id', studies.map((study) => study.id));
    });
    if (!result.success) console.error('Error guardando estudios en SQLite:', result.error);
    return result;
  } catch (error) {
    console.error('Error guardando estudios en SQLite:', error);
    return { success: false, error };
  }
}
