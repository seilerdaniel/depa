'use client';

import { useMemo, useState, type SubmitEvent } from 'react';
import { useFinance, usePrefs, useToast } from '@/state/AppProvider';
import {
  analyzeRecurringExpenseStatus,
  currentMonthKey,
  moneyWithCurrency,
  parsePrice,
  sortAccountsByFavorite,
  toArs,
} from '@/lib/utils';
import {
  getFinalSubscriptionPrice,
  getMonthlyProratedArs,
  getPresetColorForName,
  isSubscriptionExpense,
  SUBSCRIPTION_CATEGORY,
  SUBSCRIPTION_PRESETS,
  TAX_PRESETS,
  type SubscriptionPreset,
} from '@/lib/subscriptions';
import type { Currency, RecurringExpense, RecurringFrequency } from '@/lib/types';
import { Icon } from './Icon';

const INPUT_CLASS =
  'w-full min-h-[42px] px-3 rounded-xl border border-line-strong bg-surface text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/20 transition-colors';
const LABEL_CLASS = 'text-[0.68rem] font-bold uppercase tracking-wider text-muted';

type StatusFilter = 'all' | 'active' | 'paused';
type CycleFilter = 'all' | 'mensual' | 'anual';
type ViewMode = 'grid' | 'compact' | 'list';

