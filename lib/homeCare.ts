import type { Item } from './types';
import {
  readLocalJsonValue,
  writeLocalJsonValue,
  type LocalWriteResult,
} from './localStorageSafe';
import type { StorageDomain } from './storageHealth';

// ==========================================
// MI HOGAR: GARANTÍAS, MEDIDAS Y MANTENIMIENTO
// ==========================================

export const HOME_SPACES_KEY = 'depa.home.spaces.v1';
export const HOME_MAINTENANCE_KEY = 'depa.home.maintenance.v1';
export const HOME_CARE_CHANGE_EVENT = 'depa:home-care-changed';

export interface HomeSpace {
  id: string;
  name: string;
  width: number | null;
  length: number | null;
  height: number | null;
  notes: string;
  updatedAt: number;
}

export interface HomeMaintenanceTask {
  id: string;
  title: string;
  intervalDays: number;
  lastDone: string | null;
  notes: string;
  createdAt: number;
  updatedAt: number;
}

export type MaintenanceState = 'overdue' | 'today' | 'soon' | 'upcoming';

export interface MaintenanceStatus {
  due: Date;
  daysUntil: number;
  state: MaintenanceState;
}

export interface WarrantyInfo {
  months: number;
  expiresAt: Date;
  daysLeft: number;
  expired: boolean;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

const createId = (prefix: string) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const cleanText = (value: unknown, max: number) =>
  typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, max) : '';

const positiveOrNull = (value: unknown): number | null => {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 100) / 100;
};

export const startOfDay = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate());

export function parseDateOnly(value: string | null | undefined): Date | null {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const parsed = new Date(year, month - 1, day);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  return parsed;
}

export function dateOnlyKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function todayKey(): string {
  return dateOnlyKey(new Date());
}

export function normalizeHomeSpace(raw: unknown): HomeSpace | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const name = cleanText(r.name, 60);
  if (!name) return null;
  return {
    id: typeof r.id === 'string' && r.id ? r.id : createId('space'),
    name,
    width: positiveOrNull(r.width),
    length: positiveOrNull(r.length),
    height: positiveOrNull(r.height),
    notes: cleanText(r.notes, 240),
    updatedAt: Number.isFinite(r.updatedAt) ? (r.updatedAt as number) : Date.now(),
  };
}

export function normalizeMaintenanceTask(raw: unknown): HomeMaintenanceTask | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const title = cleanText(r.title, 60);
  if (!title) return null;

  const rawInterval = Math.round(Number(r.intervalDays) || 0);
  const intervalDays = Math.min(3650, Math.max(1, rawInterval || 30));
  const lastDone = typeof r.lastDone === 'string' && DATE_RE.test(r.lastDone) ? r.lastDone : null;

  const now = Date.now();
  return {
    id: typeof r.id === 'string' && r.id ? r.id : createId('maint'),
    title,
    intervalDays,
    lastDone,
    notes: cleanText(r.notes, 240),
    createdAt: Number.isFinite(r.createdAt) ? (r.createdAt as number) : now,
    updatedAt: Number.isFinite(r.updatedAt) ? (r.updatedAt as number) : now,
  };
}

export function spaceArea(space: HomeSpace): number | null {
  if (!space.width || !space.length) return null;
  return Math.round(space.width * space.length * 100) / 100;
}

/** Próximo vencimiento del mantenimiento. Sin registro previo, vence hoy. */
export function nextMaintenanceDue(task: HomeMaintenanceTask): Date {
  const last = parseDateOnly(task.lastDone);
  if (!last) return startOfDay(new Date());
  return new Date(last.getFullYear(), last.getMonth(), last.getDate() + task.intervalDays);
}

export function maintenanceStatus(task: HomeMaintenanceTask): MaintenanceStatus {
  const due = nextMaintenanceDue(task);
  const today = startOfDay(new Date());
  const daysUntil = Math.round((due.getTime() - today.getTime()) / DAY_MS);
  const state: MaintenanceState =
    daysUntil < 0
      ? 'overdue'
      : daysUntil === 0
        ? 'today'
        : daysUntil <= 7
          ? 'soon'
          : 'upcoming';
  return { due, daysUntil, state };
}

/** Garantía vigente de un artículo comprado, calculada desde la compra. */
export function warrantyInfo(item: Item): WarrantyInfo | null {
  const months = Math.round(Number(item.warranty));
  if (!Number.isFinite(months) || months <= 0) return null;

  let purchase: Date | null = null;
  if (typeof item.purchaseMonth === 'string' && MONTH_RE.test(item.purchaseMonth)) {
    const year = Number(item.purchaseMonth.slice(0, 4));
    const month = Number(item.purchaseMonth.slice(5, 7));
    if (month >= 1 && month <= 12) {
      purchase = new Date(year, month - 1, 1);
    }
  } else if (Number.isFinite(item.createdAt) && item.createdAt > 0) {
    const created = new Date(item.createdAt);
    if (!Number.isNaN(created.getTime())) {
      purchase = startOfDay(created);
    }
  }

  if (!purchase) return null;

  const expiresAt = new Date(
    purchase.getFullYear(),
    purchase.getMonth() + months,
    purchase.getDate(),
  );
  const today = startOfDay(new Date());
  const daysLeft = Math.round((startOfDay(expiresAt).getTime() - today.getTime()) / DAY_MS);

  return { months, expiresAt, daysLeft, expired: daysLeft < 0 };
}

function readList<T>(
  key: string,
  domain: StorageDomain,
  normalize: (raw: unknown) => T | null,
  label: string,
): T[] {
  return readLocalJsonValue(
    key,
    domain,
    (parsed) =>
      (Array.isArray(parsed) ? parsed : [])
        .map(normalize)
        .filter((value): value is T => value !== null),
    () => [],
    { requireArray: true, invalidMessage: `${label} guardados tienen un formato inválido.` },
  );
}

function writeList(key: string, domain: StorageDomain, value: unknown[]): LocalWriteResult {
  return writeLocalJsonValue(key, domain, value, HOME_CARE_CHANGE_EVENT);
}

export const loadHomeSpaces = (): HomeSpace[] =>
  readList(HOME_SPACES_KEY, 'home_spaces', normalizeHomeSpace, 'Los espacios del hogar');

export const saveHomeSpaces = (spaces: HomeSpace[]): LocalWriteResult =>
  writeList(HOME_SPACES_KEY, 'home_spaces', spaces);

export const loadHomeMaintenance = (): HomeMaintenanceTask[] =>
  readList(
    HOME_MAINTENANCE_KEY,
    'home_maintenance',
    normalizeMaintenanceTask,
    'Los mantenimientos del hogar',
  );

export const saveHomeMaintenance = (tasks: HomeMaintenanceTask[]): LocalWriteResult =>
  writeList(HOME_MAINTENANCE_KEY, 'home_maintenance', tasks);
