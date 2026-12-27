import { enqueueSqliteSave, getDb, withSqliteRetry } from './sqlite';
import {
  assertStorageLoadSucceeded,
  clearStorageLoadFailure,
  recordStorageLoadFailure,
} from './storageHealth';
import type {
  Note,
  StudyCheckpoint,
  StudyCourse,
  StudyCourseModality,
  StudyCourseProvider,
  StudyCourseStatus,
  StudyCoursesData,
  StudyItem,
  StudySession,
  StudyTrack,
  StudyTrackStatus,
} from './types';

export const STUDY_COURSES_STORAGE_KEY = 'depa.studies.courses.v1';
export const STUDY_COURSES_CHANGE_EVENT = 'depa:study-courses-changed';
export const STUDY_COURSES_SQLITE_KEY = 'study_courses_v1';

export const STUDY_TRACK_STATUSES: readonly StudyTrackStatus[] = [
  'active',
  'paused',
  'completed',
  'pending',
];

export const STUDY_COURSE_PROVIDERS: readonly StudyCourseProvider[] = [
  'codigofacilito',
  'lectura',
  'musica',
  'otro',
];

export const STUDY_COURSE_MODALITIES: readonly StudyCourseModality[] = [
  'live_max',
  'recorded',
  'practice',
];

export const STUDY_COURSE_STATUSES: readonly StudyCourseStatus[] = [
  'active',
  'paused',
  'completed',
  'pending',
];

export const STUDY_PROVIDER_LABELS: Record<StudyCourseProvider, string> = {
  codigofacilito: 'CodigoFacilito',
  lectura: 'Lectura',
  musica: 'Música',
  otro: 'Otro',
};

export const STUDY_MODALITY_LABELS: Record<StudyCourseModality, string> = {
  live_max: 'Clase en vivo / Live MAX',
  recorded: 'Grabado / a tu ritmo',
  practice: 'Práctica',
};

export const STUDY_COURSE_STATUS_LABELS: Record<StudyCourseStatus, string> = {
  active: 'Activo',
  paused: 'Pausado',
  completed: 'Completado',
  pending: 'Pendiente',
};

export const STUDY_TRACK_STATUS_LABELS: Record<StudyTrackStatus, string> = {
  active: 'Activa',
  paused: 'Pausada',
  completed: 'Completada',
  pending: 'Pendiente',
};

export const STUDY_PROVIDER_TAGS: Record<StudyCourseProvider, string> = {
  codigofacilito: 'CodigoFacilito',
  lectura: 'Lectura',
  musica: 'Musica',
  otro: 'Estudio',
};

export interface StudyCoursesWriteResult {
  success: boolean;
  error?: unknown;
}

