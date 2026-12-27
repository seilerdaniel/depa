import {
  assertStorageLoadSucceeded,
  clearStorageLoadFailure,
  recordStorageLoadFailure,
  type StorageDomain,
} from './storageHealth';

export interface LocalWriteResult {
  success: boolean;
  error?: unknown;
}

export function getLocalStorageSafe(): Storage | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

export function readLocalStorageText(
  key: string,
): { ok: true; value: string | null } | { ok: false; error: unknown } {
  const storage = getLocalStorageSafe();
  if (!storage) {
    return {
      ok: false,
      error: new Error('El almacenamiento local del navegador no está disponible.'),
    };
  }
  try {
    return { ok: true, value: storage.getItem(key) };
  } catch (error) {
    return { ok: false, error };
  }
}

/**
 * Lee un valor JSON de localStorage registrando la falla cuando la lectura o el
 * parseo fallan. Un valor ausente o vacío se considera "vacío", no una falla.
 */
export function readLocalJsonValue<T>(
  key: string,
  domain: StorageDomain,
  normalize: (raw: unknown) => T,
  fallback: () => T,
  options?: { requireArray?: boolean; requireObject?: boolean; invalidMessage?: string },
): T {
  if (typeof window === 'undefined') {
    clearStorageLoadFailure(domain);
    return fallback();
  }
  const result = readLocalStorageText(key);
  if (!result.ok) {
    recordStorageLoadFailure(domain, result.error);
    return fallback();
  }
  if (result.value === null || result.value === '') {
    clearStorageLoadFailure(domain);
    return fallback();
  }
  try {
    const parsed: unknown = JSON.parse(result.value);
    if (options?.requireArray && !Array.isArray(parsed)) {
      throw new Error(
        options.invalidMessage ?? 'El dato guardado en el navegador tiene un formato inválido.',
      );
    }
    if (
      options?.requireObject &&
      (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
    ) {
      throw new Error(
        options.invalidMessage ?? 'El dato guardado en el navegador tiene un formato inválido.',
      );
    }
    const normalized = normalize(parsed);
    clearStorageLoadFailure(domain);
    return normalized;
  } catch (error) {
    recordStorageLoadFailure(domain, error);
    return fallback();
  }
}

export function writeLocalJsonValue(
  key: string,
  domain: StorageDomain,
  value: unknown,
  eventName?: string,
): LocalWriteResult {
  try {
    assertStorageLoadSucceeded(domain);
  } catch (error) {
    return { success: false, error };
  }
  if (typeof window === 'undefined') {
    return {
      success: false,
      error: new Error('El almacenamiento local del navegador no está disponible.'),
    };
  }
  const storage = getLocalStorageSafe();
  if (!storage) {
    return {
      success: false,
      error: new Error('El almacenamiento local del navegador no está disponible.'),
    };
  }
  try {
    storage.setItem(key, JSON.stringify(value));
    if (eventName && typeof Event === 'function') {
      try {
        window.dispatchEvent(new Event(eventName));
      } catch {
        // El evento sólo refresca otras vistas; no invalida la escritura.
      }
    }
    return { success: true };
  } catch (error) {
    return { success: false, error };
  }
}
