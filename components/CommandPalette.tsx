'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  useData,
  useFinance,
  useGrocery,
  useHabits,
  useHealth,
  useProjects,
  useTasks,
  useUI,
} from '@/state/AppProvider';
import { loadNotes } from '@/lib/notesStorage';
import { money } from '@/lib/utils';
import type { Note, PantryItem } from '@/lib/types';
import { Icon } from './Icon';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

interface CommandEntry {
  id: string;
  label: string;
  hint?: string;
  group: string;
  icon: string;
  keywords?: string;
  run: () => void;
}

const PANTRY_STATUS_LABEL: Record<PantryItem['status'], string> = {
  falta: 'Por comprar',
  en_carrito: 'En carrito',
  en_stock: 'En despensa',
};

const MAX_RESULTS = 50;

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const data = useData();
  const finance = useFinance();
  const { pantryItems } = useGrocery();
  const { tasks } = useTasks();
  const { habits } = useHabits();
  const { projects } = useProjects();
  const { records } = useHealth();
  const { setView, setSelectedItem, setSettingsOpen, requestQuickAction } = useUI();

  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [notes, setNotes] = useState<Note[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  // Notas viven fuera de los contextos de React; se leen al abrir la paleta.
  useEffect(() => {
    if (!open) return;
    let active = true;
    void loadNotes().then((loaded) => {
      if (active) setNotes(loaded);
    });
    return () => {
      active = false;
    };
  }, [open]);

  // Enfocar el buscador al abrir la paleta.
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  const baseCommands = useMemo<CommandEntry[]>(() => {
    const closeAnd = (fn: () => void) => () => {
      fn();
      onClose();
    };

    const navigate = (view: Parameters<typeof setView>[0]) =>
      closeAnd(() => setView(view));

    return [
      {
        id: 'view-home',
        label: 'Inicio',
        group: 'Navegación',
        icon: 'home',
        keywords: 'centro de mando home dashboard',
        run: navigate('home'),
      },
      {
        id: 'view-finance',
        label: 'Mis Finanzas',
        group: 'Navegación',
        icon: 'finance',
        keywords: 'cuentas movimientos metas ahorro saldo',
        run: navigate('finance'),
      },
      {
        id: 'view-purchases',
        label: 'Mis Compras',
        group: 'Navegación',
        icon: 'store',
        keywords: 'compras articulos wishlist presupuesto',
        run: navigate('list'),
      },
      {
        id: 'view-hogar',
        label: 'Mi Hogar',
        group: 'Navegación',
        icon: 'shopping-cart',
        keywords: 'super despensa lista tickets almacen',
        run: navigate('hogar'),
      },
      {
        id: 'view-notes',
        label: 'Mis Notas',
        group: 'Navegación',
        icon: 'notes',
        keywords: 'notas recordatorios checklists',
        run: navigate('notes'),
      },
      {
        id: 'view-tasks',
        label: 'Mis Tareas',
        group: 'Navegación',
        icon: 'check',
        keywords: 'tareas pendientes vencimientos',
        run: navigate('tareas'),
      },
      {
        id: 'view-habits',
        label: 'Mis Hábitos',
        group: 'Navegación',
        icon: 'calendar',
        keywords: 'habitos rutinas rachas',
        run: navigate('habitos'),
      },
      {
        id: 'view-workout',
        label: 'Mi Entrenamiento',
        group: 'Navegación',
        icon: 'chart',
        keywords: 'entrenamiento rutinas sesiones gym',
        run: navigate('entrenamiento'),
      },
      {
        id: 'view-studies',
        label: 'Mis Estudios',
        group: 'Navegación',
        icon: 'list',
        keywords: 'estudios cursos universidad',
        run: navigate('estudios'),
      },
      {
        id: 'view-projects',
        label: 'Mis Proyectos Personales',
        group: 'Navegación',
        icon: 'grid',
        keywords: 'proyectos metas personales 2027 ahorro salud lectura estudios musica',
        run: navigate('proyectos'),
      },
      {
        id: 'view-health',
        label: 'Salud y Bienestar',
        group: 'Navegación',
        icon: 'chart',
        keywords: 'salud agua sueno turnos medicacion comidas',
        run: navigate('salud'),
      },
      {
        id: 'view-nutrition',
        label: 'Alimento y Nutrición',
        group: 'Navegación',
        icon: 'chart',
        keywords: 'nutricion comidas recetas planificador despensa ingredientes',
        run: navigate('nutrition'),
      },
      {
        id: 'action-expense',
        label: '+ Gasto rápido',
        group: 'Acciones',
        icon: 'plus',
        keywords: 'gasto rapido movimiento expensa',
        run: closeAnd(() => requestQuickAction('expense')),
      },
      {
        id: 'action-purchase',
        label: '+ Compra rápida',
        group: 'Acciones',
        icon: 'plus',
        keywords: 'compra rapida articulo',
        run: closeAnd(() => requestQuickAction('purchase')),
      },
      {
        id: 'action-export',
        label: 'Exportar respaldo JSON',
        group: 'Acciones',
        icon: 'download',
        keywords: 'backup exportar respaldo copia seguridad',
        run: closeAnd(() => data.exportData()),
      },
      {
        id: 'action-settings',
        label: 'Configuración',
        group: 'Acciones',
        icon: 'settings',
        keywords: 'ajustes preferencias tema tarjetas',
        run: closeAnd(() => setSettingsOpen(true)),
      },
    ];
  }, [data, onClose, requestQuickAction, setSettingsOpen, setView]);

  const searchCommands = useMemo<CommandEntry[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];

    const matches = (...parts: Array<string | null | undefined>): boolean =>
      parts.some((part) => (part ?? '').toLowerCase().includes(q));

    const results: CommandEntry[] = [];
    const push = (entry: CommandEntry) => {
      if (results.length < MAX_RESULTS) results.push(entry);
    };

    for (const item of data.items) {
      if (!matches(item.name, item.category, item.notes, item.storeName)) continue;
      push({
        id: `item-${item.id}`,
        label: item.name,
        hint: `${item.bought ? 'Comprado' : 'Pendiente'} · ${money(item.price)}`,
        group: 'Mis Compras',
        icon: 'store',
        run: () => {
          setView('list');
          setSelectedItem(item);
          onClose();
        },
      });
    }

    for (const account of finance.accounts) {
      if (!matches(account.name, account.type)) continue;
      push({
        id: `account-${account.id}`,
        label: account.name,
        hint: `${money(account.balance)} · ${account.type}`,
        group: 'Cuentas',
        icon: 'wallet',
        run: () => {
          setView('finance');
          onClose();
        },
      });
    }

    for (const tx of finance.transactions) {
      const label = `${tx.type === 'ingreso' ? 'Ingreso' : 'Gasto'} · ${
        tx.category || tx.notes || 'Movimiento'
      }`;
      if (!matches(label, tx.notes, tx.category)) continue;
      push({
        id: `tx-${tx.id}`,
        label,
        hint: money(tx.amount),
        group: 'Movimientos',
        icon: 'finance',
        run: () => {
          setView('finance');
          onClose();
        },
      });
    }

    for (const product of pantryItems) {
      if (!matches(product.name, product.preferredStore, product.notes)) continue;
      push({
        id: `pantry-${product.id}`,
        label: product.name,
        hint: `${PANTRY_STATUS_LABEL[product.status]}${
          product.preferredStore ? ` · ${product.preferredStore}` : ''
        }`,
        group: 'Mi Hogar',
        icon: 'shopping-cart',
        run: () => {
          setView('hogar');
          onClose();
        },
      });
    }

    for (const note of notes) {
      const title = note.title || note.content.slice(0, 60) || 'Nota sin título';
      if (!matches(title, note.content, note.tags.join(' '))) continue;
      push({
        id: `note-${note.id}`,
        label: title,
        hint: note.pinned ? 'Fijada' : note.tags.map((tag) => `#${tag}`).join(' '),
        group: 'Mis Notas',
        icon: 'notes',
        run: () => {
          setView('notes');
          onClose();
        },
      });
    }

    for (const task of tasks) {
      if (!matches(task.title, task.notes)) continue;
      push({
        id: `task-${task.id}`,
        label: task.title,
        hint: task.completed
          ? 'Completada'
          : task.dueDate
            ? `Vence ${task.dueDate}`
            : 'Pendiente',
        group: 'Mis Tareas',
        icon: 'check',
        run: () => {
          setView('tareas');
          onClose();
        },
      });
    }

    for (const habit of habits) {
      if (!matches(habit.name, habit.description)) continue;
      push({
        id: `habit-${habit.id}`,
        label: habit.name,
        hint: habit.archived ? 'Archivado' : habit.description,
        group: 'Mis Hábitos',
        icon: 'calendar',
        run: () => {
          setView('habitos');
          onClose();
        },
      });
    }

    for (const project of projects) {
      if (
        !matches(
          project.title,
          project.description,
          project.notes,
          project.unit ?? '',
          project.milestones.map((milestone) => milestone.title).join(' '),
        )
      ) {
        continue;
      }
      push({
        id: `project-${project.id}`,
        label: project.title,
        hint: project.status,
        group: 'Mis Proyectos',
        icon: 'grid',
        run: () => {
          setView('proyectos');
          onClose();
        },
      });
    }

    for (const record of records) {
      if (!matches(record.title, record.specialtyOrSchedule, record.notes)) continue;
      push({
        id: `health-${record.id}`,
        label: record.title,
        hint: `${record.kind} · ${record.date}`,
        group: 'Salud',
        icon: 'chart',
        run: () => {
          setView('salud');
          onClose();
        },
      });
    }

    return results;
  }, [
    query,
    data.items,
    finance.accounts,
    finance.transactions,
    pantryItems,
    notes,
    tasks,
    habits,
    projects,
    records,
    onClose,
    setSelectedItem,
    setView,
  ]);

  const commands = query.trim() ? searchCommands : baseCommands;
  const safeActiveIndex =
    commands.length === 0 ? 0 : Math.min(activeIndex, commands.length - 1);

  useEffect(() => {
    if (!open) return;
    const active = listRef.current?.querySelector<HTMLElement>(
      `[data-command-index="${safeActiveIndex}"]`,
    );
    active?.scrollIntoView({ block: 'nearest' });
  }, [safeActiveIndex, open]);

  if (!open) return null;

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      event.stopPropagation();
      if (commands.length > 0) {
        setActiveIndex((current) => {
          const base = Math.min(current, commands.length - 1);
          return (base + 1) % commands.length;
        });
      }
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      event.stopPropagation();
      if (commands.length > 0) {
        setActiveIndex((current) => {
          const base = Math.min(current, commands.length - 1);
          return (base - 1 + commands.length) % commands.length;
        });
      }
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      commands[safeActiveIndex]?.run();
    }
  };

  const activeId =
    commands.length > 0 ? `command-palette-option-${safeActiveIndex}` : undefined;

  return (
    <div
      className="fixed inset-0 z-[130] flex items-start justify-center bg-black/60 p-4 pt-[10vh] backdrop-blur-sm"
      onMouseDown={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Paleta de comandos"
        className="w-full max-w-xl overflow-hidden rounded-3xl border border-line bg-surface shadow-2xl"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-line px-4 py-3">
          <Icon name="search" size={18} className="shrink-0 text-muted" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="command-palette-results"
            aria-autocomplete="list"
            aria-activedescendant={activeId}
            aria-label="Buscar comandos y datos"
            placeholder="Buscar vistas, compras, cuentas, notas, tareas…"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={handleKeyDown}
            className="w-full bg-transparent text-sm font-semibold text-ink outline-none placeholder:font-normal placeholder:text-muted"
          />
          <kbd className="shrink-0 rounded-lg border border-line bg-surface-2 px-2 py-0.5 text-[0.65rem] font-semibold text-muted">
            Esc
          </kbd>
        </div>

        <ul
          id="command-palette-results"
          ref={listRef}
          role="listbox"
          aria-label="Resultados de comandos"
          className="max-h-[55vh] overflow-y-auto p-2"
        >
          {commands.length === 0 ? (
            <li className="px-4 py-8 text-center text-sm text-muted">
              No encontramos resultados para “{query.trim()}”.
            </li>
          ) : (
            commands.map((command, index) => {
              const selected = index === safeActiveIndex;
              return (
                <li
                  key={command.id}
                  id={`command-palette-option-${index}`}
                  role="option"
                  aria-selected={selected}
                  data-command-index={index}
                >
                  <button
                    type="button"
                    onClick={command.run}
                    onMouseEnter={() => setActiveIndex(index)}
                    className={`flex w-full cursor-pointer items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors ${
                      selected ? 'bg-accent-soft/70' : 'hover:bg-surface-2'
                    }`}
                  >
                    <span
                      className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${
                        selected
                          ? 'bg-accent text-accent-on'
                          : 'bg-surface-2 text-muted'
                      }`}
                    >
                      <Icon name={command.icon} size={16} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold text-ink">
                        {command.label}
                      </span>
                      {command.hint && (
                        <span className="block truncate text-[0.7rem] text-muted">
                          {command.hint}
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-[0.62rem] font-semibold uppercase tracking-wide text-muted">
                      {command.group}
                    </span>
                  </button>
                </li>
              );
            })
          )}
        </ul>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2.5 text-[0.65rem] font-semibold text-muted">
          <span>↑ ↓ Navegar · Enter Ejecutar · Esc Cerrar</span>
          <span className="tabular-nums">
            {commands.length} resultado{commands.length === 1 ? '' : 's'}
          </span>
        </div>
      </div>
    </div>
  );
}
