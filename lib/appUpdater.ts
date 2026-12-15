'use client';

import { useEffect, useSyncExternalStore } from 'react';
import type { Update } from '@tauri-apps/plugin-updater';

// ==========================================
// AUTO-UPDATER DE ESCRITORIO (TAURI v2)
// ==========================================
// Este módulo sólo actúa dentro del WebView de Tauri. En navegador/web o
// cuando no hay red/release, las funciones degradan de forma silenciosa sin
// lanzar errores al usuario.
//
// Configuración nativa (una sola vez):
//   1. `npx tauri signer generate -w ~/.tauri/depa.key`
//   2. Pegar la clave pública en `src-tauri/tauri.conf.json` →
//      `plugins.updater.pubkey` (reemplazando el marcador actual).
//   3. Cargar la clave privada y su contraseña como secrets de GitHub:
//      `TAURI_SIGNING_PRIVATE_KEY` y `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.
//
// La actualización sólo reemplaza los binarios de la app: nunca toca
// `depa_data.db`, `images/` ni `backups/` en `%LOCALAPPDATA%`.

export type AppUpdateStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'installing'
  | 'ready'
  | 'error';

export type UpdateCheckResult = 'available' | 'up-to-date' | 'unsupported' | 'busy' | 'error';

export interface AppUpdateState {
  status: AppUpdateStatus;
  currentVersion: string | null;
  version: string | null;
  notes: string | null;
  date: string | null;
  downloadedBytes: number;
  contentLength: number | null;
  progress: number | null;
  error: string | null;
}

const INITIAL_STATE: AppUpdateState = {
  status: 'idle',
  currentVersion: null,
  version: null,
  notes: null,
  date: null,
  downloadedBytes: 0,
  contentLength: null,
  progress: null,
  error: null,
};

let state: AppUpdateState = INITIAL_STATE;
const listeners = new Set<() => void>();

function setState(patch: Partial<AppUpdateState>): void {
  state = { ...state, ...patch };
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // Un suscriptor roto no debe frenar el flujo de actualización.
    }
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): AppUpdateState {
  return state;
}

function getServerSnapshot(): AppUpdateState {
  return INITIAL_STATE;
}

/** ¿Estamos dentro del WebView de Tauri? */
export function isTauriDesktop(): boolean {
  return (
    typeof window !== 'undefined' &&
    ('__TAURI_INTERNALS__' in window || '__TAURI__' in window)
  );
}

function describeError(error: unknown): string {
  if (typeof error === 'string' && error.trim()) return error.trim();
  if (error instanceof Error && error.message) return error.message;
  if (error && typeof error === 'object' && 'message' in error) {
    const message = String((error as { message: unknown }).message ?? '').trim();
    if (message) return message;
  }
  return 'No se pudo completar la actualización.';
}

let pendingUpdate: Update | null = null;
let checkPromise: Promise<UpdateCheckResult> | null = null;
let installPromise: Promise<boolean> | null = null;
let autoCheckStarted = false;

async function releasePendingUpdate(): Promise<void> {
  const handle = pendingUpdate;
  pendingUpdate = null;
  if (!handle) return;
  try {
    await handle.close();
  } catch {
    // Si el recurso ya fue liberado o instalado, no es un error relevante.
  }
}

/** Estado actual fuera de React (útil en handlers). */
export function getAppUpdateState(): AppUpdateState {
  return state;
}

/**
 * Consulta si hay una actualización disponible.
 * Con `silent: true` no muestra estados de carga ni errores en la UI.
 */
