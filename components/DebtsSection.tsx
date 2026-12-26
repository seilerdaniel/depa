'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useFinance, useToast } from '@/state/AppProvider';
import { createId, money, parsePrice, sortAccountsByFavorite } from '@/lib/utils';
import {
  addDebtPayment,
  deriveDebtStatus,
  getDebtPaidAmount,
  getDebtRemainingAmount,
  loadDebts,
  projectDebtsCashflow,
  saveDebts,
} from '@/lib/debts';
import type {
  Account,
  DebtCashflowMonth,
  DebtDirection,
  DebtItem,
  DebtPayment,
  DebtStatus,
} from '@/lib/types';
import { Icon } from './Icon';

// ==========================================
// DEUDAS Y COMPROMISOS
// ==========================================

const INPUT_CLASS =
  'w-full min-h-[44px] rounded-xl border border-line-strong bg-surface px-3 text-[0.95rem] text-ink placeholder:text-muted transition-colors focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/20';

const TEXTAREA_CLASS =
  'w-full min-h-[70px] resize-y rounded-xl border border-line-strong bg-surface px-3 py-2.5 text-[0.95rem] text-ink placeholder:text-muted transition-colors focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/20';

const LABEL_CLASS = 'text-[0.68rem] font-bold uppercase tracking-wider text-muted';

const CHIP_CLASS = 'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.62rem] font-bold';

const EMPTY_ACCOUNTS: Account[] = [];

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

const DIRECTION_META: Record<
  DebtDirection,
  { label: string; short: string; chip: string; icon: string }
> = {
  owed_by_me: {
    label: 'Deuda a pagar',
    short: 'A pagar',
    chip: 'bg-danger-soft text-danger',
    icon: 'arrow-up',
  },
  owed_to_me: {
    label: 'Dinero a cobrar',
    short: 'A cobrar',
    chip: 'bg-accent-soft text-accent-ink',
    icon: 'arrow-down',
  },
};

const STATUS_META: Record<DebtStatus, { label: string; chip: string }> = {
  open: { label: 'Pendiente', chip: 'bg-surface-3 text-muted' },
  partial: { label: 'Parcial', chip: 'bg-medium-soft text-medium' },
  paid: { label: 'Saldada', chip: 'bg-accent-soft text-accent-ink' },
};

type DebtFilter = 'todas' | 'pendientes' | 'saldadas';
type DirectionFilter = 'todas' | DebtDirection;

const FILTER_OPTIONS: { id: DebtFilter; label: string }[] = [
  { id: 'pendientes', label: 'Pendientes' },
  { id: 'saldadas', label: 'Saldadas' },
  { id: 'todas', label: 'Todas' },
];

function dayKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function monthKey(date: Date): string {
  return dayKey(date).slice(0, 7);
}

function formatMonthLabel(key: string): string {
  const [year, month] = key.split('-');
  if (!year || !month) return key;
  return `${month}/${year}`;
}

function formatDateLabel(key: string): string {
  const [year, month, day] = key.split('-');
  if (!year || !month || !day) return key;
  return `${day}/${month}/${year}`;
}

function dateToTimestamp(key: string): number {
  const parsed = new Date(`${key}T12:00:00`);
  return Number.isNaN(parsed.getTime()) ? Date.now() : parsed.getTime();
}

function progressPercent(paid: number, total: number): number {
  if (!Number.isFinite(total) || total <= 0) return 0;
  return Math.max(0, Math.min(100, (paid / total) * 100));
}

