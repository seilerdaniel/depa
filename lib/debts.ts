import {
  readLocalJsonValue,
  writeLocalJsonValue,
  type LocalWriteResult,
} from './localStorageSafe';

export type DebtDirection = 'owed_by_me' | 'owed_to_me';

export type DebtStatus = 'open' | 'partial' | 'paid';

export interface DebtPayment {
  id: string;
  /** Monto abonado/cobrado, siempre positivo. */
  amount: number;
  /** Fecha del pago en formato 'YYYY-MM-DD'. */
  date: string;
  /** Cuenta de la que sale/entra el dinero (opcional). */
  accountId?: string;
  note?: string;
  createdAt: number;
}

export interface DebtItem {
  id: string;
  title: string;
  /** 'owed_by_me' = deuda a pagar; 'owed_to_me' = dinero a cobrar. */
  direction: DebtDirection;
  totalAmount: number;
  /** Mes objetivo del compromiso en formato 'YYYY-MM'. */
  targetMonth: string;
  /** Cuota/tramo mensual estimado (opcional). */
  monthlyInstallment?: number | null;
  /** Cuenta vinculada por defecto (opcional). */
  accountId?: string | null;
  notes?: string;
  payments: DebtPayment[];
  status: DebtStatus;
  createdAt: number;
  updatedAt: number;
}

export interface DebtCashflowMonth {
  /** Mes proyectado en formato 'YYYY-MM'. */
  month: string;
  /** Compromiso de deudas a pagar en el mes. */
  outflow: number;
  /** Cobros de deudas esperados en el mes. */
  inflow: number;
  /** inflow - outflow. */
  net: number;
  /** Saldo pendiente total al cierre del mes. */
  pending: number;
  /** Deudas que aportan al mes proyectado. */
  debtIds: string[];
}

export const DEBTS_STORAGE_KEY = 'depa.debts.v1';
export const DEBTS_CHANGE_EVENT = 'depa:debts-changed';

function isValidCalendarMonth(value: string): boolean {
  const match = /^(\d{4})-(\d{2})$/.exec(value.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return false;
  const check = new Date(year, month - 1, 1);
  return check.getFullYear() === year && check.getMonth() === month - 1;
}

function isValidCalendarDateKey(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const check = new Date(year, month - 1, day);
  return (
    check.getFullYear() === year &&
    check.getMonth() === month - 1 &&
    check.getDate() === day
  );
}

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function getDebtPaidAmount(debt: Pick<DebtItem, 'payments'>): number {
  const payments = Array.isArray(debt.payments) ? debt.payments : [];
  let total = 0;
  for (const payment of payments) {
    const amount = Number(payment?.amount);
    if (Number.isFinite(amount) && amount > 0) total += amount;
  }
  return round2(total);
}

export function getDebtRemainingAmount(
  debt: Pick<DebtItem, 'totalAmount' | 'payments'>,
): number {
  const total = Number(debt.totalAmount);
  if (!Number.isFinite(total) || total <= 0) return 0;
  return Math.max(0, round2(total - getDebtPaidAmount(debt)));
}

export function deriveDebtStatus(
  debt: Pick<DebtItem, 'totalAmount' | 'payments'>,
): DebtStatus {
  const payments = Array.isArray(debt.payments) ? debt.payments : [];
  if (getDebtRemainingAmount(debt) <= 0) return 'paid';
  return payments.length > 0 ? 'partial' : 'open';
}

/**
 * Devuelve una copia de la deuda con el pago agregado y el estado recalculado.
 * El monto se recorta al saldo pendiente para no sobrepasar el total.
 * Es puro: no usa Date.now(); el `createdAt` lo aporta quien crea el pago.
 */
export function addDebtPayment(debt: DebtItem, payment: DebtPayment): DebtItem {
  const remaining = getDebtRemainingAmount(debt);
  const requested = round2(Number(payment?.amount));
  if (remaining <= 0 || !Number.isFinite(requested) || requested <= 0) return debt;

  const applied = round2(Math.min(requested, remaining));
  if (applied <= 0) return debt;

  const payments = [...(debt.payments ?? []), { ...payment, amount: applied }];
  const next: DebtItem = {
    ...debt,
    payments,
    updatedAt: Math.max(debt.updatedAt, Number(payment.createdAt) || 0),
  };
  return { ...next, status: deriveDebtStatus(next) };
}

function monthIndex(key: string): number {
  const [year, month] = key.split('-').map(Number);
  return year * 12 + (month - 1);
}

function monthFromIndex(index: number): string {
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  return `${year}-${String(month).padStart(2, '0')}`;
}

function fallbackMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Proyecta el compromiso de deudas mes a mes para integrarlo al flujo de caja.
 * Simula el pago de la cuota mensual (o el saldo completo si no hay cuota)
 * a partir del mes objetivo de cada deuda.
 */
export function projectDebtsCashflow(
  debts: DebtItem[],
  monthsAhead = 6,
  fromMonth?: string,
): DebtCashflowMonth[] {
  const startMonth =
    fromMonth && isValidCalendarMonth(fromMonth) ? fromMonth.trim() : fallbackMonth();
  const startIndex = monthIndex(startMonth);
  const horizon = Math.max(1, Math.floor(Number(monthsAhead) || 0));

  const pendingByDebt = new Map<string, number>();
  for (const debt of debts ?? []) {
    pendingByDebt.set(debt.id, getDebtRemainingAmount(debt));
  }

  const result: DebtCashflowMonth[] = [];
  for (let offset = 0; offset < horizon; offset += 1) {
    const month = monthFromIndex(startIndex + offset);
    const targetIndex = startIndex + offset;
    let outflow = 0;
    let inflow = 0;
    const debtIds: string[] = [];

    for (const debt of debts ?? []) {
      const pending = pendingByDebt.get(debt.id) ?? 0;
      if (pending <= 0) continue;

      if (!isValidCalendarMonth(debt.targetMonth)) continue;
      const dueIndex = monthIndex(debt.targetMonth.trim());
      if (!Number.isFinite(dueIndex) || dueIndex > targetIndex) continue;

      const installment = Number(debt.monthlyInstallment);
      const hasInstallment = Number.isFinite(installment) && installment > 0;
      const amount = hasInstallment ? Math.min(round2(installment), pending) : pending;
      if (amount <= 0) continue;

      pendingByDebt.set(debt.id, round2(pending - amount));
      if (debt.direction === 'owed_to_me') inflow += amount;
      else outflow += amount;
      debtIds.push(debt.id);
    }

    let pending = 0;
    for (const value of pendingByDebt.values()) {
      if (value > 0) pending += value;
    }

    result.push({
      month,
      outflow: round2(outflow),
      inflow: round2(inflow),
      net: round2(inflow - outflow),
      pending: round2(pending),
      debtIds,
    });
  }

  return result;
}

function normalizePayment(raw: unknown): DebtPayment | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  const amount = round2(Number(value.amount));
  if (!Number.isFinite(amount) || amount <= 0) return null;
  if (typeof value.date !== 'string' || !isValidCalendarDateKey(value.date)) return null;
  if (typeof value.id !== 'string' || !value.id) return null;

  return {
    id: value.id,
    amount,
    date: value.date.trim(),
    accountId:
      typeof value.accountId === 'string' && value.accountId ? value.accountId : undefined,
    note: typeof value.note === 'string' ? value.note.slice(0, 240) : undefined,
    createdAt:
      Number.isFinite(value.createdAt) && Number(value.createdAt) > 0
        ? Number(value.createdAt)
        : 0,
  };
}