export interface CourseProgress {
  done: number;
  total: number;
  percent: number;
  source: 'checkpoints' | 'manual';
  nextCheckpoint?: StudyCheckpoint;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function toSafeString(value: unknown, maxLength: number): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function toOptionalString(value: unknown, maxLength: number): string | undefined {
  const clean = toSafeString(value, maxLength);
  return clean ? clean : undefined;
}

export function isStudyDateKey(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function localStudyDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function clampProgress(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return undefined;
  return Math.max(0, Math.min(100, Math.round(parsed)));
}

function isTauriEnv(): boolean {
  return (
    typeof window !== 'undefined' &&
    ('__TAURI_INTERNALS__' in window || '__TAURI__' in window)
  );
}

function toPositiveTimestamp(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;
}

export function emptyStudyCoursesData(): StudyCoursesData {
  return { tracks: [], courses: [], checkpoints: [], sessions: [] };
}

export function normalizeStudyTrack(raw: unknown): StudyTrack | null {
  if (!isRecord(raw)) return null;
  const id = toSafeString(raw.id, 120);
  const title = toSafeString(raw.title, 120);
  if (!id || !title) return null;
  const status = STUDY_TRACK_STATUSES.includes(raw.status as StudyTrackStatus)
    ? (raw.status as StudyTrackStatus)
    : 'active';
  const description = toOptionalString(raw.description, 600);
  const targetDate = isStudyDateKey(raw.targetDate) ? raw.targetDate : undefined;
  return {
    id,
    title,
    ...(description ? { description } : {}),
    status,
    ...(targetDate ? { targetDate } : {}),
  };
}

export function normalizeStudyCourse(raw: unknown): StudyCourse | null {
  if (!isRecord(raw)) return null;
  const id = toSafeString(raw.id, 120);
  const title = toSafeString(raw.title, 160);
  if (!id || !title) return null;
  const provider = STUDY_COURSE_PROVIDERS.includes(raw.provider as StudyCourseProvider)
    ? (raw.provider as StudyCourseProvider)
    : 'otro';
  const modality = STUDY_COURSE_MODALITIES.includes(raw.modality as StudyCourseModality)
    ? (raw.modality as StudyCourseModality)
    : 'recorded';
  const status = STUDY_COURSE_STATUSES.includes(raw.status as StudyCourseStatus)
    ? (raw.status as StudyCourseStatus)
    : 'pending';
  const trackId = toOptionalString(raw.trackId, 120);
  const scheduleHint = toOptionalString(raw.scheduleHint, 180);
  const manualProgress = clampProgress(raw.manualProgress);
  const updatedAt = toPositiveTimestamp(raw.updatedAt, Date.now());
  return {
    id,
    ...(trackId ? { trackId } : {}),
    title,
    provider,
    modality,
    status,
    ...(scheduleHint ? { scheduleHint } : {}),
    ...(manualProgress !== undefined ? { manualProgress } : {}),
    updatedAt,
  };
}

export function normalizeStudyCheckpoint(raw: unknown, fallbackOrder = 0): StudyCheckpoint | null {
  if (!isRecord(raw)) return null;
  const id = toSafeString(raw.id, 120);
  const courseId = toSafeString(raw.courseId, 120);
  const title = toSafeString(raw.title, 180);
  if (!id || !courseId || !title) return null;
  const rawOrder = Number(raw.order);
  const order = Number.isFinite(rawOrder) && rawOrder >= 0 ? Math.round(rawOrder) : fallbackOrder;
  const completed = raw.completed === true;
  const completedAt =
    completed && typeof raw.completedAt === 'number' && Number.isFinite(raw.completedAt) && raw.completedAt > 0
      ? raw.completedAt
      : undefined;
  const linkedTaskId = toOptionalString(raw.linkedTaskId, 120);
  return {
    id,
    courseId,
    title,
    order,
    completed,
    ...(completedAt !== undefined ? { completedAt } : {}),
    ...(linkedTaskId ? { linkedTaskId } : {}),
  };
}

export function normalizeStudySession(raw: unknown): StudySession | null {
  if (!isRecord(raw)) return null;
  const id = toSafeString(raw.id, 120);
  const courseId = toSafeString(raw.courseId, 120);
  if (!id || !courseId) return null;
  const rawMinutes = Number(raw.minutes);
  const minutes =
    Number.isFinite(rawMinutes) && rawMinutes > 0
      ? Math.min(1440, Math.max(1, Math.round(rawMinutes)))
      : 30;
  const date = isStudyDateKey(raw.date) ? raw.date : localStudyDateKey();
  const summary = toSafeString(raw.summary, 2000);
  const checkpointId = toOptionalString(raw.checkpointId, 120);
  const nextStep = toOptionalString(raw.nextStep, 500);
  const linkedNoteId = toOptionalString(raw.linkedNoteId, 120);
  return {
    id,
    courseId,
    ...(checkpointId ? { checkpointId } : {}),
    date,
    minutes,
    summary,
    ...(nextStep ? { nextStep } : {}),
    ...(linkedNoteId ? { linkedNoteId } : {}),
  };
}

export function normalizeStudyCoursesData(raw: unknown): StudyCoursesData {
  if (!isRecord(raw)) return emptyStudyCoursesData();

  const seenTracks = new Set<string>();
  const tracks: StudyTrack[] = [];
  if (Array.isArray(raw.tracks)) {
    for (const entry of raw.tracks) {
      const normalized = normalizeStudyTrack(entry);
      if (!normalized || seenTracks.has(normalized.id)) continue;
      seenTracks.add(normalized.id);
      tracks.push(normalized);
    }
  }

  const seenCourses = new Set<string>();
  const courses: StudyCourse[] = [];
  if (Array.isArray(raw.courses)) {
    for (const entry of raw.courses) {
      const normalized = normalizeStudyCourse(entry);
      if (!normalized || seenCourses.has(normalized.id)) continue;
      seenCourses.add(normalized.id);
      courses.push(normalized);
    }
  }

  const seenCheckpoints = new Set<string>();
  const checkpoints: StudyCheckpoint[] = [];
  if (Array.isArray(raw.checkpoints)) {
    raw.checkpoints.forEach((entry, index) => {
      const normalized = normalizeStudyCheckpoint(entry, index + 1);
      if (!normalized || seenCheckpoints.has(normalized.id)) return;
      if (!seenCourses.has(normalized.courseId)) return;
      seenCheckpoints.add(normalized.id);
      checkpoints.push(normalized);
    });
  }

  const seenSessions = new Set<string>();
  const sessions: StudySession[] = [];
  if (Array.isArray(raw.sessions)) {
    for (const entry of raw.sessions) {
      const normalized = normalizeStudySession(entry);
      if (!normalized || seenSessions.has(normalized.id)) continue;
      if (!seenCourses.has(normalized.courseId)) continue;
      seenSessions.add(normalized.id);
      sessions.push(normalized);
    }
  }

  return { tracks, courses, checkpoints, sessions };
}

function detectLegacyProvider(study: StudyItem): StudyCourseProvider {
  const haystack = `${study.platform} ${study.title} ${study.description}`.toLocaleLowerCase('es');
  if (haystack.includes('codigo') && haystack.includes('facilito')) return 'codigofacilito';
  if (haystack.includes('codigofacilito')) return 'codigofacilito';
  if (haystack.includes('violin') || haystack.includes('violín') || haystack.includes('musica') || haystack.includes('música')) {
    return 'musica';
  }
  if (haystack.includes('lectura') || haystack.includes('libro')) return 'lectura';
  return 'otro';
}

function mapLegacyStatus(status: StudyItem['status']): StudyCourseStatus {
  if (status === 'en_curso') return 'active';
  if (status === 'completado') return 'completed';
  if (status === 'pausado') return 'paused';
  return 'pending';
}

export function migrateLegacyStudiesToCourses(studies: StudyItem[]): StudyCoursesData {
  const data = emptyStudyCoursesData();
  const seen = new Set<string>();
  for (const study of studies) {
    if (!study || study.kind !== 'course') continue;
    const id = `legacy-${study.id}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const provider = detectLegacyProvider(study);
    data.courses.push({
      id,
      title: toSafeString(study.title, 160) || 'Curso',
      provider,
      modality: 'recorded',
      status: mapLegacyStatus(study.status),
      ...(toOptionalString(study.period, 180) ? { scheduleHint: toOptionalString(study.period, 180) } : {}),
      ...(clampProgress(study.progress) !== undefined
        ? { manualProgress: clampProgress(study.progress) }
        : {}),
      updatedAt: toPositiveTimestamp(study.updatedAt, Date.now()),
    });
  }
  return data;
}

export function getCourseCheckpoints(data: StudyCoursesData, courseId: string): StudyCheckpoint[] {
  return data.checkpoints
    .filter((checkpoint) => checkpoint.courseId === courseId)
    .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title, 'es'));
}

export function getCourseProgress(course: StudyCourse, checkpoints: StudyCheckpoint[]): CourseProgress {
  if (checkpoints.length > 0) {
    const done = checkpoints.filter((checkpoint) => checkpoint.completed).length;
    const total = checkpoints.length;
    return {
      done,
      total,
      percent: Math.round((done / total) * 100),
      source: 'checkpoints',
      nextCheckpoint: checkpoints.find((checkpoint) => !checkpoint.completed),
    };
  }
  const fallback =
    course.manualProgress !== undefined
      ? course.manualProgress
      : course.status === 'completed'
        ? 100
        : 0;
  return {
    done: 0,
    total: 0,
    percent: Math.max(0, Math.min(100, Math.round(fallback))),
    source: 'manual',
  };
}

export function getCourseMinutes(data: StudyCoursesData, courseId: string): number {
  return data.sessions
    .filter((session) => session.courseId === courseId)
    .reduce((total, session) => total + session.minutes, 0);
}

export function getMonthlyMinutes(data: StudyCoursesData, monthKey: string): number {
  return data.sessions
    .filter((session) => session.date.startsWith(monthKey))
    .reduce((total, session) => total + session.minutes, 0);
}

export function compareSessionsNewestFirst(a: StudySession, b: StudySession): number {
  return b.date.localeCompare(a.date) || b.minutes - a.minutes;
}

export function getCourseSessions(data: StudyCoursesData, courseId: string): StudySession[] {
  return data.sessions
    .filter((session) => session.courseId === courseId)
    .sort(compareSessionsNewestFirst);
}

export function getLastCourseSession(data: StudyCoursesData, courseId: string): StudySession | undefined {
  return getCourseSessions(data, courseId)[0];
}

export function dateKeyToTimestamp(dateKey: string): number {
  if (!isStudyDateKey(dateKey)) return 0;
  const [year, month, day] = dateKey.split('-').map(Number);
  const parsed = new Date(year, month - 1, day, 12, 0, 0, 0);
  return Number.isNaN(parsed.getTime()) ? 0 : parsed.getTime();
}

export function getCourseLastActivityAt(data: StudyCoursesData, course: StudyCourse): number {
  const lastSession = getLastCourseSession(data, course.id);
  const sessionTs = lastSession ? dateKeyToTimestamp(lastSession.date) : 0;
  return Math.max(sessionTs, course.updatedAt);
}

export function getTrackCourses(data: StudyCoursesData, trackId: string): StudyCourse[] {
  return data.courses.filter((course) => course.trackId === trackId);
}

export function getOverallAverageProgress(data: StudyCoursesData): number {
  if (data.courses.length === 0) return 0;
  const total = data.courses.reduce(
    (sum, course) =>
      sum + getCourseProgress(course, getCourseCheckpoints(data, course.id)).percent,
    0,
  );
  return Math.round(total / data.courses.length);
}

export function getTrackAverageProgress(data: StudyCoursesData, trackId: string): number {
  const trackCourses = getTrackCourses(data, trackId);
  if (trackCourses.length === 0) return 0;
  const total = trackCourses.reduce(
    (sum, course) =>
      sum + getCourseProgress(course, getCourseCheckpoints(data, course.id)).percent,
    0,
  );
  return Math.round(total / trackCourses.length);
}

export function formatStudyMinutes(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return '0 min';
  const rounded = Math.round(minutes);
  const hours = Math.floor(rounded / 60);
  const rest = rounded % 60;
  if (hours <= 0) return `${rest} min`;
  if (rest === 0) return `${hours} h`;
  return `${hours} h ${rest} min`;
}

export function noteMatchesCourse(
  note: Note,
  course: StudyCourse,
  sessions: StudySession[],
): boolean {
  const providerTag = STUDY_PROVIDER_TAGS[course.provider].toLocaleLowerCase('es');
  if (note.tags.some((tag) => tag.toLocaleLowerCase('es') === providerTag)) return true;
  return sessions.some(
    (session) => session.courseId === course.id && session.linkedNoteId === note.id,
  );
}

function readLocalStudyCoursesData(): StudyCoursesData | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STUDY_COURSES_STORAGE_KEY);
    if (raw === null) return null;
    const parsed = normalizeStudyCoursesData(JSON.parse(raw));
    clearStorageLoadFailure('study_courses');
    return parsed;
  } catch (error) {
    recordStorageLoadFailure('study_courses', error);
    return null;
  }
}

export function loadStudyCoursesDataSync(): StudyCoursesData {
  return readLocalStudyCoursesData() ?? emptyStudyCoursesData();
}

export async function loadStudyCoursesData(): Promise<StudyCoursesData> {
  const local = readLocalStudyCoursesData();
  if (local !== null) return local;

  if (!isTauriEnv()) {
    if (typeof window === 'undefined') clearStorageLoadFailure('study_courses');
    return emptyStudyCoursesData();
  }

  try {
    const db = await getDb();
    const rows = await withSqliteRetry(() =>
      db.select<{ value: string }[]>(
        'SELECT value FROM app_prefs WHERE key = $1',
        [STUDY_COURSES_SQLITE_KEY],
      ),
    );
    const raw = rows[0]?.value;
    if (!raw) {
      clearStorageLoadFailure('study_courses');
      return emptyStudyCoursesData();
    }
    const parsed = normalizeStudyCoursesData(JSON.parse(raw));
    clearStorageLoadFailure('study_courses');
    return parsed;
  } catch (error) {
    console.error('Error cargando cursos y rutas desde SQLite:', error);
    recordStorageLoadFailure('study_courses', error);
    return emptyStudyCoursesData();
  }
}

export async function saveStudyCoursesData(
  data: StudyCoursesData,
): Promise<StudyCoursesWriteResult> {
  try {
    assertStorageLoadSucceeded('study_courses');
  } catch (error) {
    return { success: false, error };
  }
  const normalized = normalizeStudyCoursesData(data);
  const serialized = JSON.stringify(normalized);

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STUDY_COURSES_STORAGE_KEY, serialized);
      window.dispatchEvent(new Event(STUDY_COURSES_CHANGE_EVENT));
    } catch (error) {
      if (!isTauriEnv()) return { success: false, error };
    }
  }

  if (!isTauriEnv()) {
    if (typeof window === 'undefined') {
      return { success: false, error: new Error('El almacenamiento local no está disponible.') };
    }
    return { success: true };
  }

  try {
    const result = await enqueueSqliteSave(async () => {
      const db = await getDb();
      await db.execute(
        `INSERT INTO app_prefs (key, value) VALUES ($1, $2)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
        [STUDY_COURSES_SQLITE_KEY, serialized],
      );
    });
    if (!result.success) console.error('Error guardando cursos y rutas en SQLite:', result.error);
    return result;
  } catch (error) {
    console.error('Error guardando cursos y rutas en SQLite:', error);
    return { success: false, error };
  }
}
