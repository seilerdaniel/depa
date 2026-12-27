export type StorageDomain =
  | 'items'
  | 'categories'
  | 'accounts'
  | 'transactions'
  | 'savings_goals'
  | 'recurring_expenses'
  | 'debts'
  | 'prefs'
  | 'notes'
  | 'studies'
  | 'study_courses'
  | 'projects'
  | 'health'
  | 'workout_routines'
  | 'workout_sessions'
  | 'tasks'
  | 'habits'
  | 'grocery'
  | 'personal_debts'
  | 'home_spaces'
  | 'home_maintenance'
  | 'nutrition_recipes'
  | 'nutrition_meals'
  | 'nutrition_weekly_plan'
  | 'project_categories'
  | 'calendar_events'
  | 'calendar_overlays';

export interface StorageLoadFailure {
  domain: StorageDomain;
  message: string;
  failedAt: number;
}

const loadFailures = new Map<StorageDomain, StorageLoadFailure>();

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return String(error ?? 'Error desconocido');
}

export function recordStorageLoadFailure(domain: StorageDomain, error: unknown): void {
  loadFailures.set(domain, {
    domain,
    message: errorMessage(error),
    failedAt: Date.now(),
  });
}

export function clearStorageLoadFailure(domain: StorageDomain): void {
  loadFailures.delete(domain);
}

export function hasStorageLoadFailure(domain: StorageDomain): boolean {
  return loadFailures.has(domain);
}

export function getStorageLoadFailures(): StorageLoadFailure[] {
  return Array.from(loadFailures.values());
}

export function resetStorageLoadFailures(): void {
  loadFailures.clear();
}

/** Copia las fallas registradas para poder restaurarlas si una operación atómica falla. */
export function captureStorageLoadFailures(): StorageLoadFailure[] {
  return Array.from(loadFailures.values()).map((failure) => ({ ...failure }));
}

export function restoreStorageLoadFailures(
  failures: readonly StorageLoadFailure[],
): void {
  loadFailures.clear();
  for (const failure of failures) {
    loadFailures.set(failure.domain, { ...failure });
  }
}

export class StorageLoadGuardError extends Error {
  readonly code = 'STORAGE_LOAD_FAILED';
  readonly domain: StorageDomain;

  constructor(domain: StorageDomain) {
    super(
      `No se guardaron cambios de "${domain}" porque la carga inicial falló. Reiniciá Depa para evitar perder datos.`,
    );
    this.name = 'StorageLoadGuardError';
    this.domain = domain;
  }
}

export function assertStorageLoadSucceeded(domain: StorageDomain): void {
  if (loadFailures.has(domain)) {
    throw new StorageLoadGuardError(domain);
  }
}

export function isStorageLoadGuardError(error: unknown): error is StorageLoadGuardError {
  return (
    error instanceof Error &&
    (error as { code?: unknown }).code === 'STORAGE_LOAD_FAILED'
  );
}
