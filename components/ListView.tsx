'use client';

import { useDeferredValue, useMemo, useState } from 'react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  rectSortingStrategy,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { useData, usePrefs, useUI } from '@/state/AppProvider';
import { priorityWeight, sameText } from '@/lib/utils';
import type { Item, Prefs, SortMode } from '@/lib/types';
import { ItemCard } from './ItemCard';
import { TableView } from './TableView';
import { ListItem } from './ListItem';
import { Icon } from './Icon';
import { QuickCategoryAdd } from './QuickCategoryAdd';

interface Props {
  mode: 'list' | 'wishlist' | 'history';
}

const foldText = (value: unknown): string =>
  String(value ?? '')
    .toLocaleLowerCase('es')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

export function ListView({ mode }: Props) {
  const { items, categories, reorderItems } = useData();
  const { prefs, setPrefs } = usePrefs();
  const { setCategoryManagerOpen } = useUI();

  const [search, setSearch] = useState('');
  const [personFilter, setPersonFilter] = useState('todas');
  const [environmentFilter, setEnvironmentFilter] = useState('todas');
  const deferredSearch = useDeferredValue(search);
  const needle = foldText(deferredSearch.trim());

  const isWish = mode === 'wishlist';
  const isHistory = mode === 'history';
  const isActiveList = mode === 'list';

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const scopeItems = useMemo(
    () =>
      items.filter((i) => {
        if (isWish) return i.wishlist;
        if (isHistory) return i.bought && !i.wishlist;
        return !i.wishlist;
      }),
    [items, isWish, isHistory],
  );

  const categoryKey = isWish ? 'wishlistCategory' : 'category';
  const subcategoryKey = isWish ? 'wishlistSubcategory' : 'subcategory';
  const sortKey = isWish ? 'wishlistSort' : 'sort';
  type ScopedPrefKey = typeof categoryKey | typeof subcategoryKey | typeof sortKey;

  const setScopedPref = (key: ScopedPrefKey, value: string) => {
    setPrefs({ [key]: value } as Partial<Prefs>);
  };

  const isManual = prefs[sortKey] === 'manual';

  const subcategories = useMemo(() => {
    const names = new Map<string, string>();
    const currentCat = prefs[categoryKey];
    for (const it of scopeItems) {
      if (!it.subcategory) continue;
      if (currentCat !== 'todas' && !sameText(it.category, currentCat)) continue;
      const k = it.subcategory.toLocaleLowerCase('es');
      if (!names.has(k)) names.set(k, it.subcategory);
    }
    return Array.from(names.values()).sort((a, b) =>
      a.localeCompare(b, 'es', { sensitivity: 'base' }),
    );
  }, [scopeItems, prefs, categoryKey]);

  const personOptions = useMemo(() => {
    const names = new Map<string, string>();
    for (const it of scopeItems) {
      const person = it.person?.trim();
      if (!person) continue;
      const key = person.toLocaleLowerCase('es');
      if (!names.has(key)) names.set(key, person);
    }
    return Array.from(names.values()).sort((a, b) =>
      a.localeCompare(b, 'es', { sensitivity: 'base' }),
    );
  }, [scopeItems]);

  const environmentOptions = useMemo(() => {
    const names = new Map<string, string>();
    for (const it of scopeItems) {
      const environment = it.environment?.trim();
      if (!environment) continue;
      const key = environment.toLocaleLowerCase('es');
      if (!names.has(key)) names.set(key, environment);
    }
    return Array.from(names.values()).sort((a, b) =>
      a.localeCompare(b, 'es', { sensitivity: 'base' }),
    );
  }, [scopeItems]);

  const visible = useMemo(() => {
    const currentCat = prefs[categoryKey];
    const currentSub = prefs[subcategoryKey];
    const currentSort = prefs[sortKey] as SortMode;

    const list = scopeItems.filter((it) => {
      if (needle) {
        const haystack = [
          it.name,
          it.notes,
          it.brand,
          it.model,
          it.storeName,
          it.subcategory,
          it.person,
          it.environment,
        ]
          .map(foldText)
          .join(' ');
        if (!haystack.includes(needle)) return false;
      }
      if (currentCat !== 'todas' && !sameText(it.category, currentCat)) return false;
      if (currentSub !== 'todas' && !sameText(it.subcategory, currentSub)) return false;
      if (personFilter !== 'todas' && !sameText(it.person, personFilter)) return false;
      if (environmentFilter !== 'todas' && !sameText(it.environment, environmentFilter)) {
        return false;
      }
      if (isActiveList && prefs.status === 'pendientes' && it.bought) return false;
      if (isActiveList && prefs.status === 'comprados' && !it.bought) return false;
      return true;
    });

    if (currentSort === 'manual') return list;

    // Descendente: 5 (urgente) -> 0 (sin prioridad). createdAt como desempate estable.
    const byPriority = (a: Item, b: Item) =>
      priorityWeight(b.priority) - priorityWeight(a.priority) || b.createdAt - a.createdAt;

    list.sort(
      currentSort === 'precio-desc'
        ? (a, b) => b.price - a.price || byPriority(a, b)
        : currentSort === 'precio-asc'
          ? (a, b) => a.price - b.price || byPriority(a, b)
          : currentSort === 'nombre'
            ? (a, b) =>
                a.name.localeCompare(b.name, 'es', { sensitivity: 'base', numeric: true }) ||
                byPriority(a, b)
            : byPriority,
    );
    return list;
  }, [
    scopeItems,
    prefs,
    isActiveList,
    categoryKey,
    subcategoryKey,
    sortKey,
    needle,
    personFilter,
    environmentFilter,
  ]);

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      reorderItems(active.id as string, over.id as string);
    }
  };

  const total = scopeItems.length;
  const filtered = visible.length !== total;
  const hasActiveFilters =
    prefs[categoryKey] !== 'todas' ||
    prefs[subcategoryKey] !== 'todas' ||
    personFilter !== 'todas' ||
    environmentFilter !== 'todas' ||
    (isActiveList && prefs.status !== 'todos') ||
    needle !== '';

  const resetFilters = () => {
    setSearch('');
    setPersonFilter('todas');
    setEnvironmentFilter('todas');
    if (isWish) {
      setPrefs({ wishlistCategory: 'todas', wishlistSubcategory: 'todas' });
    } else {
      setPrefs({ category: 'todas', subcategory: 'todas', status: 'todos' });
    }
  };

  const selectCls =
    'w-full min-h-[44px] pl-3 pr-9 border border-line-strong rounded-xl bg-surface text-ink text-sm focus:outline-none focus:border-accent focus:ring-4 focus:ring-accent/20 transition-colors appearance-none cursor-pointer';

  return (
    <section
      id={`panel-${mode}`}
      role="tabpanel"
      aria-labelledby={`tab-${mode}`}
      className="pt-2 min-w-0 w-full"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h2 className="text-xl font-bold tracking-tight text-ink">
          {isWish ? 'Wishlist / Futuro' : isHistory ? 'Historial de Compras' : 'Lista de compras'}
        </h2>

        <nav className="flex items-center gap-3 ml-auto" aria-label="Controles de vista">
          {/* BOTONES DE VISTA (Grid, List, Table) */}
          <div
            className="flex items-center gap-1 p-1 bg-surface-2 border border-line rounded-lg shadow-sm"
            role="group"
            aria-label="Modo de vista"
          >
            <button
              type="button"
              onClick={() => setPrefs({ viewMode: 'grid' })}
              aria-pressed={prefs.viewMode === 'grid'}
              aria-label="Vista de tarjetas"
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                prefs.viewMode === 'grid'
                  ? 'bg-surface text-ink shadow-sm'
                  : 'text-muted hover:text-ink'
              }`}
              title="Vista de tarjetas"
            >
              <Icon name="grid" size={16} />
            </button>
            <button
              type="button"
              onClick={() => setPrefs({ viewMode: 'list' })}
              aria-pressed={prefs.viewMode === 'list'}
              aria-label="Vista de lista"
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                prefs.viewMode === 'list'
                  ? 'bg-surface text-ink shadow-sm'
                  : 'text-muted hover:text-ink'
              }`}
              title="Vista de lista"
            >
              <Icon name="menu" size={16} />
            </button>
            <button
              type="button"
              onClick={() => setPrefs({ viewMode: 'table' })}
              aria-pressed={prefs.viewMode === 'table'}
              aria-label="Vista de tabla"
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                prefs.viewMode === 'table'
                  ? 'bg-surface text-ink shadow-sm'
                  : 'text-muted hover:text-ink'
              }`}
              title="Vista de tabla"
            >
              <Icon name="table" size={16} />
            </button>
          </div>

          <span className="px-3 py-1 border border-line rounded-full bg-surface text-muted text-sm font-semibold tabular-nums">
            {total === 0 ? '0' : filtered ? `${visible.length} / ${total}` : total}
          </span>
        </nav>
      </div>

      {/* BARRA DE BÚSQUEDA Y FILTROS */}
      <div className="flex flex-wrap items-end gap-3 mb-5 p-3.5 border border-line rounded-2xl bg-surface shadow-sm">
        <div className="flex-1 min-w-[160px] grid gap-1.5">
          <label htmlFor={`search-${mode}`} className="text-xs font-semibold text-ink-soft">
            Buscar artículo
          </label>
          <div className="relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted">
              <Icon name="search" size={16} />
            </span>
            <input
              id={`search-${mode}`}
              type="search"
              data-search-target="items"
              placeholder="Ej. Heladera..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full min-h-[44px] pl-10 pr-3 border border-line-strong rounded-xl bg-surface text-ink text-sm focus:outline-none focus:border-accent focus:ring-4 focus:ring-accent/20 transition-colors"
            />
          </div>
        </div>

        <div className="flex-1 min-w-[140px] grid gap-1.5">
          <label htmlFor={`sort-${mode}`} className="text-xs font-semibold text-ink-soft">
            Ordenar por
          </label>
          <div className="relative">
            <select
              id={`sort-${mode}`}
              value={prefs[sortKey]}
              onChange={(e) => setScopedPref(sortKey, e.target.value)}
              className={selectCls}
            >
              <option value="prioridad">Prioridad (mayor a menor)</option>
              <option value="precio-desc">Mayor precio</option>
              <option value="precio-asc">Menor precio</option>
              <option value="nombre">Nombre</option>
              {isActiveList && <option value="manual">Manual (Arrastrar)</option>}
            </select>
            <Icon
              name="chevron"
              size={16}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none"
            />
          </div>
        </div>

        <div className="flex-1 min-w-[140px] grid gap-1.5">
          <label htmlFor={`category-${mode}`} className="text-xs font-semibold text-ink-soft">
            Categoría
          </label>
          <div className="relative">
            <select
              id={`category-${mode}`}
              value={prefs[categoryKey]}
              onChange={(e) => {
                setScopedPref(categoryKey, e.target.value);
                setScopedPref(subcategoryKey, 'todas');
              }}
              className={selectCls}
            >
              <option value="todas">Todas</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <Icon
              name="chevron"
              size={16}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none"
            />
          </div>
        </div>

        {subcategories.length > 0 && (
          <div className="flex-1 min-w-[140px] grid gap-1.5">
            <label
              htmlFor={`subcategory-${mode}`}
              className="text-xs font-semibold text-ink-soft"
            >
              Subcategoría
            </label>
            <div className="relative">
              <select
                id={`subcategory-${mode}`}
                value={prefs[subcategoryKey]}
                onChange={(e) => setScopedPref(subcategoryKey, e.target.value)}
                className={selectCls}
              >
                <option value="todas">Todas</option>
                {subcategories.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
              <Icon
                name="chevron"
                size={16}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none"
              />
            </div>
          </div>
        )}

        {(personOptions.length > 0 || personFilter !== 'todas') && (
          <div className="flex-1 min-w-[140px] grid gap-1.5">
            <label htmlFor={`person-${mode}`} className="text-xs font-semibold text-ink-soft">
              Persona
            </label>
            <div className="relative">
              <select
                id={`person-${mode}`}
                value={personFilter}
                onChange={(e) => setPersonFilter(e.target.value)}
                className={selectCls}
              >
                <option value="todas">Todas</option>
                {personOptions.map((person) => (
                  <option key={person} value={person}>
                    {person}
                  </option>
                ))}
              </select>
              <Icon
                name="chevron"
                size={16}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none"
              />
            </div>
          </div>
        )}

        {(environmentOptions.length > 0 || environmentFilter !== 'todas') && (
          <div className="flex-1 min-w-[140px] grid gap-1.5">
            <label
              htmlFor={`environment-${mode}`}
              className="text-xs font-semibold text-ink-soft"
            >
              Ambiente
            </label>
            <div className="relative">
              <select
                id={`environment-${mode}`}
                value={environmentFilter}
                onChange={(e) => setEnvironmentFilter(e.target.value)}
                className={selectCls}
              >
                <option value="todas">Todos</option>
                {environmentOptions.map((environment) => (
                  <option key={environment} value={environment}>
                    {environment}
                  </option>
                ))}
              </select>
              <Icon
                name="chevron"
                size={16}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none"
              />
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => setCategoryManagerOpen(true)}
          className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:bg-surface-2"
        >
          <Icon name="settings" size={14} />
          <span>Gestionar categorías</span>
        </button>

        <QuickCategoryAdd onCreated={(name) => setScopedPref(categoryKey, name)} />

        {isActiveList && (
          <div
            className="flex flex-1 w-full md:w-auto min-w-[260px] gap-0.5 p-1 rounded-xl bg-surface-2 border border-line-strong/50"
            role="group"
            aria-label="Filtrar por estado"
          >
            {(['todos', 'pendientes', 'comprados'] as const).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={prefs.status === s}
                onClick={() => setPrefs({ status: s })}
                className={`flex-1 px-2 sm:px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold capitalize transition-all whitespace-nowrap cursor-pointer ${
                  prefs.status === s
                    ? 'bg-surface text-ink shadow-sm ring-1 ring-line-strong/20'
                    : 'text-muted hover:text-ink hover:bg-surface-3/50'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        )}
      </div>

      {visible.length > 0 ? (
        prefs.viewMode === 'table' ? (
          <TableView items={visible} wishlistMode={isWish} />
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext
              items={visible.map((i) => i.id)}
              strategy={prefs.viewMode === 'list' ? verticalListSortingStrategy : rectSortingStrategy}
            >
              {prefs.viewMode === 'list' ? (
                <ul className="flex flex-col gap-2 animate-in fade-in duration-300 min-w-0">
                  {visible.map((it) => (
                    <ListItem
                      key={it.id}
                      item={it}
                      wishlistMode={isWish}
                      isDraggable={isManual}
                    />
                  ))}
                </ul>
              ) : (
                <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 animate-in fade-in duration-300 min-w-0">
                  {visible.map((it) => (
                    <ItemCard key={it.id} item={it} wishlistMode={isWish} />
                  ))}
                </ul>
              )}
            </SortableContext>
          </DndContext>
        )
      ) : (
        <div className="p-12 border border-dashed border-line-strong rounded-3xl bg-surface text-center">
          <h3 className="text-base font-semibold text-ink">
            {total === 0
              ? isWish
                ? 'Wishlist vacía'
                : isHistory
                  ? 'Historial vacío'
                  : 'Lista vacía'
              : 'No hay resultados'}
          </h3>
          <p className="max-w-[42ch] mx-auto mt-2 text-muted text-sm">
            {total === 0
              ? isHistory
                ? 'Los artículos que marques como comprados aparecerán aquí.'
                : 'Agregá tu primer artículo.'
              : 'Probá cambiando los filtros.'}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-5 inline-flex items-center gap-2 min-h-[44px] px-5 border border-line-strong rounded-xl bg-surface text-ink font-semibold hover:bg-surface-2 transition-colors shadow-sm cursor-pointer"
            >
              Limpiar filtros
            </button>
          )}
        </div>
      )}
    </section>
  );
}