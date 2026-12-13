'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useData } from '@/state/AppProvider';
import {
  loadHomeMaintenance,
  loadHomeSpaces,
  maintenanceStatus,
  normalizeHomeSpace,
  normalizeMaintenanceTask,
  parseDateOnly,
  saveHomeMaintenance,
  saveHomeSpaces,
  spaceArea,
  todayKey,
  warrantyInfo,
  type HomeMaintenanceTask,
  type HomeSpace,
  type MaintenanceState,
  type MaintenanceStatus,
  type WarrantyInfo,
} from '@/lib/homeCare';
import type { Item } from '@/lib/types';
import { Icon } from './Icon';

const RESTORE_EVENT = 'depa:restore-lifestyle-modules';

const INPUT_CLASS =
  'w-full min-h-[42px] px-3 rounded-xl border border-line-strong bg-surface text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/20 transition-colors';
const LABEL_CLASS = 'text-[0.65rem] font-bold uppercase tracking-wider text-muted';

const MAINTENANCE_BADGE: Record<MaintenanceState, string> = {
  overdue: 'bg-danger-soft text-danger',
  today: 'bg-high-soft text-high',
  soon: 'bg-medium-soft text-medium',
  upcoming: 'bg-surface-3 text-muted',
};

const MAINTENANCE_LABEL: Record<MaintenanceState, string> = {
  overdue: 'Vencido',
  today: 'Hoy',
  soon: 'Próximo',
  upcoming: 'Al día',
};

const dateFormatter = new Intl.DateTimeFormat('es-AR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

const metersFormatter = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 });

const dueLabel = (status: MaintenanceStatus): string => {
  if (status.state === 'overdue') {
    return `Venció hace ${Math.abs(status.daysUntil)} d`;
  }
  if (status.state === 'today') return 'Vence hoy';
  if (status.daysUntil === 1) return 'Vence mañana';
  return `En ${status.daysUntil} d`;
};

