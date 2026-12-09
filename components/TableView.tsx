'use client';

import { useState, useEffect, useRef } from 'react';
import { useData, useUI } from '@/state/AppProvider';
import { moneyWithCurrency, formatMonth } from '@/lib/utils';
import type { Item } from '@/lib/types';
import { Icon } from './Icon';

interface Props {
  items: Item[];
  wishlistMode: boolean;
}

type ColumnKey = 'article' | 'category' | 'month' | 'price' | 'status' | 'actions';

const COLUMN_KEYS: readonly ColumnKey[] = ['article', 'category', 'month', 'price', 'status', 'actions'];

const COLUMN_LABELS: Record<ColumnKey, string> = {
  article: 'Artículo',
  category: 'Categoría',
  month: 'Mes',
  price: 'Precio',
  status: 'Estado',
  actions: 'Acciones',
};

const DEFAULT_WIDTHS: Record<ColumnKey, number> = {
  article: 30, category: 18, month: 13, price: 15, status: 12, actions: 12,
};

const DEFAULT_VISIBILITY: Record<ColumnKey, boolean> = {
  article: true, category: true, month: true, price: true, status: true, actions: true,
};

const MIN_WIDTHS: Record<ColumnKey, number> = {
  article: 14, category: 9, month: 8, price: 10, status: 9, actions: 10,
};

const STORAGE_KEY = 'depa.table-col-widths.v2';
const VISIBILITY_KEY = 'depa.table-col-visibility.v1';
const LEGACY_STORAGE_KEY = 'depa.table-col-widths.v1';

interface HeaderCellProps {
  label: string;
  colKey: ColumnKey;
  isDragging: boolean;
  align?: 'left' | 'center' | 'right';
  isLast?: boolean;
  onResizeStart: (event: React.MouseEvent<HTMLDivElement>, key: ColumnKey) => void;
  onNudge: (key: ColumnKey, delta: number) => void;
}

function normalizeWidths(raw: unknown): Record<ColumnKey, number> | null {
  if (!raw || typeof raw !== 'object') return null;
  const source = raw as Record<string, unknown>;
  const values = {} as Record<ColumnKey, number>;
  let total = 0;

  for (const key of COLUMN_KEYS) {
    const value = Number(source[key]);
    if (!Number.isFinite(value) || value <= 0) return null;
    values[key] = value;
    total += value;
  }

  if (total <= 0) return null;

  const normalized = {} as Record<ColumnKey, number>;
  for (const key of COLUMN_KEYS) normalized[key] = (values[key] / total) * 100;
  return normalized;
}

function readInitialWidths(): Record<ColumnKey, number> {
  if (typeof window === 'undefined') return { ...DEFAULT_WIDTHS };
  try {
    const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
    if (raw) {
      const parsed = normalizeWidths(JSON.parse(raw));
      if (parsed) return parsed;
    }
  } catch (error) {
    console.warn('Error al cargar anchos de tabla', error);
  }
  return { ...DEFAULT_WIDTHS };
}

function readInitialVisibility(): Record<ColumnKey, boolean> {
  if (typeof window === 'undefined') return { ...DEFAULT_VISIBILITY };
  try {
    const visRaw = localStorage.getItem(VISIBILITY_KEY);
    if (visRaw) {
      const parsedVis = JSON.parse(visRaw);
      if (parsedVis && typeof parsedVis === 'object') {
        return { ...DEFAULT_VISIBILITY, ...parsedVis };
      }
    }
  } catch (error) {
    console.warn('Error al cargar visibilidad de tabla', error);
  }
  return { ...DEFAULT_VISIBILITY };
}

function applyDelta(base: Record<ColumnKey, number>, key: ColumnKey, delta: number): Record<ColumnKey, number> {
  const index = COLUMN_KEYS.indexOf(key);
  const neighbor = COLUMN_KEYS[index + 1];
  if (!neighbor) return base;

  const total = base[key] + base[neighbor];
  const min = MIN_WIDTHS[key];
  const minNeighbor = MIN_WIDTHS[neighbor];

  if (total <= min + minNeighbor) return base;
  const next = Math.min(total - minNeighbor, Math.max(min, base[key] + delta));
  if (next === base[key]) return base;

  return { ...base, [key]: next, [neighbor]: total - next };
}

