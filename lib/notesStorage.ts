import type { Note, NoteChecklistItem, NoteColorId } from './types';
import { enqueueSqliteWrite, getDb, withSqliteRetry } from './sqlite'; // 👈 IMPORTAMOS LA CONEXIÓN OFICIAL

const VALID_COLORS: NoteColorId[] = ['default', 'mint', 'amber', 'coral', 'sky', 'lavender'];
export const LS_NOTES_KEY = 'depa_notes_v1';

function isTauriEnv(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export function normalizeNote(raw: unknown): Note | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;

  const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim() : '';
  if (!id) return null;

  const title = typeof r.title === 'string' ? r.title.trim().slice(0, 120) : '';
  const content = typeof r.content === 'string' ? r.content.slice(0, 10000) : '';

  let rawChecklist: unknown[] = [];
  if (Array.isArray(r.checklist)) {
    rawChecklist = r.checklist;
  } else if (typeof r.checklistJson === 'string') {
    try {
      const parsed = JSON.parse(r.checklistJson);
      if (Array.isArray(parsed)) rawChecklist = parsed;
    } catch {
      rawChecklist = [];
    }
  }

  const checklist: NoteChecklistItem[] = rawChecklist
    .map((item, idx) => {
      if (!item || typeof item !== 'object') return null;
      const it = item as Record<string, unknown>;
      const text = typeof it.text === 'string' ? it.text.trim().slice(0, 300) : '';
      if (!text) return null;
      const itemId =
        typeof it.id === 'string' && it.id.trim() ? it.id.trim() : `${id}-item-${idx}`;
      return {
        id: itemId,
        text,
        done: Boolean(it.done),
      };
    })
    .filter((x): x is NoteChecklistItem => x !== null);

  if (!title && !content.trim() && checklist.length === 0) {
    return null;
  }

  let rawTags: unknown[] = [];
  if (Array.isArray(r.tags)) {
    rawTags = r.tags;
  } else if (typeof r.tagsJson === 'string') {
    try {
      const parsed = JSON.parse(r.tagsJson);
      if (Array.isArray(parsed)) rawTags = parsed;
    } catch {
      rawTags = [];
    }
  }

  const tags = Array.from(
    new Set(
      rawTags
        .map((t) => (typeof t === 'string' ? t.trim().replace(/^#/, '').slice(0, 24) : ''))
        .filter(Boolean)
    )
  ).slice(0, 10);

  const color: NoteColorId = VALID_COLORS.includes(r.color as NoteColorId)
    ? (r.color as NoteColorId)
    : 'default';

  const now = Date.now();
  const createdAt = typeof r.createdAt === 'number' && r.createdAt > 0 ? r.createdAt : now;
  const updatedAt = typeof r.updatedAt === 'number' && r.updatedAt > 0 ? r.updatedAt : createdAt;

  return {
    id,
    title,
    content,
    checklist,
    isChecklist: Boolean(r.isChecklist),
    color,
    pinned: Boolean(r.pinned),
    archived: Boolean(r.archived),
    tags,
    createdAt,
    updatedAt,
  };
}

export async function loadNotes(): Promise<Note[]> {
  if (!isTauriEnv()) {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(LS_NOTES_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.map(normalizeNote).filter((n): n is Note => n !== null);
    } catch {
      return [];
    }
  }

  try {
    const db = await getDb(); // 👈 USAMOS LA CONEXIÓN OFICIAL
    const rows = await withSqliteRetry(() =>
      db.select<Record<string, unknown>[]>(
        'SELECT * FROM notes ORDER BY pinned DESC, updatedAt DESC'
      ),
    );
    return rows.map(normalizeNote).filter((n): n is Note => n !== null);
  } catch (err) {
    console.error('Error cargando notas desde SQLite:', err);
    return [];
  }
}

export async function saveNotes(notes: Note[]): Promise<void> {
  if (!isTauriEnv()) {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(LS_NOTES_KEY, JSON.stringify(notes));
    }
    return;
  }

  try {
    await enqueueSqliteWrite(async () => {
      const db = await getDb(); // 👈 USAMOS LA CONEXIÓN OFICIAL

      if (notes.length === 0) {
        await db.execute('DELETE FROM notes');
        return;
      }

      const placeholders = notes.map((_, i) => `$${i + 1}`).join(', ');
      await db.execute(
        `DELETE FROM notes WHERE id NOT IN (${placeholders})`,
        notes.map((n) => n.id)
      );

      for (const note of notes) {
        await db.execute(
          `INSERT INTO notes (
            id, title, content, checklistJson, isChecklist, color, pinned, archived, tagsJson, createdAt, updatedAt
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
          ON CONFLICT(id) DO UPDATE SET
            title = excluded.title,
            content = excluded.content,
            checklistJson = excluded.checklistJson,
            isChecklist = excluded.isChecklist,
            color = excluded.color,
            pinned = excluded.pinned,
            archived = excluded.archived,
            tagsJson = excluded.tagsJson,
            updatedAt = excluded.updatedAt`,
          [
            note.id,
            note.title,
            note.content,
            JSON.stringify(note.checklist),
            note.isChecklist ? 1 : 0,
            note.color,
            note.pinned ? 1 : 0,
            note.archived ? 1 : 0,
            JSON.stringify(note.tags),
            note.createdAt,
            note.updatedAt,
          ]
        );
      }
    });
  } catch (err) {
    console.error('Error guardando notas en SQLite:', err);
  }
}