export function DebtsSection() {
  const finance = useFinance();
  const toast = useToast();

  const accounts = Array.isArray(finance?.accounts) ? finance.accounts : EMPTY_ACCOUNTS;
  const addTransaction = finance?.addTransaction;

  const notify = (message: string) => {
    try {
      toast?.showToast?.(message);
    } catch {
      // Sin sistema de toasts disponible: la acción igual se completa.
    }
  };

  const monthNow = useMemo(() => monthKey(new Date()), []);
  const today = useMemo(() => dayKey(new Date()), []);

  const [debts, setDebts] = useState<DebtItem[]>(() =>
    typeof window === 'undefined' ? [] : loadDebts(),
  );

  useEffect(() => {
    const reload = () => setDebts(loadDebts());
    window.addEventListener('depa:restore-lifestyle-modules', reload);
    return () => window.removeEventListener('depa:restore-lifestyle-modules', reload);
  }, []);

  const commit = (next: DebtItem[]) => {
    setDebts(next);
    saveDebts(next);
  };

  // ----- FILTROS -----
  const [filter, setFilter] = useState<DebtFilter>('pendientes');
  const [directionFilter, setDirectionFilter] = useState<DirectionFilter>('todas');

  // ----- FORMULARIO -----
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [direction, setDirection] = useState<DebtDirection>('owed_by_me');
  const [totalAmount, setTotalAmount] = useState('');
  const [targetMonth, setTargetMonth] = useState('');
  const [monthlyInstallment, setMonthlyInstallment] = useState('');
  const [accountId, setAccountId] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');

  // ----- PAGOS PARCIALES -----
  const [payingId, setPayingId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState('');
  const [payAccountId, setPayAccountId] = useState('');
  const [payNote, setPayNote] = useState('');
  const [payError, setPayError] = useState('');

  // ----- HISTORIAL / ELIMINACIÓN -----
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const totals = useMemo(() => {
    let payable = 0;
    let receivable = 0;
    let paid = 0;
    for (const debt of debts) {
      paid += getDebtPaidAmount(debt);
      const remaining = getDebtRemainingAmount(debt);
      if (remaining <= 0) continue;
      if (debt.direction === 'owed_to_me') receivable += remaining;
      else payable += remaining;
    }
    return { payable, receivable, paid, active: debts.filter((d) => getDebtRemainingAmount(d) > 0).length };
  }, [debts]);

  const projection = useMemo(
    () => projectDebtsCashflow(debts, 6, monthNow),
    [debts, monthNow],
  );

  const nextMonthCommitment = projection[0]?.outflow ?? 0;

  const filtered = useMemo(() => {
    return debts
      .filter((debt) => {
        const settled = getDebtRemainingAmount(debt) <= 0;
        if (filter === 'pendientes' && settled) return false;
        if (filter === 'saldadas' && !settled) return false;
        if (directionFilter !== 'todas' && debt.direction !== directionFilter) return false;
        return true;
      })
      .sort((a, b) => {
        const settledA = getDebtRemainingAmount(a) <= 0 ? 1 : 0;
        const settledB = getDebtRemainingAmount(b) <= 0 ? 1 : 0;
        if (settledA !== settledB) return settledA - settledB;
        if (a.targetMonth !== b.targetMonth) return a.targetMonth.localeCompare(b.targetMonth);
        return b.createdAt - a.createdAt;
      });
  }, [debts, filter, directionFilter]);

  const accountName = (id?: string | null): string | null => {
    if (!id) return null;
    return accounts.find((account) => account.id === id)?.name ?? null;
  };

  // ----- FORMULARIO -----
  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setDirection('owed_by_me');
    setTotalAmount('');
    setTargetMonth(monthNow);
    setMonthlyInstallment('');
    setAccountId('');
    setNotes('');
    setFormError('');
  };

  const openCreate = () => {
    resetForm();
    setTargetMonth(monthNow);
    setFormOpen(true);
    setPayingId(null);
    setConfirmDeleteId(null);
  };

  const closeForm = () => {
    setFormOpen(false);
    resetForm();
  };

  const openEdit = (debt: DebtItem) => {
    setEditingId(debt.id);
    setTitle(debt.title);
    setDirection(debt.direction);
    setTotalAmount(String(debt.totalAmount));
    setTargetMonth(debt.targetMonth);
    setMonthlyInstallment(
      debt.monthlyInstallment != null && debt.monthlyInstallment > 0
        ? String(debt.monthlyInstallment)
        : '',
    );
    setAccountId(debt.accountId ?? '');
    setNotes(debt.notes ?? '');
    setFormError('');
    setFormOpen(true);
    setPayingId(null);
    setConfirmDeleteId(null);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setFormError('Ingresá un título para la deuda o compromiso.');
      return;
    }

    const parsedTotal = parsePrice(totalAmount);
    if (!Number.isFinite(parsedTotal) || parsedTotal <= 0) {
      setFormError('El monto total tiene que ser mayor a cero.');
      return;
    }

    const cleanTarget = targetMonth.trim();
    if (!MONTH_RE.test(cleanTarget)) {
      setFormError('El mes objetivo tiene que tener el formato AAAA-MM.');
      return;
    }

    let parsedInstallment: number | null = null;
    if (monthlyInstallment.trim() !== '') {
      const parsed = parsePrice(monthlyInstallment);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        setFormError('La cuota mensual tiene que ser un número mayor a cero.');
        return;
      }
      parsedInstallment = parsed;
    }

    const now = Date.now();
    const existing = editingId ? debts.find((debt) => debt.id === editingId) : undefined;

    if (existing) {
      const nextBase: DebtItem = {
        ...existing,
        title: cleanTitle,
        direction,
        totalAmount: parsedTotal,
        targetMonth: cleanTarget,
        monthlyInstallment: parsedInstallment,
        accountId: accountId || null,
        notes: notes.trim(),
        updatedAt: now,
      };
      const updated: DebtItem = { ...nextBase, status: deriveDebtStatus(nextBase) };
      commit(debts.map((debt) => (debt.id === updated.id ? updated : debt)));
      notify('Deuda actualizada.');
    } else {
      const created: DebtItem = {
        id: createId(),
        title: cleanTitle,
        direction,
        totalAmount: parsedTotal,
        targetMonth: cleanTarget,
        monthlyInstallment: parsedInstallment,
        accountId: accountId || null,
        notes: notes.trim(),
        payments: [],
        status: 'open',
        createdAt: now,
        updatedAt: now,
      };
      commit([created, ...debts]);
      notify('Deuda o compromiso agregado.');
    }

    closeForm();
  };

  // ----- PAGOS -----
  const openPayment = (debt: DebtItem) => {
    setPayingId(debt.id);
    setPayAmount('');
    setPayDate(today);
    setPayAccountId(debt.accountId ?? '');
    setPayNote('');
    setPayError('');
    setConfirmDeleteId(null);
  };

  const closePayment = () => {
    setPayingId(null);
    setPayAmount('');
    setPayDate('');
    setPayAccountId('');
    setPayNote('');
    setPayError('');
  };

  const handlePayment = (event: FormEvent<HTMLFormElement>, debt: DebtItem) => {
    event.preventDefault();

    const remaining = getDebtRemainingAmount(debt);
    if (remaining <= 0) {
      setPayError('Esta deuda ya está saldada.');
      return;
    }

    const parsed = parsePrice(payAmount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setPayError('El monto del abono tiene que ser mayor a cero.');
      return;
    }

    const cleanDate = DATE_RE.test(payDate) ? payDate : today;
    const applied = Math.min(parsed, remaining);

    const payment: DebtPayment = {
      id: createId(),
      amount: applied,
      date: cleanDate,
      accountId: payAccountId || undefined,
      note: payNote.trim() || undefined,
      createdAt: Date.now(),
    };

    const updated = addDebtPayment(debt, payment);
    commit(debts.map((item) => (item.id === debt.id ? updated : item)));

    let accountApplied = false;
    if (payAccountId && typeof addTransaction === 'function') {
      try {
        accountApplied = Boolean(
          addTransaction({
            accountId: payAccountId,
            type: debt.direction === 'owed_by_me' ? 'gasto' : 'ingreso',
            amount: applied,
            date: dateToTimestamp(cleanDate),
            category: 'Deudas',
            notes: `${debt.direction === 'owed_by_me' ? 'Abono' : 'Cobro'}: ${debt.title}`,
          }),
        );
      } catch {
        accountApplied = false;
      }
    }

    closePayment();
    notify(
      accountApplied
        ? 'Abono registrado y movimiento cargado en la cuenta.'
        : 'Abono parcial registrado.',
    );
  };

  // ----- ELIMINACIÓN -----
  const handleDelete = (debt: DebtItem) => {
    commit(debts.filter((item) => item.id !== debt.id));
    setConfirmDeleteId(null);
    if (expandedId === debt.id) setExpandedId(null);
    notify(`Deuda "${debt.title}" eliminada.`);
  };

  return (
    <section className="rounded-3xl border border-line bg-surface shadow-soft">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line p-4 sm:px-6">
        <div>
          <h2 className="text-base font-bold text-ink">Deudas y compromisos</h2>
          <p className="mt-0.5 text-xs text-muted">
            Deudas propias y dinero a cobrar con pagos parciales, saldo pendiente y proyección
            mensual.
          </p>
        </div>
        <button
          type="button"
          onClick={formOpen ? closeForm : openCreate}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-4 text-xs font-bold text-accent-on transition-colors hover:bg-accent-ink"
        >
          <Icon name={formOpen ? 'cancel' : 'plus'} size={14} />
          {formOpen ? 'Cerrar' : 'Nueva deuda'}
        </button>
      </header>

      <div className="space-y-4 p-4 sm:p-6">
        {/* RESUMEN */}
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-line bg-surface-2/40 px-4 py-3">
            <p className={LABEL_CLASS}>Por pagar</p>
            <p className="mt-1 text-lg font-bold tabular-nums text-danger">{money(totals.payable)}</p>
            <p className="text-[0.68rem] text-muted">Saldo pendiente de deudas propias.</p>
          </div>
          <div className="rounded-2xl border border-line bg-surface-2/40 px-4 py-3">
            <p className={LABEL_CLASS}>Por cobrar</p>
            <p className="mt-1 text-lg font-bold tabular-nums text-accent-ink">
              {money(totals.receivable)}
            </p>
            <p className="text-[0.68rem] text-muted">Dinero pendiente de cobro.</p>
          </div>
          <div className="rounded-2xl border border-line bg-surface-2/40 px-4 py-3">
            <p className={LABEL_CLASS}>Compromiso del mes</p>
            <p className="mt-1 text-lg font-bold tabular-nums text-ink">
              {money(nextMonthCommitment)}
            </p>
            <p className="text-[0.68rem] text-muted">Cuotas estimadas para {formatMonthLabel(monthNow)}.</p>
          </div>
          <div className="rounded-2xl border border-line bg-surface-2/40 px-4 py-3">
            <p className={LABEL_CLASS}>Total abonado</p>
            <p className="mt-1 text-lg font-bold tabular-nums text-ink">{money(totals.paid)}</p>
            <p className="text-[0.68rem] text-muted">
              {totals.active} {totals.active === 1 ? 'deuda activa' : 'deudas activas'}.
            </p>
          </div>
        </div>

        {/* FORMULARIO */}
        {formOpen && (
          <form
            onSubmit={handleSubmit}
            className="space-y-3 rounded-2xl border border-line bg-surface-2/30 p-4"
          >
            <h3 className="text-sm font-bold text-ink">
              {editingId ? 'Editar deuda o compromiso' : 'Nueva deuda o compromiso'}
            </h3>

            <div className="grid gap-3 md:grid-cols-2">
              <div className="grid gap-1.5 md:col-span-2">
                <label className={LABEL_CLASS} htmlFor="debt-title">
                  Título
                </label>
                <input
                  id="debt-title"
                  type="text"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="Ej. Préstamo familiar, cuota Notebook, alquiler..."
                  maxLength={120}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="grid gap-1.5">
                <label className={LABEL_CLASS} htmlFor="debt-direction">
                  Dirección
                </label>
                <select
                  id="debt-direction"
                  value={direction}
                  onChange={(event) => setDirection(event.target.value as DebtDirection)}
                  className={INPUT_CLASS}
                >
                  <option value="owed_by_me">Debo pagar</option>
                  <option value="owed_to_me">Me deben cobrar</option>
                </select>
              </div>

              <div className="grid gap-1.5">
                <label className={LABEL_CLASS} htmlFor="debt-total">
                  Monto total
                </label>
                <input
                  id="debt-total"
                  type="text"
                  inputMode="decimal"
                  value={totalAmount}
                  onChange={(event) => setTotalAmount(event.target.value)}
                  placeholder="0"
                  className={INPUT_CLASS}
                />
              </div>

              <div className="grid gap-1.5">
                <label className={LABEL_CLASS} htmlFor="debt-target-month">
                  Mes objetivo
                </label>
                <input
                  id="debt-target-month"
                  type="month"
                  value={targetMonth}
                  onChange={(event) => setTargetMonth(event.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="grid gap-1.5">
                <label className={LABEL_CLASS} htmlFor="debt-installment">
                  Cuota mensual estimada (opcional)
                </label>
                <input
                  id="debt-installment"
                  type="text"
                  inputMode="decimal"
                  value={monthlyInstallment}
                  onChange={(event) => setMonthlyInstallment(event.target.value)}
                  placeholder="Sin cuota fija"
                  className={INPUT_CLASS}
                />
              </div>

              <div className="grid gap-1.5">
                <label className={LABEL_CLASS} htmlFor="debt-account">
                  Cuenta vinculada (opcional)
                </label>
                <select
                  id="debt-account"
                  value={accountId}
                  onChange={(event) => setAccountId(event.target.value)}
                  className={INPUT_CLASS}
                >
                  <option value="">Sin cuenta</option>
                  {sortAccountsByFavorite(accounts).map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-1.5">
                <label className={LABEL_CLASS} htmlFor="debt-notes">
                  Notas
                </label>
                <textarea
                  id="debt-notes"
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Detalle, condiciones, recordatorios..."
                  maxLength={400}
                  className={TEXTAREA_CLASS}
                />
              </div>
            </div>

            {formError && (
              <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm font-medium text-danger">
                {formError}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">
              <button
                type="button"
                onClick={closeForm}
                className="min-h-[42px] rounded-xl px-4 text-sm font-semibold text-muted transition-colors hover:bg-surface-3 hover:text-ink"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-accent px-5 text-sm font-bold text-accent-on transition-colors hover:bg-accent-ink"
              >
                <Icon name="check" size={16} />
                {editingId ? 'Guardar cambios' : 'Crear deuda'}
              </button>
            </div>
          </form>
        )}

        {/* FILTROS */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-xl border border-line bg-surface p-1">
            {FILTER_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => setFilter(option.id)}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-[0.7rem] font-bold transition-colors ${
                  filter === option.id
                    ? 'bg-accent text-accent-on'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
          <div className="inline-flex rounded-xl border border-line bg-surface p-1">
            {(
              [
                { id: 'todas', label: 'Todas' },
                { id: 'owed_by_me', label: 'A pagar' },
                { id: 'owed_to_me', label: 'A cobrar' },
              ] as { id: DirectionFilter; label: string }[]
            ).map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => setDirectionFilter(option.id)}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-[0.7rem] font-bold transition-colors ${
                  directionFilter === option.id
                    ? 'bg-surface-3 text-ink'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {/* LISTADO */}
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line bg-surface-2/20 px-4 py-10 text-center">
            <p className="text-sm font-bold text-ink">No hay deudas en esta vista</p>
            <p className="mt-1 text-xs text-muted">
              Creá una deuda o compromiso para registrar abonos parciales y ver la proyección.
            </p>
          </div>
        ) : (
          <ul className="grid gap-3 xl:grid-cols-2">
            {filtered.map((debt) => {
              const paid = getDebtPaidAmount(debt);
              const remaining = getDebtRemainingAmount(debt);
              const pct = progressPercent(paid, debt.totalAmount);
              const directionMeta = DIRECTION_META[debt.direction];
              const statusMeta = STATUS_META[debt.status];
              const linkedAccount = accountName(debt.accountId);
              const isPaying = payingId === debt.id;
              const isExpanded = expandedId === debt.id;
              const isConfirmingDelete = confirmDeleteId === debt.id;

              return (
                <li
                  key={debt.id}
                  className="rounded-2xl border border-line bg-surface-2/20 p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-bold text-ink">{debt.title}</h3>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span className={`${CHIP_CLASS} ${directionMeta.chip}`}>
                          <Icon name={directionMeta.icon} size={11} />
                          {directionMeta.short}
                        </span>
                        <span className={`${CHIP_CLASS} ${statusMeta.chip}`}>{statusMeta.label}</span>
                        <span className={`${CHIP_CLASS} bg-surface-3 text-muted`}>
                          <Icon name="calendar" size={11} />
                          {formatMonthLabel(debt.targetMonth)}
                        </span>
                        {debt.monthlyInstallment != null && debt.monthlyInstallment > 0 && (
                          <span className={`${CHIP_CLASS} bg-surface-3 text-muted`}>
                            Cuota {money(debt.monthlyInstallment)}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-[0.62rem] font-bold uppercase tracking-wider text-muted">
                        {debt.direction === 'owed_by_me' ? 'Saldo' : 'A cobrar'}
                      </p>
                      <p
                        className={`text-base font-bold tabular-nums ${
                          remaining > 0 ? 'text-ink' : 'text-muted line-through'
                        }`}
                      >
                        {money(remaining)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3">
                    <div className="flex items-center justify-between text-[0.65rem] font-semibold text-muted">
                      <span>Abonado {money(paid)}</span>
                      <span>{Math.round(pct)}%</span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface-3">
                      <div
                        className={`h-full rounded-full ${
                          remaining <= 0 ? 'bg-accent' : 'bg-medium'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[0.65rem] text-muted">
                      <span>Total {money(debt.totalAmount)}</span>
                      <span>{linkedAccount ? `Cuenta: ${linkedAccount}` : 'Sin cuenta vinculada'}</span>
                    </div>
                  </div>

                  {debt.notes && (
                    <p className="mt-2 rounded-lg bg-surface-2/60 px-2.5 py-1.5 text-[0.7rem] text-muted">
                      {debt.notes}
                    </p>
                  )}

                  <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-line/60 pt-2">
                    {remaining > 0 && (
                      <button
                        type="button"
                        onClick={() => (isPaying ? closePayment() : openPayment(debt))}
                        className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-lg bg-accent-soft px-2.5 text-[0.68rem] font-bold text-accent-ink transition-colors hover:bg-accent hover:text-accent-on"
                      >
                        <Icon name="wallet" size={12} />
                        {isPaying ? 'Cancelar abono' : 'Registrar abono'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : debt.id)}
                      className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-lg border border-line bg-surface px-2.5 text-[0.68rem] font-bold text-muted transition-colors hover:text-ink"
                    >
                      <Icon name="history" size={12} />
                      {isExpanded ? 'Ocultar pagos' : `Pagos (${debt.payments.length})`}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(debt)}
                      className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-lg border border-line bg-surface px-2.5 text-[0.68rem] font-bold text-muted transition-colors hover:text-ink"
                    >
                      <Icon name="edit" size={12} />
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(isConfirmingDelete ? null : debt.id)}
                      className={`ml-auto inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-lg px-2.5 text-[0.68rem] font-bold transition-colors ${
                        isConfirmingDelete
                          ? 'bg-danger text-white'
                          : 'text-muted hover:bg-danger-soft hover:text-danger'
                      }`}
                    >
                      <Icon name={isConfirmingDelete ? 'check' : 'delete'} size={12} />
                      {isConfirmingDelete ? 'Confirmar' : 'Eliminar'}
                    </button>
                    {isConfirmingDelete && (
                      <button
                        type="button"
                        onClick={() => handleDelete(debt)}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-danger/40 px-2.5 text-[0.66rem] font-bold text-danger"
                      >
                        Sí, borrar
                      </button>
                    )}
                  </div>

                  {isPaying && (
                    <form
                      onSubmit={(event) => handlePayment(event, debt)}
                      className="mt-3 space-y-2 rounded-xl border border-line bg-surface p-3"
                    >
                      <p className="text-[0.7rem] font-bold text-ink">
                        Abono para {debt.title} · saldo {money(remaining)}
                      </p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <div className="grid gap-1">
                          <label className={LABEL_CLASS} htmlFor={`pay-amount-${debt.id}`}>
                            Monto
                          </label>
                          <input
                            id={`pay-amount-${debt.id}`}
                            type="text"
                            inputMode="decimal"
                            value={payAmount}
                            onChange={(event) => setPayAmount(event.target.value)}
                            placeholder={String(remaining)}
                            className={INPUT_CLASS}
                          />
                        </div>
                        <div className="grid gap-1">
                          <label className={LABEL_CLASS} htmlFor={`pay-date-${debt.id}`}>
                            Fecha
                          </label>
                          <input
                            id={`pay-date-${debt.id}`}
                            type="date"
                            value={payDate}
                            onChange={(event) => setPayDate(event.target.value)}
                            className={INPUT_CLASS}
                          />
                        </div>
                        <div className="grid gap-1">
                          <label className={LABEL_CLASS} htmlFor={`pay-account-${debt.id}`}>
                            Cuenta (opcional)
                          </label>
                          <select
                            id={`pay-account-${debt.id}`}
                            value={payAccountId}
                            onChange={(event) => setPayAccountId(event.target.value)}
                            className={INPUT_CLASS}
                          >
                            <option value="">Sin movimiento de cuenta</option>
                            {sortAccountsByFavorite(accounts).map((account) => (
                              <option key={account.id} value={account.id}>
                                {account.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="grid gap-1">
                          <label className={LABEL_CLASS} htmlFor={`pay-note-${debt.id}`}>
                            Nota (opcional)
                          </label>
                          <input
                            id={`pay-note-${debt.id}`}
                            type="text"
                            value={payNote}
                            onChange={(event) => setPayNote(event.target.value)}
                            placeholder="Ej. transferencia, efectivo..."
                            maxLength={200}
                            className={INPUT_CLASS}
                          />
                        </div>
                      </div>
                      {payError && (
                        <p role="alert" className="text-xs font-semibold text-danger">
                          {payError}
                        </p>
                      )}
                      <div className="flex justify-end">
                        <button
                          type="submit"
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-accent px-3 text-xs font-bold text-accent-on transition-colors hover:bg-accent-ink"
                        >
                          <Icon name="check" size={13} />
                          Registrar abono
                        </button>
                      </div>
                    </form>
                  )}

                  {isExpanded && (
                    <div className="mt-3 rounded-xl border border-line bg-surface p-3">
                      <p className={`${LABEL_CLASS} mb-1`}>Historial de pagos</p>
                      {debt.payments.length === 0 ? (
                        <p className="text-[0.7rem] text-muted">Todavía no hay abonos registrados.</p>
                      ) : (
                        <ul className="space-y-1">
                          {[...debt.payments]
                            .sort((a, b) => b.date.localeCompare(a.date))
                            .map((payment) => (
                              <li
                                key={payment.id}
                                className="flex items-start justify-between gap-2 rounded-lg bg-surface-2/50 px-2.5 py-1.5"
                              >
                                <div className="min-w-0">
                                  <p className="text-[0.7rem] font-bold text-ink">
                                    {money(payment.amount)}
                                  </p>
                                  <p className="text-[0.62rem] text-muted">
                                    {formatDateLabel(payment.date)}
                                    {payment.accountId
                                      ? ` · ${accountName(payment.accountId) ?? 'Cuenta'}`
                                      : ''}
                                    {payment.note ? ` · ${payment.note}` : ''}
                                  </p>
                                </div>
                              </li>
                            ))}
                        </ul>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {/* PROYECCIÓN */}
        <div className="rounded-2xl border border-line bg-surface-2/20 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-ink">Proyección de deudas</h3>
              <p className="text-[0.7rem] text-muted">
                Compromiso estimado por mes según cuotas y meses objetivo. Compatible con el flujo de
                caja.
              </p>
            </div>
            <span className={`${CHIP_CLASS} bg-surface-3 text-muted`}>
              Próximos {projection.length} meses
            </span>
          </div>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[520px] border-collapse text-left text-xs">
              <thead>
                <tr className="text-[0.62rem] uppercase tracking-wider text-muted">
                  <th className="py-1.5 pr-3 font-bold">Mes</th>
                  <th className="py-1.5 pr-3 text-right font-bold">Compromiso</th>
                  <th className="py-1.5 pr-3 text-right font-bold">Cobros</th>
                  <th className="py-1.5 pr-3 text-right font-bold">Neto</th>
                  <th className="py-1.5 text-right font-bold">Pendiente</th>
                </tr>
              </thead>
              <tbody>
                {projection.map((month: DebtCashflowMonth, index) => (
                  <tr
                    key={month.month}
                    className={`border-t border-line/60 ${
                      index === 0 ? 'bg-accent-soft/40 font-semibold text-ink' : 'text-muted'
                    }`}
                  >
                    <td className="py-1.5 pr-3">
                      {formatMonthLabel(month.month)}
                      {index === 0 ? ' · mes actual' : ''}
                    </td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{money(month.outflow)}</td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{money(month.inflow)}</td>
                    <td
                      className={`py-1.5 pr-3 text-right tabular-nums ${
                        month.net < 0 ? 'text-danger' : 'text-accent-ink'
                      }`}
                    >
                      {money(month.net)}
                    </td>
                    <td className="py-1.5 text-right tabular-nums">{money(month.pending)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totals.payable > 0 && (
            <p className="mt-3 text-[0.7rem] text-muted">
              Saldo pendiente total por pagar: <strong className="text-ink">{money(totals.payable)}</strong>
              {' · '}Compromiso mensual estimado:{' '}
              <strong className="text-ink">
                {money(
                  Math.max(
                    ...projection.map((month) => month.outflow),
                    0,
                  ),
                )}
              </strong>
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

export default DebtsSection;