export function HomeCareSection() {
  const { items } = useData();

  const [spaces, setSpaces] = useState<HomeSpace[]>([]);
  const [maintenance, setMaintenance] = useState<HomeMaintenanceTask[]>([]);
  const [hydrated, setHydrated] = useState(false);

  // Formulario de ambientes
  const [spaceName, setSpaceName] = useState('');
  const [spaceWidth, setSpaceWidth] = useState('');
  const [spaceLength, setSpaceLength] = useState('');
  const [spaceHeight, setSpaceHeight] = useState('');
  const [spaceNotes, setSpaceNotes] = useState('');

  // Formulario de mantenimiento
  const [maintTitle, setMaintTitle] = useState('');
  const [maintInterval, setMaintInterval] = useState('90');
  const [maintLastDone, setMaintLastDone] = useState('');

  useEffect(() => {
    const reload = () => {
      setSpaces(loadHomeSpaces());
      setMaintenance(loadHomeMaintenance());
      setHydrated(true);
    };
    reload();
    window.addEventListener(RESTORE_EVENT, reload);
    return () => window.removeEventListener(RESTORE_EVENT, reload);
  }, []);

  useEffect(() => {
    if (hydrated) saveHomeSpaces(spaces);
  }, [spaces, hydrated]);

  useEffect(() => {
    if (hydrated) saveHomeMaintenance(maintenance);
  }, [maintenance, hydrated]);

  const warranties = useMemo(
    () =>
      items
        .filter((item) => item.bought)
        .map((item) => ({ item, info: warrantyInfo(item) }))
        .filter(
          (entry): entry is { item: Item; info: WarrantyInfo } =>
            entry.info !== null && !entry.info.expired,
        )
        .sort((a, b) => a.info.daysLeft - b.info.daysLeft),
    [items],
  );

  const sortedSpaces = useMemo(
    () => [...spaces].sort((a, b) => a.name.localeCompare(b.name, 'es')),
    [spaces],
  );

  const maintenanceRows = useMemo(
    () =>
      maintenance
        .map((task) => ({ task, status: maintenanceStatus(task) }))
        .sort((a, b) => a.status.due.getTime() - b.status.due.getTime()),
    [maintenance],
  );

  const dueMaintenance = maintenanceRows.filter(
    (row) => row.status.state === 'overdue' || row.status.state === 'today',
  ).length;

  const handleAddSpace = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const created = normalizeHomeSpace({
      name: spaceName,
      width: spaceWidth,
      length: spaceLength,
      height: spaceHeight,
      notes: spaceNotes,
    });
    if (!created) return;
    setSpaces((prev) => [...prev, created]);
    setSpaceName('');
    setSpaceWidth('');
    setSpaceLength('');
    setSpaceHeight('');
    setSpaceNotes('');
  };

  const handleAddMaintenance = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const created = normalizeMaintenanceTask({
      title: maintTitle,
      intervalDays: maintInterval,
      lastDone: maintLastDone || null,
    });
    if (!created) return;
    setMaintenance((prev) => [...prev, created]);
    setMaintTitle('');
    setMaintInterval('90');
    setMaintLastDone('');
  };

  const markMaintenanceDone = (id: string) => {
    const done = todayKey();
    setMaintenance((prev) =>
      prev.map((task) =>
        task.id === id ? { ...task, lastDone: done, updatedAt: Date.now() } : task,
      ),
    );
  };

  return (
    <div className="space-y-5">
      {/* KPIs DEL HOGAR */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <article className="rounded-2xl border border-line bg-surface p-4 shadow-soft">
          <p className="text-[0.62rem] font-bold uppercase tracking-wider text-muted">
            Garantías vigentes
          </p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-ink">{warranties.length}</p>
          <p className="mt-0.5 text-[0.7rem] text-muted">De artículos comprados</p>
        </article>
        <article className="rounded-2xl border border-line bg-surface p-4 shadow-soft">
          <p className="text-[0.62rem] font-bold uppercase tracking-wider text-muted">
            Ambientes medidos
          </p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-ink">{sortedSpaces.length}</p>
          <p className="mt-0.5 text-[0.7rem] text-muted">En la libreta de medidas</p>
        </article>
        <article className="col-span-2 rounded-2xl border border-line bg-surface p-4 shadow-soft sm:col-span-1">
          <p className="text-[0.62rem] font-bold uppercase tracking-wider text-muted">
            Mantenimiento pendiente
          </p>
          <p
            className={`mt-1.5 text-2xl font-bold tabular-nums ${
              dueMaintenance > 0 ? 'text-danger' : 'text-low'
            }`}
          >
            {dueMaintenance}
          </p>
          <p className="mt-0.5 text-[0.7rem] text-muted">Vencidos o para hoy</p>
        </article>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* GARANTÍAS VIGENTES */}
        <section className="flex flex-col rounded-3xl border border-line bg-surface p-5 shadow-soft">
          <div className="flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent-soft text-accent">
              <Icon name="check" size={16} />
            </span>
            <div>
              <h3 className="text-sm font-bold text-ink">Garantías vigentes</h3>
              <p className="text-[0.7rem] text-muted">Calculadas desde la compra</p>
            </div>
          </div>

          {warranties.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-line px-3 py-6 text-center text-xs text-muted">
              Cargá la garantía en meses y el mes de compra de tus artículos para verlas acá.
            </p>
          ) : (
            <ul className="mt-4 space-y-2">
              {warranties.map(({ item, info }) => (
                <li
                  key={item.id}
                  className="rounded-xl border border-line bg-surface-2/40 px-3 py-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="min-w-0 truncate text-xs font-bold text-ink">{item.name}</p>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[0.62rem] font-bold ${
                        info.daysLeft <= 30
                          ? 'bg-medium-soft text-medium'
                          : 'bg-low-soft text-low'
                      }`}
                    >
                      {info.daysLeft} d
                    </span>
                  </div>
                  <p className="mt-0.5 text-[0.68rem] text-muted">
                    Hasta {dateFormatter.format(info.expiresAt)} · {info.months} meses
                  </p>
                  {(item.orderNumber || item.storeName) && (
                    <p className="mt-0.5 truncate text-[0.65rem] text-muted">
                      {item.storeName}
                      {item.orderNumber ? ` · Pedido ${item.orderNumber}` : ''}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* LIBRETA DE MEDIDAS */}
        <section className="flex flex-col rounded-3xl border border-line bg-surface p-5 shadow-soft">
          <div className="flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-high-soft text-high">
              <Icon name="dims" size={16} />
            </span>
            <div>
              <h3 className="text-sm font-bold text-ink">Libreta de medidas</h3>
              <p className="text-[0.7rem] text-muted">Ambientes y espacios en metros</p>
            </div>
          </div>

          <form onSubmit={handleAddSpace} className="mt-4 grid gap-2">
            <input
              type="text"
              value={spaceName}
              onChange={(event) => setSpaceName(event.target.value)}
              placeholder="Ambiente (ej. Cocina, Living)"
              maxLength={60}
              className={INPUT_CLASS}
            />
            <div className="grid grid-cols-3 gap-2">
              <div className="grid gap-1">
                <label className={LABEL_CLASS} htmlFor="space-width">
                  Ancho (m)
                </label>
                <input
                  id="space-width"
                  type="text"
                  inputMode="decimal"
                  value={spaceWidth}
                  onChange={(event) => setSpaceWidth(event.target.value)}
                  placeholder="0"
                  className={INPUT_CLASS}
                />
              </div>
              <div className="grid gap-1">
                <label className={LABEL_CLASS} htmlFor="space-length">
                  Largo (m)
                </label>
                <input
                  id="space-length"
                  type="text"
                  inputMode="decimal"
                  value={spaceLength}
                  onChange={(event) => setSpaceLength(event.target.value)}
                  placeholder="0"
                  className={INPUT_CLASS}
                />
              </div>
              <div className="grid gap-1">
                <label className={LABEL_CLASS} htmlFor="space-height">
                  Alto (m)
                </label>
                <input
                  id="space-height"
                  type="text"
                  inputMode="decimal"
                  value={spaceHeight}
                  onChange={(event) => setSpaceHeight(event.target.value)}
                  placeholder="—"
                  className={INPUT_CLASS}
                />
              </div>
            </div>
            <input
              type="text"
              value={spaceNotes}
              onChange={(event) => setSpaceNotes(event.target.value)}
              placeholder="Notas (ej. pared norte 2,4 m)"
              maxLength={240}
              className={INPUT_CLASS}
            />
            <button
              type="submit"
              className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-accent px-4 text-xs font-bold text-accent-on transition-opacity hover:opacity-90"
            >
              <Icon name="plus" size={14} /> Guardar ambiente
            </button>
          </form>

          {sortedSpaces.length > 0 && (
            <ul className="mt-4 space-y-2">
              {sortedSpaces.map((space) => {
                const area = spaceArea(space);
                return (
                  <li
                    key={space.id}
                    className="flex items-start justify-between gap-2 rounded-xl border border-line bg-surface-2/40 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-ink">{space.name}</p>
                      <p className="mt-0.5 text-[0.68rem] text-muted">
                        {space.width && space.length
                          ? `${metersFormatter.format(space.width)} × ${metersFormatter.format(space.length)} m`
                          : 'Medidas incompletas'}
                        {area !== null ? ` · ${metersFormatter.format(area)} m²` : ''}
                        {space.height ? ` · Alto ${metersFormatter.format(space.height)} m` : ''}
                      </p>
                      {space.notes && (
                        <p className="mt-0.5 line-clamp-2 text-[0.65rem] text-muted">
                          {space.notes}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setSpaces((prev) => prev.filter((entry) => entry.id !== space.id))
                      }
                      aria-label={`Eliminar ${space.name}`}
                      className="shrink-0 rounded-lg p-1.5 text-muted transition-colors hover:bg-danger-soft hover:text-danger"
                    >
                      <Icon name="delete" size={13} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* MANTENIMIENTO PERIÓDICO */}
        <section className="flex flex-col rounded-3xl border border-line bg-surface p-5 shadow-soft">
          <div className="flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-medium-soft text-medium">
              <Icon name="history" size={16} />
            </span>
            <div>
              <h3 className="text-sm font-bold text-ink">Mantenimiento</h3>
              <p className="text-[0.7rem] text-muted">Recordatorios periódicos</p>
            </div>
          </div>

          <form onSubmit={handleAddMaintenance} className="mt-4 grid gap-2">
            <input
              type="text"
              value={maintTitle}
              onChange={(event) => setMaintTitle(event.target.value)}
              placeholder="Tarea (ej. Limpiar filtros)"
              maxLength={60}
              className={INPUT_CLASS}
            />
            <div className="grid grid-cols-2 gap-2">
              <div className="grid gap-1">
                <label className={LABEL_CLASS} htmlFor="maint-interval">
                  Cada (días)
                </label>
                <input
                  id="maint-interval"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={3650}
                  value={maintInterval}
                  onChange={(event) => setMaintInterval(event.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <div className="grid gap-1">
                <label className={LABEL_CLASS} htmlFor="maint-last">
                  Última vez
                </label>
                <input
                  id="maint-last"
                  type="date"
                  value={maintLastDone}
                  onChange={(event) => setMaintLastDone(event.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
            </div>
            <button
              type="submit"
              className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-accent px-4 text-xs font-bold text-accent-on transition-opacity hover:opacity-90"
            >
              <Icon name="plus" size={14} /> Agregar recordatorio
            </button>
          </form>

          {maintenanceRows.length > 0 && (
            <ul className="mt-4 space-y-2">
              {maintenanceRows.map(({ task, status }) => (
                <li
                  key={task.id}
                  className="rounded-xl border border-line bg-surface-2/40 px-3 py-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="min-w-0 truncate text-xs font-bold text-ink">{task.title}</p>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[0.62rem] font-bold ${MAINTENANCE_BADGE[status.state]}`}
                    >
                      {MAINTENANCE_LABEL[status.state]}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[0.68rem] text-muted">
                    {dueLabel(status)} · cada {task.intervalDays} d
                    {task.lastDone
                      ? ` · Última: ${dateFormatter.format(parseDateOnly(task.lastDone) ?? new Date())}`
                      : ''}
                  </p>
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => markMaintenanceDone(task.id)}
                      className="inline-flex min-h-[28px] cursor-pointer items-center gap-1 rounded-lg bg-accent-soft px-2.5 text-[0.65rem] font-bold text-accent-ink transition-colors hover:bg-accent hover:text-accent-on"
                    >
                      <Icon name="check" size={12} /> Hecho hoy
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setMaintenance((prev) => prev.filter((entry) => entry.id !== task.id))
                      }
                      aria-label={`Eliminar ${task.title}`}
                      className="rounded-lg p-1.5 text-muted transition-colors hover:bg-danger-soft hover:text-danger"
                    >
                      <Icon name="delete" size={13} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <p className="text-[0.7rem] text-muted">
        Las medidas y los recordatorios se guardan con el respaldo de Mi Hogar. Las garantías se
        derivan de los artículos comprados con garantía y mes de compra.
      </p>
    </div>
  );
}
