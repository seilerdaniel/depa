'use client';

import { useEffect, useState } from 'react';

// ==========================================
// VERSIÓN Y ENTORNO DE LA APLICACIÓN
// ==========================================
// Fuente única para mostrar qué build está corriendo:
//  - En escritorio (Tauri) la versión sale del binario real (`getVersion`).
//  - En web no existe binario: se muestra un fallback explícito ("Web").
//
// El estado inicial es determinista (idéntico en servidor y primer render del
// cliente) para no romper la hidratación del `output: 'export'`. La versión se
// resuelve en un `useEffect` con cleanup, nunca con `setState` síncrono.

export type AppEnvironment = 'desktop' | 'web';

export interface AppVersionInfo {
  /** `true` cuando ya se resolvió la versión (o el fallback web). */
  ready: boolean;
  /** Versión del binario, sin prefijo `v` (ej. `0.1.1`). `null` fuera de Tauri. */
  version: string | null;
  environment: AppEnvironment;
}

export const APP_NAME = 'Depa';
export const WEB_VERSION_LABEL = 'Web';

const INITIAL_INFO: AppVersionInfo = {
  ready: false,
  version: null,
  environment: 'web',
};

function isTauriRuntime(): boolean {
  return (
    typeof window !== 'undefined' &&
    ('__TAURI_INTERNALS__' in window || '__TAURI__' in window)
  );
}

/** Plataforma del escritorio derivada del user agent (sin APIs nativas extra). */
function describeDesktopPlatform(): string {
  if (typeof navigator === 'undefined') return 'Escritorio';
  const ua = navigator.userAgent;
  if (/Windows/i.test(ua)) return 'Escritorio Windows';
  if (/Mac OS X|Macintosh/i.test(ua)) return 'Escritorio macOS';
  if (/Linux|X11/i.test(ua)) return 'Escritorio Linux';
  return 'Escritorio';
}

async function readDesktopVersion(): Promise<string | null> {
  try {
    // Import dinámico: el bundle web nunca evalúa la API nativa.
    const { getVersion } = await import('@tauri-apps/api/app');
    const version = await getVersion();
    return typeof version === 'string' && version.trim() ? version.trim() : null;
  } catch {
    return null;
  }
}

/** `0.1.1` → `v0.1.1`. Devuelve `null` si no hay versión que mostrar. */
export function formatAppVersion(version: string | null): string | null {
  if (!version) return null;
  return /^v/i.test(version) ? version : `v${version}`;
}

/** Etiqueta corta para el chrome de la app: `v0.1.1`, `Web` o `null` si aún carga. */
export function appVersionLabel(info: AppVersionInfo): string | null {
  if (!info.ready) return null;
  if (info.environment === 'desktop') return formatAppVersion(info.version) ?? 'Escritorio';
  return WEB_VERSION_LABEL;
}

/** Entorno legible: `Escritorio Windows`, `Escritorio macOS`, `Web`, ... */
export function appEnvironmentLabel(info: AppVersionInfo): string {
  if (!info.ready) return 'Detectando…';
  return info.environment === 'desktop' ? describeDesktopPlatform() : WEB_VERSION_LABEL;
}

export function useAppVersion(): AppVersionInfo {
  const [info, setInfo] = useState<AppVersionInfo>(INITIAL_INFO);

  useEffect(() => {
    let cancelled = false;

    if (!isTauriRuntime()) {
      Promise.resolve().then(() => {
        if (cancelled) return;
        setInfo({ ready: true, version: null, environment: 'web' });
      });
    } else {
      void readDesktopVersion().then((version) => {
        if (cancelled) return;
        setInfo({ ready: true, version, environment: 'desktop' });
      });
    }

    return () => {
      cancelled = true;
    };
  }, []);

  return info;
}