export async function checkForUpdates(
  options: { silent?: boolean } = {},
): Promise<UpdateCheckResult> {
  const silent = options.silent === true;

  if (!isTauriDesktop()) return 'unsupported';
  if (checkPromise) return checkPromise;
  if (
    state.status === 'downloading' ||
    state.status === 'installing' ||
    state.status === 'ready'
  ) {
    return 'busy';
  }

  if (!silent) {
    setState({ status: 'checking', error: null });
  }

  checkPromise = (async (): Promise<UpdateCheckResult> => {
    try {
      const { check } = await import('@tauri-apps/plugin-updater');
      const update = await check({ timeout: 15000 });

      if (!update) {
        await releasePendingUpdate();
        if (!silent) {
          setState({
            status: 'idle',
            currentVersion: state.currentVersion,
            version: null,
            notes: null,
            date: null,
            downloadedBytes: 0,
            contentLength: null,
            progress: null,
            error: null,
          });
        }
        return 'up-to-date';
      }

      await releasePendingUpdate();
      pendingUpdate = update;

      setState({
        status: 'available',
        currentVersion: update.currentVersion ?? null,
        version: update.version ?? null,
        notes: update.body ?? null,
        date: update.date ?? null,
        downloadedBytes: 0,
        contentLength: null,
        progress: null,
        error: null,
      });
      return 'available';
    } catch (error) {
      if (silent) {
        // Sin red o sin release publicado: degradar sin ruido.
        if (state.status === 'checking') setState({ status: 'idle' });
        return 'error';
      }
      setState({ status: 'error', error: describeError(error) });
      return 'error';
    } finally {
      checkPromise = null;
    }
  })();

  return checkPromise;
}

/**
 * Descarga e instala la actualización disponible.
 * En Windows la app puede cerrarse automáticamente al finalizar la instalación;
 * en el resto de las plataformas queda en estado `ready` esperando `restartApplication`.
 */
export async function downloadAndInstallUpdate(): Promise<boolean> {
  if (!isTauriDesktop()) return false;
  if (installPromise) return installPromise;

  const handle = pendingUpdate;
  if (!handle) {
    setState({ status: 'error', error: 'No hay una actualización disponible para instalar.' });
    return false;
  }

  setState({
    status: 'downloading',
    error: null,
    downloadedBytes: 0,
    contentLength: null,
    progress: null,
  });

  installPromise = (async (): Promise<boolean> => {
    try {
      let downloaded = 0;
      let contentLength: number | null = null;

      await handle.downloadAndInstall((event) => {
        if (event.event === 'Started') {
          const total = event.data.contentLength;
          contentLength = typeof total === 'number' && total > 0 ? total : null;
          setState({
            status: 'downloading',
            downloadedBytes: 0,
            contentLength,
            progress: contentLength ? 0 : null,
          });
        } else if (event.event === 'Progress') {
          downloaded += event.data.chunkLength ?? 0;
          const progress =
            contentLength && contentLength > 0
              ? Math.min(100, Math.round((downloaded / contentLength) * 100))
              : null;
          setState({
            status: 'downloading',
            downloadedBytes: downloaded,
            contentLength,
            progress,
          });
        } else {
          setState({ status: 'installing', progress: 100 });
        }
      });

      setState({ status: 'ready', progress: 100 });
      return true;
    } catch (error) {
      setState({ status: 'error', error: describeError(error) });
      return false;
    } finally {
      installPromise = null;
    }
  })();

  return installPromise;
}

/** Reinicia la aplicación para aplicar la actualización instalada. */
export async function restartApplication(): Promise<boolean> {
  if (!isTauriDesktop()) return false;
  try {
    const { relaunch } = await import('@tauri-apps/plugin-process');
    await relaunch();
    return true;
  } catch (error) {
    setState({ status: 'error', error: describeError(error) });
    return false;
  }
}

/**
 * Suscripción React al estado del updater. Con `autoCheck` dispara una
 * comprobación silenciosa y no bloqueante al iniciar la app (una sola vez).
 */
export function useAppUpdater(options: { autoCheck?: boolean } = {}): AppUpdateState {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const autoCheck = options.autoCheck === true;

  useEffect(() => {
    if (!autoCheck || autoCheckStarted) return;
    const timer = window.setTimeout(() => {
      if (autoCheckStarted) return;
      autoCheckStarted = true;
      void checkForUpdates({ silent: true });
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [autoCheck]);

  return snapshot;
}