function getServiceMonogram(name: string): string {
  const clean = name.trim();
  if (!clean) return 'S';
  const parts = clean.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

export function SubscriptionsSection() {
  const {
    accounts,
    recurringExpenses,
    addRecurringExpense,
    updateRecurringExpense,
    deleteRecurringExpense,
    payRecurringExpense,
  } = useFinance();
  const { prefs } = usePrefs();
  const { showToast } = useToast();

  // Filtrar sólo los gastos recurrentes de categoría "Suscripciones"
  const subscriptions = useMemo(
    () => recurringExpenses.filter(isSubscriptionExpense),
    [recurringExpenses],
  );

  // --- VISTA Y FILTROS ---
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [cycleFilter, setCycleFilter] = useState<CycleFilter>('all');
  const [currencyFilter, setCurrencyFilter] = useState<'all' | Currency>('all');
  const [accountFilter, setAccountFilter] = useState<string>('all');

  const hasActiveFilters =
    statusFilter !== 'all' ||
    cycleFilter !== 'all' ||
    currencyFilter !== 'all' ||
    accountFilter !== 'all';

  const clearFilters = () => {
    setStatusFilter('all');
    setCycleFilter('all');
    setCurrencyFilter('all');
    setAccountFilter('all');
  };

  const filteredSubscriptions = useMemo(() => {
    return subscriptions.filter((sub) => {
      if (statusFilter === 'active' && !sub.active) return false;
      if (statusFilter === 'paused' && sub.active) return false;
      if (cycleFilter !== 'all' && sub.frequency !== cycleFilter) return false;
      const curr = sub.currency ?? 'ARS';
      if (currencyFilter !== 'all' && curr !== currencyFilter) return false;
      if (accountFilter !== 'all') {
        if (accountFilter === 'none' && sub.accountId !== null) return false;
        if (accountFilter !== 'none' && sub.accountId !== accountFilter) return false;
      }
      return true;
    });
  }, [subscriptions, statusFilter, cycleFilter, currencyFilter, accountFilter]);

  // --- KPIs ---
  const stats = useMemo(() => {
    let monthlyActiveArs = 0;
    let yearlyActiveArs = 0;
    let monthlyPausedArs = 0;
    let activeCount = 0;
    let pausedCount = 0;

    for (const sub of subscriptions) {
      const monthly = getMonthlyProratedArs(sub, prefs.usdRate ?? undefined);
      if (sub.active) {
        monthlyActiveArs += monthly;
        yearlyActiveArs +=
          sub.frequency === 'anual'
            ? toArs(getFinalSubscriptionPrice(sub), sub.currency ?? 'ARS', prefs.usdRate ?? undefined)
            : monthly * 12;
        activeCount += 1;
      } else {
        monthlyPausedArs += monthly;
        pausedCount += 1;
      }
    }

    return {
      monthlyActiveArs,
      yearlyActiveArs,
      monthlyPausedArs,
      activeCount,
      pausedCount,
    };
  }, [subscriptions, prefs.usdRate]);

  // --- FORMULARIO INLINE ---
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [frequency, setFrequency] = useState<RecurringFrequency>('mensual');
  const [currency, setCurrency] = useState<Currency>('ARS');
  const [amount, setAmount] = useState('');
  const [taxPercent, setTaxPercent] = useState<number>(0);
  const [accountId, setAccountId] = useState<string>('');
  const [dueDay, setDueDay] = useState<string>('10');
  const [active, setActive] = useState<boolean>(true);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const openForm = (sub?: RecurringExpense) => {
    if (sub) {
      setEditingId(sub.id);
      setName(sub.name);
      setFrequency(sub.frequency === 'anual' ? 'anual' : 'mensual');
      setCurrency(sub.currency ?? 'ARS');
      setAmount(String(sub.amount));
      setTaxPercent(sub.taxPercent ?? 0);
      setAccountId(sub.accountId ?? '');
      setDueDay(String(sub.dueDay || 10));
      setActive(sub.active);
      setNotes(sub.notes ?? '');
    } else {
      setEditingId(null);
      setName('');
      setFrequency('mensual');
      setCurrency('ARS');
      setAmount('');
      setTaxPercent(0);
      setAccountId(sortAccountsByFavorite(accounts)[0]?.id ?? '');
      setDueDay('10');
      setActive(true);
      setNotes('');
    }
    setFormError('');
    setIsFormOpen(true);
  };

  const closeForm = () => {
    setIsFormOpen(false);
    setEditingId(null);
    setFormError('');
  };

  const applyPreset = (preset: SubscriptionPreset) => {
    setName(preset.name);
    setCurrency(preset.defaultCurrency);
    setTaxPercent(preset.defaultTaxPercent);
    setFrequency(preset.defaultFrequency);
    setFormError('');
  };

  const previewFinalNative = useMemo(() => {
    const parsed = parsePrice(amount);
    if (!Number.isFinite(parsed) || parsed <= 0) return 0;
    return getFinalSubscriptionPrice({ amount: parsed, taxPercent });
  }, [amount, taxPercent]);

  const handleSubmit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError('');

    const cleanName = name.trim();
    if (!cleanName) {
      setFormError('Ingresá el nombre del servicio.');
      return;
    }

    const parsedAmount = parsePrice(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError('Ingresá un precio mayor a 0.');
      return;
    }

    const parsedDay = Math.min(31, Math.max(1, parseInt(dueDay, 10) || 10));
    const parsedTax = Math.min(200, Math.max(0, Number(taxPercent) || 0));

    if (editingId) {
      const current = subscriptions.find((s) => s.id === editingId);
      if (!current) return;
      const ok = updateRecurringExpense({
        ...current,
        name: cleanName,
        category: SUBSCRIPTION_CATEGORY,
        amount: parsedAmount,
        currency,
        taxPercent: parsedTax,
        dueDay: parsedDay,
        frequency,
        accountId: accountId || null,
        active,
        notes: notes.trim(),
      });
      if (ok) closeForm();
      else setFormError('No se pudo actualizar. Verificá que no exista otra suscripción con ese nombre.');
    } else {
      const ok = addRecurringExpense({
        name: cleanName,
        category: SUBSCRIPTION_CATEGORY,
        amount: parsedAmount,
        currency,
        taxPercent: parsedTax,
        dueDay: parsedDay,
        frequency,
        accountId: accountId || null,
        active,
        lastPaidMonth: null,
        notes: notes.trim(),
      });
      if (ok) closeForm();
      else setFormError('Ya existe una suscripción o gasto fijo con ese nombre.');
    }
  };

  const handleToggleActive = (sub: RecurringExpense) => {
    const nextActive = !sub.active;
    const ok = updateRecurringExpense({ ...sub, active: nextActive });
    if (ok) {
      showToast(nextActive ? `"${sub.name}" activada` : `"${sub.name}" pausada`);
    }
  };

  const monthKey = currentMonthKey();

  const renderStatusText = (
    sub: RecurringExpense,
    isPaid: boolean,
    status: ReturnType<typeof analyzeRecurringExpenseStatus>,
  ) => {
    if (!sub.active) {
      return <span className="text-muted">No suma al gasto mensual</span>;
    }
    if (isPaid) {
      return <span className="font-semibold text-low">Debitado este mes</span>;
    }
    if (status.state === 'overdue') {
      return <span className="font-bold text-danger">Venció el día {sub.dueDay}</span>;
    }
    if (status.state === 'due-soon') {
      return (
        <span className="font-bold text-medium">
          {status.daysUntilDue === 0
            ? 'Debita hoy'
            : `Debita en ${status.daysUntilDue} d (día ${sub.dueDay})`}
        </span>
      );
    }
    return <span className="text-muted">Cierra/debita día {sub.dueDay}</span>;
  };

  return (
    <section className="rounded-3xl border border-line bg-surface shadow-soft">
      {/* HEADER + KPIs */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line p-4 sm:px-6">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-ink">Suscripciones</h2>
            <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[0.65rem] font-bold text-accent-ink">
              {stats.activeCount} {stats.activeCount === 1 ? 'activa' : 'activas'}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-muted">
            Costo mensual real:{' '}
            <strong className="font-bold text-ink">
              {moneyWithCurrency(stats.monthlyActiveArs, 'ARS')}
            </strong>
            <span className="mx-1.5">·</span>
            Proyección anual: {moneyWithCurrency(stats.yearlyActiveArs, 'ARS')}
            {stats.pausedCount > 0 && (
              <span className="ml-2 text-low">
                · Ahorro por pausadas: {moneyWithCurrency(stats.monthlyPausedArs, 'ARS')}/mes
              </span>
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={() => openForm()}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-ink px-4 text-xs font-bold text-surface transition-colors hover:bg-ink/90"
        >
          <Icon name="plus" size={14} /> Nueva suscripción
        </button>
      </div>

      {/* BARRA DE FILTROS + SELECTOR DE VISTA */}
      {subscriptions.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-b border-line bg-surface-2/40 px-4 py-3 sm:px-6">
          {/* Estado */}
          <div className="flex items-center rounded-xl border border-line bg-surface p-0.5 text-xs">
            {(
              [
                { id: 'all', label: 'Todas' },
                { id: 'active', label: 'Activas' },
                { id: 'paused', label: 'Pausadas' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`cursor-pointer rounded-lg px-2.5 py-1 font-semibold transition-colors ${statusFilter === opt.id ? 'bg-ink text-surface' : 'text-muted hover:text-ink'
                  }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Ciclo */}
          <div className="flex items-center rounded-xl border border-line bg-surface p-0.5 text-xs">
            {(
              [
                { id: 'all', label: 'Todos los ciclos' },
                { id: 'mensual', label: 'Mensuales' },
                { id: 'anual', label: 'Anuales' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setCycleFilter(opt.id)}
                className={`cursor-pointer rounded-lg px-2.5 py-1 font-semibold transition-colors ${cycleFilter === opt.id ? 'bg-ink text-surface' : 'text-muted hover:text-ink'
                  }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Moneda */}
          <div className="flex items-center rounded-xl border border-line bg-surface p-0.5 text-xs">
            {(['all', 'ARS', 'USD'] as const).map((curr) => (
              <button
                key={curr}
                type="button"
                onClick={() => setCurrencyFilter(curr)}
                className={`cursor-pointer rounded-lg px-2.5 py-1 font-semibold transition-colors ${currencyFilter === curr ? 'bg-ink text-surface' : 'text-muted hover:text-ink'
                  }`}
              >
                {curr === 'all' ? 'ARS + USD' : curr}
              </button>
            ))}
          </div>

          {/* Cuenta / Billetera */}
          <select
            value={accountFilter}
            onChange={(e) => setAccountFilter(e.target.value)}
            aria-label="Filtrar por cuenta o billetera"
            className="h-8 cursor-pointer rounded-xl border border-line bg-surface px-2.5 text-xs font-semibold text-ink outline-none focus:border-accent"
          >
            <option value="all">Todas las billeteras/tarjetas</option>
            <option value="none">Sin cuenta asignada</option>
            {sortAccountsByFavorite(accounts).map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.name}
              </option>
            ))}
          </select>

          {/* Selector de vista */}
          <div
            role="group"
            aria-label="Cambiar vista de suscripciones"
            className="ml-auto flex items-center rounded-xl border border-line bg-surface p-0.5 text-xs"
          >
            {(
              [
                { id: 'grid', label: 'Grilla' },
                { id: 'compact', label: 'Compacta' },
                { id: 'list', label: 'Lista' },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                aria-pressed={viewMode === mode.id}
                onClick={() => setViewMode(mode.id)}
                className={`cursor-pointer rounded-lg px-2.5 py-1 font-semibold transition-colors ${viewMode === mode.id ? 'bg-accent text-accent-on' : 'text-muted hover:text-ink'
                  }`}
              >
                {mode.label}
              </button>
            ))}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl px-2.5 text-xs font-semibold text-muted transition-colors hover:bg-surface-3 hover:text-ink"
            >
              <Icon name="close" size={12} /> Limpiar
            </button>
          )}
        </div>
      )}

      <div className="p-4 sm:p-6">
        {/* LISTADO DE SUSCRIPCIONES */}
        {filteredSubscriptions.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line p-8 text-center">
            <p className="text-sm text-muted">
              {subscriptions.length === 0
                ? 'Todavía no cargaste suscripciones. Agregá Netflix, Crunchyroll, Spotify, iCloud o cualquier servicio recurrente.'
                : 'Ninguna suscripción coincide con los filtros aplicados.'}
            </p>
            {subscriptions.length === 0 ? (
              <button
                type="button"
                onClick={() => openForm()}
                className="mt-3 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-4 text-xs font-bold text-accent-on"
              >
                <Icon name="plus" size={14} /> Agregar primera suscripción
              </button>
            ) : (
              <button
                type="button"
                onClick={clearFilters}
                className="mt-2 text-xs font-bold text-accent hover:underline"
              >
                Restablecer filtros
              </button>
            )}
          </div>
        ) : viewMode === 'list' ? (
          <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface-2/40">
            {filteredSubscriptions.map((sub) => {
              const account = accounts.find((a) => a.id === sub.accountId);
              const finalNative = getFinalSubscriptionPrice(sub);
              const monthlyArs = getMonthlyProratedArs(sub, prefs.usdRate ?? undefined);
              const status = analyzeRecurringExpenseStatus(sub);
              const isPaid = sub.lastPaidMonth === monthKey;
              const badgeColor =
                getPresetColorForName(sub.name) ?? account?.color ?? 'var(--accent)';
              const curr = sub.currency ?? 'ARS';

              return (
                <div
                  key={sub.id}
                  className={`flex flex-col gap-3 p-3.5 transition-colors sm:flex-row sm:items-center sm:justify-between ${sub.active ? 'hover:bg-surface-2/75' : 'opacity-70 hover:bg-surface-2/50'
                    }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-xs font-bold text-white shadow-xs"
                      style={{
                        backgroundColor: sub.active ? badgeColor : 'var(--line-strong)',
                      }}
                    >
                      {getServiceMonogram(sub.name)}
                    </span>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-sm font-bold text-ink">{sub.name}</p>
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[0.62rem] font-bold uppercase tracking-wider ${sub.active
                              ? 'bg-low-soft text-low'
                              : 'bg-surface-3 text-muted'
                            }`}
                        >
                          {sub.active ? 'Activa' : 'Pausada'}
                        </span>
                        <span className="rounded-md border border-line bg-surface px-1.5 py-0.5 text-[0.62rem] font-semibold uppercase tracking-wider text-muted">
                          {sub.frequency === 'anual' ? 'Anual' : 'Mensual'}
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
                        <span>
                          {account ? account.name : 'Sin medio de pago asignado'}
                        </span>
                        <span>·</span>
                        {renderStatusText(sub, isPaid, status)}
                        {sub.notes && (
                          <>
                            <span>·</span>
                            <span className="truncate text-ink/75">{sub.notes}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
                    <div className="text-left sm:text-right">
                      <p className="text-sm font-bold tabular-nums text-ink">
                        {moneyWithCurrency(finalNative, curr)}
                        <span className="text-[0.68rem] font-semibold text-muted">
                          /{sub.frequency === 'anual' ? 'año' : 'mes'}
                        </span>
                      </p>
                      {(curr === 'USD' || sub.frequency === 'anual') && (
                        <p className="text-[0.68rem] text-muted">
                          ≈ {moneyWithCurrency(monthlyArs, 'ARS')}/mes
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(sub)}
                        className="cursor-pointer rounded-lg border border-line bg-surface px-2.5 py-1 text-[0.68rem] font-semibold text-muted transition-colors hover:text-ink"
                      >
                        {sub.active ? 'Pausar' : 'Activar'}
                      </button>

                      {sub.active && !isPaid && (
                        <button
                          type="button"
                          onClick={() => payRecurringExpense(sub.id)}
                          className="cursor-pointer rounded-lg bg-accent px-2.5 py-1 text-[0.68rem] font-bold text-accent-on transition-opacity hover:opacity-90"
                        >
                          Debitar
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => openForm(sub)}
                        className="rounded-lg p-1.5 text-muted transition-colors hover:bg-surface hover:text-ink"
                        title="Editar suscripción"
                      >
                        <Icon name="edit" size={14} />
                      </button>

                      {confirmDeleteId === sub.id ? (
                        <button
                          type="button"
                          onClick={() => {
                            deleteRecurringExpense(sub.id);
                            setConfirmDeleteId(null);
                          }}
                          onBlur={() => setConfirmDeleteId(null)}
                          className="rounded-lg bg-danger px-2 py-1 text-[11px] font-bold text-white"
                        >
                          Confirmar
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(sub.id)}
                          className="rounded-lg p-1.5 text-muted transition-colors hover:bg-danger-soft hover:text-danger"
                          title="Eliminar suscripción"
                        >
                          <Icon name="delete" size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div
            className={
              viewMode === 'compact'
                ? 'grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4'
                : 'grid gap-3 sm:grid-cols-2 lg:grid-cols-3'
            }
          >
            {filteredSubscriptions.map((sub) => {
              const account = accounts.find((a) => a.id === sub.accountId);
              const finalNative = getFinalSubscriptionPrice(sub);
              const monthlyArs = getMonthlyProratedArs(sub, prefs.usdRate ?? undefined);
              const status = analyzeRecurringExpenseStatus(sub);
              const isPaid = sub.lastPaidMonth === monthKey;
              const brandColor =
                getPresetColorForName(sub.name) ?? account?.color ?? 'var(--accent)';
              const curr = sub.currency ?? 'ARS';
              const hasTax = (sub.taxPercent ?? 0) > 0;
              const isCompact = viewMode === 'compact';

              return (
                <div
                  key={sub.id}
                  className={`relative flex flex-col justify-between overflow-hidden rounded-2xl border transition-all ${isCompact ? 'p-3' : 'p-4'
                    } ${sub.active
                      ? 'border-line bg-surface-2/80 shadow-sm hover:border-line-strong'
                      : 'border-line/70 bg-surface-2/35 opacity-70'
                    }`}
                >
                  {/* Barra lateral con color de marca o cuenta */}
                  <div
                    className="absolute inset-y-0 left-0 w-1.5"
                    style={{ backgroundColor: sub.active ? brandColor : 'var(--line-strong)' }}
                  />

                  {/* Top: Nombre + Badges + Acciones */}
                  <div className="flex items-start justify-between gap-2 pl-2">
                    <div className="flex min-w-0 items-start gap-2.5">
                      <span
                        aria-hidden="true"
                        className={`grid shrink-0 place-items-center rounded-xl font-bold text-white shadow-xs ${isCompact ? 'h-7 w-7 text-[0.65rem]' : 'h-8 w-8 text-[0.7rem]'
                          }`}
                        style={{
                          backgroundColor: sub.active ? brandColor : 'var(--line-strong)',
                        }}
                      >
                        {getServiceMonogram(sub.name)}
                      </span>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-sm font-bold text-ink">{sub.name}</p>
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[0.62rem] font-bold uppercase tracking-wider ${sub.active
                                ? 'bg-low-soft text-low'
                                : 'bg-surface-3 text-muted'
                              }`}
                          >
                            {sub.active ? 'Activa' : 'Pausada'}
                          </span>
                          <span className="rounded-md border border-line bg-surface px-1.5 py-0.5 text-[0.62rem] font-semibold uppercase tracking-wider text-muted">
                            {sub.frequency === 'anual' ? 'Anual' : 'Mensual'}
                          </span>
                        </div>

                        {/* Billetera / Tarjeta asignada */}
                        <div className="mt-1 flex items-center gap-1.5 text-xs text-muted">
                          {account ? (
                            <>
                              <span
                                className="inline-block h-2 w-2 shrink-0 rounded-full"
                                style={{ backgroundColor: account.color }}
                              />
                              <span className="truncate font-medium text-ink/85">
                                {account.name}
                              </span>
                            </>
                          ) : (
                            <span>Sin medio de pago asignado</span>
                          )}
                        </div>

                        {!isCompact && sub.notes && (
                          <p className="mt-0.5 truncate text-[0.68rem] text-muted">
                            {sub.notes}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Botones Editar / Eliminar */}
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openForm(sub)}
                        className="rounded-lg p-1.5 text-muted transition-colors hover:bg-surface hover:text-ink"
                        title="Editar suscripción"
                      >
                        <Icon name="edit" size={14} />
                      </button>

                      {confirmDeleteId === sub.id ? (
                        <button
                          type="button"
                          onClick={() => {
                            deleteRecurringExpense(sub.id);
                            setConfirmDeleteId(null);
                          }}
                          onBlur={() => setConfirmDeleteId(null)}
                          className="rounded-lg bg-danger px-2 py-1 text-[11px] font-bold text-white"
                        >
                          Confirmar
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(sub.id)}
                          className="rounded-lg p-1.5 text-muted transition-colors hover:bg-danger-soft hover:text-danger"
                          title="Eliminar suscripción"
                        >
                          <Icon name="delete" size={14} />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Medio: Precio final + Desglose impuestos/USD/Anual */}
                  <div className={`${isCompact ? 'mt-2.5' : 'mt-3.5'} pl-2`}>
                    <div className="flex items-baseline gap-2">
                      <p
                        className={`font-bold tabular-nums tracking-tight text-ink ${isCompact ? 'text-lg' : 'text-xl'
                          }`}
                      >
                        {moneyWithCurrency(finalNative, curr)}
                      </p>
                      <span className="text-[0.68rem] font-semibold text-muted">
                        /{sub.frequency === 'anual' ? 'año' : 'mes'}
                      </span>
                    </div>

                    <p className="mt-0.5 text-[0.68rem] text-muted">
                      {hasTax
                        ? `Base ${moneyWithCurrency(sub.amount, curr)} + ${sub.taxPercent}% imp.`
                        : 'Precio final con impuestos'}
                      {(curr === 'USD' || sub.frequency === 'anual') && (
                        <span className="font-semibold text-ink/80">
                          {' '}
                          · ≈ {moneyWithCurrency(monthlyArs, 'ARS')}/mes
                        </span>
                      )}
                    </p>
                  </div>

                  {/* Footer: Día de cobro + Toggle Activa/Pausada + Registrar débito */}
                  <div
                    className={`flex items-center justify-between gap-2 border-t border-line/70 pl-2 ${isCompact ? 'mt-2.5 pt-2' : 'mt-3.5 pt-2.5'
                      }`}
                  >
                    <div className="text-[0.68rem]">
                      {renderStatusText(sub, isPaid, status)}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(sub)}
                        className="cursor-pointer rounded-lg border border-line bg-surface px-2 py-1 text-[0.68rem] font-semibold text-muted transition-colors hover:text-ink"
                        title={sub.active ? 'Pausar suscripción' : 'Reactivar suscripción'}
                      >
                        {sub.active ? 'Pausar' : 'Activar'}
                      </button>

                      {sub.active && !isPaid && (
                        <button
                          type="button"
                          onClick={() => payRecurringExpense(sub.id)}
                          className="cursor-pointer rounded-lg bg-accent px-2.5 py-1 text-[0.68rem] font-bold text-accent-on transition-opacity hover:opacity-90"
                          title={
                            account
                              ? `Registrar débito en ${account.name}`
                              : 'Marcar como debitado este mes'
                          }
                        >
                          Debitar
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* FORMULARIO INLINE CON PRESETS */}
        {isFormOpen && (
          <form
            onSubmit={handleSubmit}
            className="mt-5 grid gap-4 rounded-2xl border border-line bg-surface-2/60 p-4 animate-in fade-in duration-200"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold text-ink">
                {editingId ? 'Editar suscripción' : 'Nueva suscripción'}
              </p>
              <button
                type="button"
                onClick={closeForm}
                className="text-xs font-semibold text-muted hover:text-ink"
              >
                Cerrar
              </button>
            </div>

            {/* PRESETS DE SERVICIOS CONOCIDOS */}
            {!editingId && (
              <div className="grid gap-1.5">
                <span className={LABEL_CLASS}>Servicios conocidos (autocompletar)</span>
                <div className="flex flex-wrap gap-1.5">
                  {SUBSCRIPTION_PRESETS.map((preset) => {
                    const selected = name.trim().toLowerCase() === preset.name.toLowerCase();
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => applyPreset(preset)}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors ${selected
                            ? 'border-ink bg-ink text-surface'
                            : 'border-line bg-surface text-ink hover:border-line-strong'
                          }`}
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: preset.color }}
                        />
                        {preset.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="grid gap-1.5">
                <label htmlFor="sub-name" className={LABEL_CLASS}>
                  Servicio
                </label>
                <input
                  id="sub-name"
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setFormError('');
                  }}
                  placeholder="Ej. Netflix, Crunchyroll"
                  maxLength={60}
                  required
                  className={INPUT_CLASS}
                />
              </div>

              <div className="grid gap-1.5">
                <label htmlFor="sub-frequency" className={LABEL_CLASS}>
                  Ciclo de cobro
                </label>
                <select
                  id="sub-frequency"
                  value={frequency}
                  onChange={(e) => setFrequency(e.target.value as RecurringFrequency)}
                  className={`${INPUT_CLASS} cursor-pointer`}
                >
                  <option value="mensual">Mensual</option>
                  <option value="anual">Anual (prorratea /12)</option>
                </select>
              </div>

              <div className="grid gap-1.5">
                <label htmlFor="sub-status" className={LABEL_CLASS}>
                  Estado
                </label>
                <select
                  id="sub-status"
                  value={active ? 'activa' : 'pausada'}
                  onChange={(e) => setActive(e.target.value === 'activa')}
                  className={`${INPUT_CLASS} cursor-pointer`}
                >
                  <option value="activa">Activa (se debita)</option>
                  <option value="pausada">Pausada / Inactiva</option>
                </select>
              </div>
            </div>

            {/* PRECIO + MONEDA + IMPUESTOS */}
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="grid gap-1.5">
                <label htmlFor="sub-currency" className={LABEL_CLASS}>
                  Moneda del plan
                </label>
                <select
                  id="sub-currency"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as Currency)}
                  className={`${INPUT_CLASS} cursor-pointer`}
                >
                  <option value="ARS">Pesos (ARS)</option>
                  <option value="USD">Dólares (USD)</option>
                </select>
              </div>

              <div className="grid gap-1.5">
                <label htmlFor="sub-amount" className={LABEL_CLASS}>
                  Precio {taxPercent > 0 ? 'base (sin imp.)' : 'final'}
                </label>
                <input
                  id="sub-amount"
                  type="text"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => {
                    setAmount(e.target.value);
                    setFormError('');
                  }}
                  placeholder="0"
                  required
                  className={INPUT_CLASS}
                />
              </div>

              <div className="grid gap-1.5">
                <label htmlFor="sub-tax" className={LABEL_CLASS}>
                  Recargo impuestos (%)
                </label>
                <input
                  id="sub-tax"
                  type="number"
                  min={0}
                  max={200}
                  step="any"
                  value={taxPercent}
                  onChange={(e) => setTaxPercent(Number(e.target.value) || 0)}
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            {/* PILLS RÁPIDAS DE IMPUESTOS + VISTA PREVIA */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {TAX_PRESETS.map((tp) => (
                  <button
                    key={tp.value}
                    type="button"
                    onClick={() => setTaxPercent(tp.value)}
                    title={tp.desc}
                    className={`cursor-pointer rounded-lg px-2 py-1 text-[0.7rem] font-semibold transition-colors ${taxPercent === tp.value
                        ? 'bg-accent text-accent-on'
                        : 'bg-surface-2 text-muted hover:text-ink'
                      }`}
                  >
                    {tp.label}
                  </button>
                ))}
              </div>

              {previewFinalNative > 0 && (
                <p className="text-xs text-muted">
                  Total por cobro:{' '}
                  <strong className="font-bold text-ink">
                    {moneyWithCurrency(previewFinalNative, currency)}
                  </strong>
                  {currency === 'USD' && (
                    <span className="ml-1">
                      (≈{' '}
                      {moneyWithCurrency(
                        toArs(previewFinalNative, 'USD', prefs.usdRate ?? undefined),
                        'ARS',
                      )}
                      )
                    </span>
                  )}
                </p>
              )}
            </div>

            {/* CUENTA ASIGNADA + DÍA DE COBRO + NOTAS */}
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="grid gap-1.5">
                <label htmlFor="sub-account" className={LABEL_CLASS}>
                  Billetera / Tarjeta asignada
                </label>
                <select
                  id="sub-account"
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  className={`${INPUT_CLASS} cursor-pointer`}
                >
                  <option value="">Sin asignar</option>
                  {sortAccountsByFavorite(accounts).map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({acc.currency ?? 'ARS'})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-1.5">
                <label htmlFor="sub-day" className={LABEL_CLASS}>
                  Día de cobro del mes
                </label>
                <input
                  id="sub-day"
                  type="number"
                  min={1}
                  max={31}
                  value={dueDay}
                  onChange={(e) => setDueDay(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="grid gap-1.5">
                <label htmlFor="sub-notes" className={LABEL_CLASS}>
                  Plan / Notas (opcional)
                </label>
                <input
                  id="sub-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ej. Plan Familiar 4K"
                  maxLength={120}
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            {formError && (
              <p
                role="alert"
                className="rounded-xl bg-danger-soft px-3 py-2 text-xs font-semibold text-danger"
              >
                {formError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 border-t border-line pt-3">
              <button
                type="button"
                onClick={closeForm}
                className="min-h-[40px] rounded-xl px-4 text-xs font-semibold text-muted hover:bg-surface-3 hover:text-ink"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-5 text-xs font-bold text-accent-on shadow-sm hover:bg-accent-ink"
              >
                <Icon name="check" size={15} />{' '}
                {editingId ? 'Guardar cambios' : 'Agregar suscripción'}
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}