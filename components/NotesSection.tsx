'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { NOTE_COLOR, NOTE_COLORS } from '@/lib/config';
import { loadNotes, normalizeNote, saveNotes } from '@/lib/notesStorage';
import { useData, useGrocery, useToast } from '@/state/AppProvider';
import type { Note, NoteChecklistItem, NoteColorId } from '@/lib/types';

function uid(prefix = 'note'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function getCardSurfaceClass(colorId: NoteColorId): string {
  return NOTE_COLOR.get(colorId)?.surface ?? 'bg-surface-2/80 border-line';
}

export function NotesSection() {
  const { addItem } = useData();
  const { addPantryItem, pantryItems } = useGrocery();
  const { showToast } = useToast();

  const [notes, setNotes] = useState<Note[]>([]);
  const [loaded, setLoaded] = useState(false);

  // Filtros y búsqueda
  const [query, setQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState<string>('ALL');
  const [viewArchive, setViewArchive] = useState(false);

  // Compositor rápido superior
  const [composerOpen, setComposerOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [draftIsChecklist, setDraftIsChecklist] = useState(false);
  const [draftChecklist, setDraftChecklist] = useState<NoteChecklistItem[]>([
    { id: uid('chk'), text: '', done: false },
  ]);
  const [draftColor, setDraftColor] = useState<NoteColorId>('default');
  const [draftPinned, setDraftPinned] = useState(false);
  const [draftTags, setDraftTags] = useState<string[]>([]);
  const [draftTagInput, setDraftTagInput] = useState('');
  const composerRef = useRef<HTMLDivElement>(null);

  // Modal de edición
  const [editingNote, setEditingNote] = useState<Note | null>(null);
  const [editTagInput, setEditTagInput] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Hidratación inicial
  useEffect(() => {
    let active = true;
    loadNotes().then((data) => {
      if (!active) return;
      setNotes(data);
      setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Recargar notas cuando se restaura un respaldo
  useEffect(() => {
    const reload = () => {
      void loadNotes().then((data) => setNotes(data));
    };
    window.addEventListener('depa:restore-lifestyle-modules', reload);
    return () => window.removeEventListener('depa:restore-lifestyle-modules', reload);
  }, []);

  // Persistencia automática con debounce corto
  useEffect(() => {
    if (!loaded) return;
    const timer = window.setTimeout(() => {
      void saveNotes(notes);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [notes, loaded]);

  const resetComposer = useCallback(() => {
    setDraftTitle('');
    setDraftContent('');
    setDraftIsChecklist(false);
    setDraftChecklist([{ id: uid('chk'), text: '', done: false }]);
    setDraftColor('default');
    setDraftPinned(false);
    setDraftTags([]);
    setDraftTagInput('');
    setComposerOpen(false);
  }, []);

  const commitComposer = useCallback(() => {
    const cleanChecklist = draftChecklist
      .map((c) => ({ ...c, text: c.text.trim() }))
      .filter((c) => c.text.length > 0);

    const hasBody =
      draftTitle.trim().length > 0 ||
      (!draftIsChecklist && draftContent.trim().length > 0) ||
      (draftIsChecklist && cleanChecklist.length > 0);

    if (hasBody) {
      const now = Date.now();
      const created = normalizeNote({
        id: uid('note'),
        title: draftTitle,
        content: draftIsChecklist ? '' : draftContent,
        checklist: draftIsChecklist ? cleanChecklist : [],
        isChecklist: draftIsChecklist,
        color: draftColor,
        pinned: draftPinned,
        archived: false,
        tags: draftTags,
        createdAt: now,
        updatedAt: now,
      });
      if (created) {
        setNotes((prev) => [created, ...prev]);
      }
    }
    resetComposer();
  }, [
    draftChecklist,
    draftTitle,
    draftIsChecklist,
    draftContent,
    draftColor,
    draftPinned,
    draftTags,
    resetComposer,
  ]);

  // Cerrar y guardar compositor al hacer clic afuera
  useEffect(() => {
    if (!composerOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (composerRef.current && !composerRef.current.contains(e.target as Node)) {
        commitComposer();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [composerOpen, commitComposer]);

  const saveEditedNote = useCallback(() => {
    if (!editingNote) return;
    const cleanChecklist = editingNote.checklist
      .map((c) => ({ ...c, text: c.text.trim() }))
      .filter((c) => c.text.length > 0);

    const normalized = normalizeNote({
      ...editingNote,
      checklist: editingNote.isChecklist ? cleanChecklist : [],
      updatedAt: Date.now(),
    });

    if (normalized) {
      setNotes((prev) => prev.map((n) => (n.id === normalized.id ? normalized : n)));
    } else {
      setNotes((prev) => prev.filter((n) => n.id !== editingNote.id));
    }
    setEditingNote(null);
    setEditTagInput('');
  }, [editingNote]);

  // Tecla Escape para modal o compositor
  useEffect(() => {
    if (!editingNote && !composerOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      if (editingNote) {
        saveEditedNote();
      } else if (composerOpen) {
        commitComposer();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editingNote, composerOpen, saveEditedNote, commitComposer]);

  // Etiquetas disponibles
  const allTags = useMemo(() => {
    const set = new Set<string>();
    notes.forEach((n) => n.tags.forEach((t) => set.add(t)));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [notes]);

  const archivedCount = useMemo(() => notes.filter((n) => n.archived).length, [notes]);

  // Filtrado
  const filteredNotes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notes
      .filter((n) => Boolean(n.archived) === viewArchive)
      .filter((n) => selectedTag === 'ALL' || n.tags.includes(selectedTag))
      .filter((n) => {
        if (!q) return true;
        const inTitle = n.title.toLowerCase().includes(q);
        const inContent = n.content.toLowerCase().includes(q);
        const inTags = n.tags.some((t) => t.toLowerCase().includes(q));
        const inChecklist = n.checklist.some((c) => c.text.toLowerCase().includes(q));
        return inTitle || inContent || inTags || inChecklist;
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [notes, viewArchive, selectedTag, query]);

  const pinnedNotes = useMemo(
    () => (viewArchive ? [] : filteredNotes.filter((n) => n.pinned)),
    [filteredNotes, viewArchive],
  );

  const regularNotes = useMemo(
    () => (viewArchive ? filteredNotes : filteredNotes.filter((n) => !n.pinned)),
    [filteredNotes, viewArchive],
  );

  // Acciones sobre notas existentes
  const togglePin = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setNotes((prev) =>
      prev.map((n) =>
        n.id === id ? { ...n, pinned: !n.pinned, archived: false, updatedAt: Date.now() } : n,
      ),
    );
  };

  const toggleArchive = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setNotes((prev) =>
      prev.map((n) =>
        n.id === id ? { ...n, archived: !n.archived, pinned: false, updatedAt: Date.now() } : n,
      ),
    );
    if (editingNote?.id === id) setEditingNote(null);
  };

  const changeColor = (id: string, color: NoteColorId, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setNotes((prev) =>
      prev.map((n) => (n.id === id ? { ...n, color, updatedAt: Date.now() } : n)),
    );
    if (editingNote?.id === id) {
      setEditingNote((prev) => (prev ? { ...prev, color } : null));
    }
  };

  const deleteNote = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setNotes((prev) => prev.filter((n) => n.id !== id));
    setConfirmDeleteId(null);
    if (editingNote?.id === id) setEditingNote(null);
  };

  const toggleChecklistItem = (noteId: string, itemId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setNotes((prev) =>
      prev.map((n) => {
        if (n.id !== noteId) return n;
        const checklist = n.checklist.map((item) =>
          item.id === itemId ? { ...item, done: !item.done } : item,
        );
        return { ...n, checklist, updatedAt: Date.now() };
      }),
    );
  };

  const pendingChecklistItems = (note: Note) =>
    note.checklist.filter((item) => !item.done && item.text.trim().length > 0);

  const sendChecklistToPurchases = (note: Note, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const pending = pendingChecklistItems(note);
    if (pending.length === 0) {
      showToast('No hay ítems pendientes para enviar a Mis Compras.');
      return;
    }
    pending.forEach((item) => {
      addItem({
        name: item.text.trim(),
        price: 0,
        category: 'General',
        priority: 'media',
        purchaseUrl: '',
        quantity: 1,
        shippingCost: 0,
        notes: `Desde la nota: ${note.title.trim() || 'Sin título'}`,
        wishlist: false,
        installments: null,
        dimensions: null,
        orderNumber: '',
        options: [],
        selectedOptionId: null,
      });
    });
    showToast(
      `${pending.length} ${pending.length === 1 ? 'ítem enviado' : 'ítems enviados'} a Mis Compras`,
    );
  };

  const sendChecklistToPantry = (note: Note, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const pending = pendingChecklistItems(note);
    if (pending.length === 0) {
      showToast('No hay ítems pendientes para enviar al súper.');
      return;
    }
    const known = new Set(pantryItems.map((item) => item.name.trim().toLowerCase()));
    let added = 0;
    let skipped = 0;
    pending.forEach((item) => {
      const name = item.text.trim();
      const key = name.toLowerCase();
      if (known.has(key)) {
        skipped += 1;
        return;
      }
      known.add(key);
      addPantryItem({ name });
      added += 1;
    });
    showToast(
      `${added} ${added === 1 ? 'ítem agregado' : 'ítems agregados'} a la lista del súper${
        skipped > 0 ? ` · ${skipped} ya estaban` : ''
      }`,
    );
  };

  const addDraftTag = () => {
    const clean = draftTagInput.trim().replace(/^#/, '').slice(0, 24);
    if (clean && !draftTags.includes(clean) && draftTags.length < 10) {
      setDraftTags([...draftTags, clean]);
    }
    setDraftTagInput('');
  };

  const convertEditorMode = () => {
    if (!editingNote) return;
    if (!editingNote.isChecklist) {
      const lines = editingNote.content
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      const checklist: NoteChecklistItem[] =
        lines.length > 0
          ? lines.map((text) => ({ id: uid('chk'), text, done: false }))
          : [{ id: uid('chk'), text: '', done: false }];
      setEditingNote({ ...editingNote, isChecklist: true, checklist });
    } else {
      const content = editingNote.checklist
        .map((c) => c.text)
        .filter(Boolean)
        .join('\n');
      setEditingNote({ ...editingNote, isChecklist: false, content });
    }
  };

  const renderNoteCard = (note: Note) => {
    const doneCount = note.checklist.filter((c) => c.done).length;
    const isConfirmingDelete = confirmDeleteId === note.id;

    return (
      <article
        key={note.id}
        onClick={() => {
          setEditingNote({ ...note });
          setEditTagInput('');
          setConfirmDeleteId(null);
        }}
        className={`group break-inside-avoid rounded-2xl border p-4 transition-all hover:shadow-md cursor-pointer ${getCardSurfaceClass(
          note.color,
        )}`}
      >
        <div className="flex items-start justify-between gap-2">
          {note.title ? (
            <h3 className="font-semibold text-ink text-base leading-snug break-words">
              {note.title}
            </h3>
          ) : (
            <span className="sr-only">Nota sin título</span>
          )}
          <button
            type="button"
            onClick={(e) => togglePin(note.id, e)}
            title={note.pinned ? 'Desfijar nota' : 'Fijar arriba'}
            className={`shrink-0 rounded-lg px-2 py-1 text-xs font-medium transition ${
              note.pinned
                ? 'bg-accent text-accent-on'
                : 'opacity-0 group-hover:opacity-100 bg-surface-2 text-muted hover:text-ink'
            }`}
          >
            {note.pinned ? 'Fijada' : 'Fijar'}
          </button>
        </div>

        {/* Cuerpo de texto o Checklist */}
        {!note.isChecklist ? (
          note.content && (
            <p className="mt-2 text-sm text-ink/90 whitespace-pre-wrap break-words line-clamp-8">
              {note.content}
            </p>
          )
        ) : (
          <div className="mt-2.5 space-y-1.5">
            {note.checklist.slice(0, 8).map((item) => (
              <div
                key={item.id}
                onClick={(e) => toggleChecklistItem(note.id, item.id, e)}
                className="flex items-start gap-2 text-sm hover:bg-black/5 dark:hover:bg-white/5 rounded-md px-1 py-0.5"
              >
                <input
                  type="checkbox"
                  checked={item.done}
                  onChange={() => {}}
                  className="mt-1 h-3.5 w-3.5 rounded accent-[var(--accent)] cursor-pointer"
                />
                <span
                  className={`break-words ${
                    item.done ? 'line-through text-muted' : 'text-ink'
                  }`}
                >
                  {item.text}
                </span>
              </div>
            ))}
            {note.checklist.length > 8 && (
              <p className="text-xs text-muted pl-1">
                +{note.checklist.length - 8} ítems más...
              </p>
            )}
            {note.checklist.length > 0 && (
              <p className="text-[11px] text-muted pt-1">
                {doneCount}/{note.checklist.length} completados
              </p>
            )}
          </div>
        )}

        {/* Etiquetas */}
        {note.tags.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {note.tags.map((tag) => (
              <span
                key={tag}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedTag((curr) => (curr === tag ? 'ALL' : tag));
                }}
                className="rounded-full bg-surface-2/90 border border-line px-2 py-0.5 text-[11px] font-medium text-muted hover:text-ink"
              >
                #{tag}
              </span>
            ))}
          </div>
        )}

        {/* Barra de acciones rápidas en hover */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="mt-3 pt-2 border-t border-line/50 flex items-center justify-between gap-2 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
        >
          <div className="flex items-center gap-1">
            {NOTE_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                title={c.label}
                aria-label={`Color ${c.label}`}
                onClick={(e) => changeColor(note.id, c.id, e)}
                className={`h-4 w-4 rounded-full transition-transform hover:scale-110 ${c.dot} ${
                  note.color === c.id ? 'ring-2 ring-ink/50' : ''
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {note.isChecklist && pendingChecklistItems(note).length > 0 && (
              <>
                <button
                  type="button"
                  onClick={(e) => sendChecklistToPurchases(note, e)}
                  title="Enviar pendientes a Mis Compras"
                  className="rounded-lg px-2 py-1 text-xs text-muted hover:bg-surface-2 hover:text-ink"
                >
                  Compras
                </button>
                <button
                  type="button"
                  onClick={(e) => sendChecklistToPantry(note, e)}
                  title="Enviar pendientes a la lista del súper"
                  className="rounded-lg px-2 py-1 text-xs text-muted hover:bg-surface-2 hover:text-ink"
                >
                  Súper
                </button>
              </>
            )}
            <button
              type="button"
              onClick={(e) => toggleArchive(note.id, e)}
              className="rounded-lg px-2 py-1 text-xs text-muted hover:text-ink hover:bg-surface-2"
            >
              {note.archived ? 'Restaurar' : 'Archivar'}
            </button>

            {!isConfirmingDelete ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setConfirmDeleteId(note.id);
                }}
                className="rounded-lg px-2 py-1 text-xs text-muted hover:text-danger hover:bg-surface-2"
              >
                Eliminar
              </button>
            ) : (
              <button
                type="button"
                onClick={(e) => deleteNote(note.id, e)}
                className="rounded-lg px-2 py-1 text-xs font-semibold bg-danger text-white"
              >
                Confirmar
              </button>
            )}
          </div>
        </div>
      </article>
    );
  };

  return (
    <section className="space-y-6">
      {/* Encabezado y controles */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 sm:w-64">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar notas o etiquetas..."
            data-search-target="notes"
            className="w-full rounded-xl border border-line bg-surface-2 px-3.5 py-2 text-sm text-ink placeholder:text-muted focus:outline-none focus:border-accent"
          />
        </div>

        <div className="inline-flex rounded-xl border border-line bg-surface-2 p-1 text-xs font-medium">
          <button
            type="button"
            onClick={() => setViewArchive(false)}
            className={`rounded-lg px-3 py-1.5 transition ${
              !viewArchive ? 'bg-accent text-accent-on' : 'text-muted hover:text-ink'
            }`}
          >
            Activas ({notes.filter((n) => !n.archived).length})
          </button>
          <button
            type="button"
            onClick={() => setViewArchive(true)}
            className={`rounded-lg px-3 py-1.5 transition ${
              viewArchive ? 'bg-accent text-accent-on' : 'text-muted hover:text-ink'
            }`}
          >
            Archivadas ({archivedCount})
          </button>
        </div>
      </div>

      {/* Filtro por etiquetas */}
      {allTags.length > 0 && (
        <section className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedTag('ALL')}
            className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium border transition ${
              selectedTag === 'ALL'
                ? 'bg-accent text-accent-on border-transparent'
                : 'bg-surface-2 text-muted border-line hover:text-ink'
            }`}
          >
            Todas
          </button>
          {allTags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => setSelectedTag((curr) => (curr === tag ? 'ALL' : tag))}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium border transition ${
                selectedTag === tag
                  ? 'bg-accent text-accent-on border-transparent'
                  : 'bg-surface-2 text-muted border-line hover:text-ink'
              }`}
            >
              #{tag}
            </button>
          ))}
        </section>
      )}

      {/* Compositor rápido estilo Keep */}
      {!viewArchive && (
        <div
          ref={composerRef}
          className={`mx-auto max-w-2xl rounded-2xl border shadow-sm transition-colors ${getCardSurfaceClass(
            draftColor,
          )}`}
        >
          {!composerOpen ? (
            <div className="flex items-center justify-between gap-2 px-4 py-3">
              <button
                type="button"
                onClick={() => {
                  setDraftIsChecklist(false);
                  setComposerOpen(true);
                }}
                className="flex-1 text-left text-sm text-muted hover:text-ink"
              >
                Crear una nota...
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraftIsChecklist(true);
                  setComposerOpen(true);
                }}
                className="rounded-xl border border-line bg-surface-2 hover:bg-surface-3 px-3 py-1.5 text-xs font-medium text-ink"
              >
                + Nueva lista
              </button>
            </div>
          ) : (
            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  placeholder="Título (opcional)"
                  maxLength={120}
                  className="w-full bg-transparent text-base font-semibold text-ink placeholder:text-muted focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setDraftPinned((p) => !p)}
                  className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium border ${
                    draftPinned
                      ? 'bg-accent text-accent-on border-transparent'
                      : 'border-line bg-surface-2 text-muted hover:text-ink'
                  }`}
                >
                  {draftPinned ? 'Fijada' : 'Fijar'}
                </button>
              </div>

              {!draftIsChecklist ? (
                <textarea
                  autoFocus
                  rows={3}
                  value={draftContent}
                  onChange={(e) => setDraftContent(e.target.value)}
                  placeholder="Escribí una nota..."
                  className="w-full resize-none bg-transparent text-sm text-ink placeholder:text-muted focus:outline-none"
                />
              ) : (
                <div className="space-y-2">
                  {draftChecklist.map((item, idx) => (
                    <div key={item.id} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={item.done}
                        onChange={(e) =>
                          setDraftChecklist((prev) =>
                            prev.map((c) =>
                              c.id === item.id ? { ...c, done: e.target.checked } : c,
                            ),
                          )
                        }
                        className="h-4 w-4 rounded accent-[var(--accent)]"
                      />
                      <input
                        type="text"
                        autoFocus={idx === draftChecklist.length - 1}
                        value={item.text}
                        placeholder="Elemento de lista..."
                        onChange={(e) =>
                          setDraftChecklist((prev) =>
                            prev.map((c) =>
                              c.id === item.id ? { ...c, text: e.target.value } : c,
                            ),
                          )
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            setDraftChecklist((prev) => [
                              ...prev,
                              { id: uid('chk'), text: '', done: false },
                            ]);
                          }
                        }}
                        className="flex-1 bg-transparent text-sm text-ink placeholder:text-muted focus:outline-none"
                      />
                      {draftChecklist.length > 1 && (
                        <button
                          type="button"
                          aria-label="Quitar elemento"
                          onClick={() =>
                            setDraftChecklist((prev) => prev.filter((c) => c.id !== item.id))
                          }
                          className="text-xs text-muted hover:text-danger px-1"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      setDraftChecklist((prev) => [
                        ...prev,
                        { id: uid('chk'), text: '', done: false },
                      ])
                    }
                    className="text-xs font-medium text-muted hover:text-ink"
                  >
                    + Agregar elemento
                  </button>
                </div>
              )}

              {/* Etiquetas en borrador */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {draftTags.map((t) => (
                  <span
                    key={t}
                    className="inline-flex items-center gap-1 rounded-full bg-surface-2 border border-line px-2.5 py-0.5 text-xs text-ink"
                  >
                    #{t}
                    <button
                      type="button"
                      aria-label={`Quitar etiqueta ${t}`}
                      onClick={() => setDraftTags((prev) => prev.filter((x) => x !== t))}
                      className="text-muted hover:text-danger"
                    >
                      ×
                    </button>
                  </span>
                ))}
                <input
                  type="text"
                  value={draftTagInput}
                  onChange={(e) => setDraftTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ',') {
                      e.preventDefault();
                      addDraftTag();
                    }
                  }}
                  placeholder="+ etiqueta (Enter)"
                  className="bg-transparent text-xs text-ink placeholder:text-muted focus:outline-none w-32"
                />
              </div>

              {/* Pie del compositor */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line/60">
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1.5">
                    {NOTE_COLORS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        title={c.label}
                        aria-label={`Color ${c.label}`}
                        onClick={() => setDraftColor(c.id)}
                        className={`h-5 w-5 rounded-full ${c.dot} ${
                          draftColor === c.id ? 'ring-2 ring-ink/60' : ''
                        }`}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setDraftIsChecklist((v) => !v)}
                    className="ml-2 rounded-lg border border-line bg-surface-2 px-2.5 py-1 text-xs text-muted hover:text-ink"
                  >
                    {draftIsChecklist ? 'Modo texto' : 'Modo lista'}
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={resetComposer}
                    className="rounded-xl px-3 py-1.5 text-xs font-medium text-muted hover:text-ink"
                  >
                    Descartar
                  </button>
                  <button
                    type="button"
                    onClick={commitComposer}
                    className="rounded-xl bg-accent text-accent-on px-4 py-1.5 text-xs font-semibold"
                  >
                    Guardar
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Grilla Masonry */}
      {filteredNotes.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line p-10 text-center text-sm text-muted">
          {viewArchive
            ? 'No tenés notas archivadas.'
            : query || selectedTag !== 'ALL'
              ? 'No hay notas que coincidan con tu búsqueda.'
              : 'Todavía no creaste ninguna nota. Usá el cuadro de arriba para empezar.'}
        </div>
      ) : (
        <div className="space-y-6">
          {pinnedNotes.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted px-1">
                Fijadas
              </p>
              <div className="columns-1 sm:columns-2 lg:columns-3 gap-4 space-y-4">
                {pinnedNotes.map(renderNoteCard)}
              </div>
            </div>
          )}

          {regularNotes.length > 0 && (
            <div className="space-y-2.5">
              {pinnedNotes.length > 0 && (
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted px-1">
                  Otras
                </p>
              )}
              <div className="columns-1 sm:columns-2 lg:columns-3 gap-4 space-y-4">
                {regularNotes.map(renderNoteCard)}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal de Edición */}
      {editingNote && (
        <div
          onClick={saveEditedNote}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-xl max-h-[85vh] flex flex-col rounded-2xl border p-5 shadow-2xl ${getCardSurfaceClass(
              editingNote.color,
            )}`}
          >
            <div className="flex items-center justify-between gap-2 pb-2">
              <input
                type="text"
                value={editingNote.title}
                onChange={(e) => setEditingNote({ ...editingNote, title: e.target.value })}
                placeholder="Título"
                maxLength={120}
                className="w-full bg-transparent text-lg font-bold text-ink placeholder:text-muted focus:outline-none"
              />
              <button
                type="button"
                onClick={() =>
                  setEditingNote({ ...editingNote, pinned: !editingNote.pinned })
                }
                className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium border ${
                  editingNote.pinned
                    ? 'bg-accent text-accent-on border-transparent'
                    : 'border-line bg-surface-2 text-muted hover:text-ink'
                }`}
              >
                {editingNote.pinned ? 'Fijada' : 'Fijar'}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-2 space-y-3">
              {!editingNote.isChecklist ? (
                <textarea
                  rows={8}
                  value={editingNote.content}
                  onChange={(e) =>
                    setEditingNote({ ...editingNote, content: e.target.value })
                  }
                  placeholder="Contenido de la nota..."
                  className="w-full resize-none bg-transparent text-sm text-ink placeholder:text-muted focus:outline-none"
                />
              ) : (
                <div className="space-y-2">
                  {editingNote.checklist.map((item) => (
                    <div key={item.id} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={item.done}
                        onChange={(e) =>
                          setEditingNote({
                            ...editingNote,
                            checklist: editingNote.checklist.map((c) =>
                              c.id === item.id ? { ...c, done: e.target.checked } : c,
                            ),
                          })
                        }
                        className="h-4 w-4 rounded accent-[var(--accent)]"
                      />
                      <input
                        type="text"
                        value={item.text}
                        onChange={(e) =>
                          setEditingNote({
                            ...editingNote,
                            checklist: editingNote.checklist.map((c) =>
                              c.id === item.id ? { ...c, text: e.target.value } : c,
                            ),
                          })
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            setEditingNote({
                              ...editingNote,
                              checklist: [
                                ...editingNote.checklist,
                                { id: uid('chk'), text: '', done: false },
                              ],
                            });
                          }
                        }}
                        className={`flex-1 bg-transparent text-sm focus:outline-none ${
                          item.done ? 'line-through text-muted' : 'text-ink'
                        }`}
                      />
                      <button
                        type="button"
                        aria-label="Quitar elemento"
                        onClick={() =>
                          setEditingNote({
                            ...editingNote,
                            checklist: editingNote.checklist.filter((c) => c.id !== item.id),
                          })
                        }
                        className="text-xs text-muted hover:text-danger px-1"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      setEditingNote({
                        ...editingNote,
                        checklist: [
                          ...editingNote.checklist,
                          { id: uid('chk'), text: '', done: false },
                        ],
                      })
                    }
                    className="text-xs font-medium text-muted hover:text-ink"
                  >
                    + Agregar elemento
                  </button>
                </div>
              )}

              {/* Conversión rápida a otros módulos */}
              {editingNote.isChecklist && pendingChecklistItems(editingNote).length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-line/50">
                  <span className="text-[0.68rem] font-semibold uppercase tracking-wider text-muted">
                    Enviar pendientes a
                  </span>
                  <button
                    type="button"
                    onClick={() => sendChecklistToPurchases(editingNote)}
                    className="rounded-lg border border-line bg-surface-2 px-2.5 py-1 text-xs font-semibold text-ink hover:border-line-strong"
                  >
                    Mis Compras
                  </button>
                  <button
                    type="button"
                    onClick={() => sendChecklistToPantry(editingNote)}
                    className="rounded-lg border border-line bg-surface-2 px-2.5 py-1 text-xs font-semibold text-ink hover:border-line-strong"
                  >
                    Lista del súper
                  </button>
                </div>
              )}

              {/* Editor de etiquetas */}
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-line/50">
                {editingNote.tags.map((t) => (
                  <span
                    key={t}
                    className="inline-flex items-center gap-1 rounded-full bg-surface-2 border border-line px-2.5 py-0.5 text-xs text-ink"
                  >
                    #{t}
                    <button
                      type="button"
                      aria-label={`Quitar etiqueta ${t}`}
                      onClick={() =>
                        setEditingNote({
                          ...editingNote,
                          tags: editingNote.tags.filter((x) => x !== t),
                        })
                      }
                      className="text-muted hover:text-danger"
                    >
                      ×
                    </button>
                  </span>
                ))}
                <input
                  type="text"
                  value={editTagInput}
                  onChange={(e) => setEditTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ',') {
                      e.preventDefault();
                      const clean = editTagInput.trim().replace(/^#/, '').slice(0, 24);
                      if (
                        clean &&
                        !editingNote.tags.includes(clean) &&
                        editingNote.tags.length < 10
                      ) {
                        setEditingNote({
                          ...editingNote,
                          tags: [...editingNote.tags, clean],
                        });
                      }
                      setEditTagInput('');
                    }
                  }}
                  placeholder="+ etiqueta"
                  className="bg-transparent text-xs text-ink placeholder:text-muted focus:outline-none w-28"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-line/60">
              <div className="flex items-center gap-2">
                {NOTE_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    title={c.label}
                    aria-label={`Color ${c.label}`}
                    onClick={() => setEditingNote({ ...editingNote, color: c.id })}
                    className={`h-5 w-5 rounded-full ${c.dot} ${
                      editingNote.color === c.id ? 'ring-2 ring-ink/60' : ''
                    }`}
                  />
                ))}
                <button
                  type="button"
                  onClick={convertEditorMode}
                  className="ml-2 rounded-lg border border-line bg-surface-2 px-2.5 py-1 text-xs text-muted hover:text-ink"
                >
                  {editingNote.isChecklist ? 'Convertir a texto' : 'Convertir a lista'}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => deleteNote(editingNote.id)}
                  className="rounded-xl px-3 py-1.5 text-xs font-medium text-danger hover:bg-surface-2"
                >
                  Eliminar
                </button>
                <button
                  type="button"
                  onClick={saveEditedNote}
                  className="rounded-xl bg-accent text-accent-on px-4 py-1.5 text-xs font-semibold"
                >
                  Listo
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

export default NotesSection;