export function normalizeDebtItem(raw: unknown): DebtItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;

  const title = typeof value.title === 'string' ? value.title.trim().slice(0, 120) : '';
  if (!title) return null;

  const totalAmount = round2(Number(value.totalAmount));
  if (!Number.isFinite(totalAmount) || totalAmount <= 0) return null;

  const targetMonth =
    typeof value.targetMonth === 'string' && isValidCalendarMonth(value.targetMonth)
      ? value.targetMonth.trim()
      : null;
  if (!targetMonth) return null;

  const direction: DebtDirection =
    value.direction === 'owed_to_me' ? 'owed_to_me' : 'owed_by_me';

  const paymentsRaw = Array.isArray(value.payments) ? value.payments : [];
  const payments = paymentsRaw
    .map(normalizePayment)
    .filter((payment): payment is DebtPayment => payment !== null);

  const installment = Number(value.monthlyInstallment);
  const base: DebtItem = {
    id: typeof value.id === 'string' && value.id ? value.id : '',
    title,
    direction,
    totalAmount,
    targetMonth,
    monthlyInstallment:
      Number.isFinite(installment) && installment > 0 ? round2(installment) : null,
    accountId: typeof value.accountId === 'string' && value.accountId ? value.accountId : null,
    notes: typeof value.notes === 'string' ? value.notes.slice(0, 400) : '',
    payments,
    status: 'open',
    createdAt:
      Number.isFinite(value.createdAt) && Number(value.createdAt) > 0
        ? Number(value.createdAt)
        : 0,
    updatedAt:
      Number.isFinite(value.updatedAt) && Number(value.updatedAt) > 0
        ? Number(value.updatedAt)
        : 0,
  };
  if (!base.id) return null;

  return { ...base, status: deriveDebtStatus(base) };
}

export function loadDebts(): DebtItem[] {
  return readLocalJsonValue(
    DEBTS_STORAGE_KEY,
    'personal_debts',
    (parsed) =>
      (Array.isArray(parsed) ? parsed : [])
        .map(normalizeDebtItem)
        .filter((debt): debt is DebtItem => debt !== null),
    () => [],
    {
      requireArray: true,
      invalidMessage: 'Las deudas personales guardadas tienen un formato inválido.',
    },
  );
}

export function saveDebts(debts: DebtItem[]): LocalWriteResult {
  return writeLocalJsonValue(
    DEBTS_STORAGE_KEY,
    'personal_debts',
    debts,
    DEBTS_CHANGE_EVENT,
  );
}