export function TableView({ items, wishlistMode }: Props) {
  const { removeItem, toggleBought, setWishlist } = useData();
  const { setEditingItem, setView } = useUI();

  const [colWidths, setColWidths] = useState<Record<ColumnKey, number>>(readInitialWidths);
  const [visibleCols, setVisibleCols] = useState<Record<ColumnKey, boolean>>(readInitialVisibility);
  const [draggingKey, setDraggingKey] = useState<ColumnKey | null>(null);
  const [showColMenu, setShowColMenu] = useState(false);

  const tableRef = useRef<HTMLTableElement>(null);
  const stopDragRef = useRef<(() => void) | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // Cerrar menú al hacer clic afuera
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setShowColMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => () => stopDragRef.current?.(), []);

  // Guardar preferencias con debounce
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(colWidths));
        localStorage.setItem(VISIBILITY_KEY, JSON.stringify(visibleCols));
      } catch {
        // Ignoramos si localStorage no está disponible
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [colWidths, visibleCols]);

  const handleResizeStart = (event: React.MouseEvent<HTMLDivElement>, key: ColumnKey) => {
    if (event.button !== 0) return;
    const table = tableRef.current;
    if (!table) return;
    const tableWidth = table.getBoundingClientRect().width;
    if (tableWidth <= 0) return;

    event.preventDefault();
    event.stopPropagation();
    stopDragRef.current?.();

    const startX = event.clientX;
    const startWidths = colWidths;

    const handleMove = (moveEvent: MouseEvent) => {
      const delta = ((moveEvent.clientX - startX) / tableWidth) * 100;
      setColWidths(applyDelta(startWidths, key, delta));
    };

    const stop = () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', stop);
      window.removeEventListener('blur', stop);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      stopDragRef.current = null;
      setDraggingKey(null);
    };

    stopDragRef.current = stop;
    setDraggingKey(key);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', stop);
    window.addEventListener('blur', stop);
  };

  const nudgeWidth = (key: ColumnKey, delta: number) => {
    setColWidths((prev) => applyDelta(prev, key, delta));
  };

  const resetWidths = () => {
    setColWidths({ ...DEFAULT_WIDTHS });
    setVisibleCols({ ...DEFAULT_VISIBILITY });
  };

  const toggleCol = (key: ColumnKey) => {
    const activeCount = Object.values(visibleCols).filter(Boolean).length;
    if (activeCount === 1 && visibleCols[key]) return;

    setVisibleCols((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleEdit = (item: Item) => {
    setEditingItem(item);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const handleMoveToList = (id: string) => {
    if (setWishlist(id, false)) setView('list');
  };

  const activeColumns = COLUMN_KEYS.filter((key) => visibleCols[key]);

  return (
    <div className={`flex w-full flex-col gap-2 animate-in fade-in duration-300 ${draggingKey ? 'cursor-col-resize' : ''}`}>
      {/* Barra de herramientas */}
      <div className="flex justify-end gap-2">
        {/* Botón de Mostrar/Ocultar Columnas */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setShowColMenu(!showColMenu)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1 text-xs font-semibold text-muted transition-colors hover:text-ink"
          >
            <Icon name="columns" size={12} /> Columnas
          </button>

          {showColMenu && (
            <div className="absolute right-0 top-full z-50 mt-1 w-48 rounded-xl border border-line bg-surface p-2 shadow-xl animate-in fade-in zoom-in-95">
              {COLUMN_KEYS.map((key) => (
                <label key={key} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-surface-2">
                  <input
                    type="checkbox"
                    checked={visibleCols[key]}
                    onChange={() => toggleCol(key)}
                    className="accent-accent"
                  />
                  <span className="text-xs font-semibold text-ink">{COLUMN_LABELS[key]}</span>
                </label>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={resetWidths}
          className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1 text-xs font-semibold text-muted transition-colors hover:text-ink"
          title="Restaurar el ancho original de las columnas"
        >
          <Icon name="settings" size={12} /> Restaurar
        </button>
      </div>

      <div className="w-full overflow-x-auto rounded-2xl border border-line bg-surface shadow-sm">
        <table ref={tableRef} className="w-full min-w-[720px] table-fixed text-left text-sm">
          <colgroup>
            {activeColumns.map((key) => (
              <col key={key} style={{ width: `${colWidths[key]}%` }} />
            ))}
          </colgroup>

          <thead className="select-none border-b border-line bg-surface-2 text-[0.7rem] font-bold uppercase tracking-wider text-muted">
            <tr>
              {activeColumns.map((key, index) => (
                <HeaderCell
                  key={key}
                  label={COLUMN_LABELS[key]}
                  colKey={key}
                  isDragging={draggingKey === key}
                  onResizeStart={handleResizeStart}
                  onNudge={nudgeWidth}
                  isLast={index === activeColumns.length - 1}
                  align={key === 'price' || key === 'actions' ? 'right' : key === 'month' || key === 'status' ? 'center' : 'left'}
                />
              ))}
            </tr>
          </thead>

          <tbody className="divide-y divide-line">
            {items.map((item) => (
              <tr key={item.id} className="group transition-colors hover:bg-surface-2/60">
                {visibleCols.article && (
                  <td className="overflow-hidden px-3 py-3">
                    <p className={`truncate font-semibold ${item.bought && !wishlistMode ? 'text-muted line-through' : 'text-ink'}`} title={item.name}>
                      {item.name}
                    </p>
                    {item.purchaseUrl && (
                      <a href={item.purchaseUrl} target="_blank" rel="noopener noreferrer" className="mt-0.5 inline-flex items-center gap-1 text-[0.7rem] text-accent hover:underline">
                        <Icon name="globe" size={10} /> Ir al sitio
                      </a>
                    )}
                  </td>
                )}

                {visibleCols.category && (
                  <td className="overflow-hidden px-3 py-3">
                    <span className="block truncate text-ink-soft" title={item.category}>
                      {item.category}
                    </span>
                    {item.subcategory && (
                      <span className="block truncate text-[0.65rem] text-muted" title={item.subcategory}>
                        {item.subcategory}
                      </span>
                    )}
                  </td>
                )}

                {visibleCols.month && (
                  <td className="overflow-hidden px-3 py-3 text-center">
                    {item.purchaseMonth ? (
                      <span className="inline-flex items-center whitespace-nowrap rounded-md bg-accent-soft px-2 py-1 text-[0.7rem] font-semibold capitalize text-accent-ink">
                        {formatMonth(item.purchaseMonth)}
                      </span>
                    ) : (
                      <span className="text-muted/50">—</span>
                    )}
                  </td>
                )}

                {visibleCols.price && (
                  <td className="overflow-hidden whitespace-nowrap px-3 py-3 text-right">
                    <span className={`font-bold tabular-nums ${item.bought && !wishlistMode ? 'text-muted' : 'text-ink'}`}>
                      {moneyWithCurrency(item.price, item.currency ?? 'ARS')}
                    </span>
                    {item.installments && (
                      <span className="mt-0.5 block text-[0.65rem] font-semibold text-medium">
                        {item.installments.count} cuotas
                      </span>
                    )}
                  </td>
                )}

                {visibleCols.status && (
                  <td className="px-3 py-3 text-center">
                    {!wishlistMode ? (
                      <label className="inline-flex cursor-pointer items-center justify-center">
                        <input type="checkbox" checked={item.bought} onChange={(e) => toggleBought(item.id, e.target.checked)} className="peer sr-only" />
                        <span className={`whitespace-nowrap rounded-md border px-2 py-1 text-[0.65rem] font-bold transition-colors ${item.bought ? 'border-accent bg-accent text-accent-on' : 'border-line-strong bg-surface text-muted hover:border-accent'}`}>
                          {item.bought ? 'Comprado' : 'Pendiente'}
                        </span>
                      </label>
                    ) : (
                      <span className="rounded-md border border-line-strong bg-surface-2 px-2 py-1 text-[0.65rem] font-bold text-muted">
                        Idea
                      </span>
                    )}
                  </td>
                )}

                {visibleCols.actions && (
                  <td className="px-3 py-3 text-right">
                    <div className="flex items-center justify-end gap-0.5 opacity-100 transition-opacity lg:opacity-0 lg:group-hover:opacity-100">
                      <button type="button" onClick={() => handleEdit(item)} className="rounded-lg p-1.5 text-muted hover:bg-surface-3 hover:text-ink" title="Editar" aria-label={`Editar ${item.name}`}>
                        <Icon name="edit" size={15} />
                      </button>
                      {!wishlistMode ? (
                        <button type="button" onClick={() => setWishlist(item.id, true)} className="rounded-lg p-1.5 text-muted hover:bg-accent-soft hover:text-accent-ink" title="Wishlist" aria-label={`Guardar ${item.name} en la wishlist`}>
                          <Icon name="wishlist" size={15} />
                        </button>
                      ) : (
                        <button type="button" onClick={() => handleMoveToList(item.id)} className="rounded-lg p-1.5 text-muted hover:bg-accent-soft hover:text-accent-ink" title="Mover" aria-label={`Mover ${item.name} a la lista`}>
                          <Icon name="list" size={15} />
                        </button>
                      )}
                      <button type="button" onClick={() => removeItem(item.id)} className="rounded-lg p-1.5 text-muted hover:bg-danger-soft hover:text-danger" title="Eliminar" aria-label={`Eliminar ${item.name}`}>
                        <Icon name="delete" size={15} />
                      </button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function HeaderCell({ label, colKey, isDragging, align = 'left', isLast = false, onResizeStart, onNudge }: HeaderCellProps) {
  const alignment = align === 'center' ? 'text-center' : align === 'right' ? 'text-right' : 'text-left';
  return (
    <th className={`relative px-3 py-3.5 font-bold ${alignment} ${isLast ? 'rounded-tr-2xl' : ''} ${colKey === 'article' ? 'rounded-tl-2xl' : ''}`}>
      <span className="pointer-events-none block truncate">{label}</span>
      {!isLast && (
        <div
          role="separator"
          tabIndex={0}
          onMouseDown={(event) => onResizeStart(event, colKey)}
          onKeyDown={(event) => {
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
            event.preventDefault();
            const step = event.shiftKey ? 4 : 1;
            onNudge(colKey, event.key === 'ArrowRight' ? step : -step);
          }}
          className={`absolute inset-y-0 right-0 z-20 flex w-3 cursor-col-resize select-none items-center justify-center outline-none transition-colors hover:bg-accent/20 focus-visible:bg-accent/30 ${isDragging ? 'bg-accent/30' : ''}`}
        >
          <span className={`h-1/2 w-px transition-colors ${isDragging ? 'bg-accent' : 'bg-line-strong'}`} />
        </div>
      )}
    </th>
  );
}