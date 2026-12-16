'use client';

import { useSyncExternalStore } from 'react';
import { useUI } from '@/state/AppProvider';
import { useAppUpdater } from '@/lib/appUpdater';
import { appVersionLabel, useAppVersion } from '@/lib/appVersion';
import { Icon } from './Icon';
import { NotificationBell } from './NotificationBell';

const DARK_MEDIA_QUERY = '(prefers-color-scheme: dark)';

function subscribeSystemDark(callback: () => void) {
  if (typeof window === 'undefined') return () => {};
  const mq = window.matchMedia(DARK_MEDIA_QUERY);
  mq.addEventListener('change', callback);
  return () => mq.removeEventListener('change', callback);
}

function getSystemDarkSnapshot() {
  if (typeof window === 'undefined') return false;
  return window.matchMedia(DARK_MEDIA_QUERY).matches;
}

function getSystemDarkServerSnapshot() {
  return false;
}

export function Header() {
  const { view, setView, theme, setTheme, isSettingsOpen, setSettingsOpen } = useUI();
  const updater = useAppUpdater();
  const appVersion = useAppVersion();
  const versionLabel = appVersionLabel(appVersion);
  const hasUpdate = updater.status === 'available' || updater.status === 'ready';

  const systemDark = useSyncExternalStore(
    subscribeSystemDark,
    getSystemDarkSnapshot,
    getSystemDarkServerSnapshot,
  );

  const isDark = theme === 'dark' || (theme === 'system' && systemDark);

  const toggleTheme = () => {
    setTheme(isDark ? 'light' : 'dark');
  };

  return (
    <header className="pt-7 pb-3">
      <div className="mx-auto w-[min(1180px,100%-32px)]">
        <div className="flex items-center justify-between gap-4">
          <h1 className="min-w-0">
            <button
              type="button"
              onClick={() => setView('home')}
              title={view === 'home' ? 'Depa — Inicio' : 'Volver al Inicio'}
              aria-label={view === 'home' ? 'Depa — Inicio' : 'Volver al Inicio'}
              className="flex cursor-pointer items-center gap-4 rounded-2xl text-left transition-opacity hover:opacity-85 sm:gap-5"
            >
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-accent text-accent-on shadow-soft">
                <Icon name="brand" size={22} />
              </span>
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="block text-[1.35rem] font-bold leading-tight tracking-tight text-ink">
                  Depa
                </span>
                <span className="block truncate text-sm text-muted">
                  Organizá las compras de tu primer departamento.
                </span>
              </span>
            </button>
          </h1>

          <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
            <span
              title={versionLabel ? `Depa ${versionLabel}` : 'Versión de Depa'}
              className="hidden h-7 min-w-[3.5rem] items-center justify-center rounded-full border border-line bg-surface px-2 text-[0.65rem] font-bold tabular-nums tracking-wide text-muted sm:inline-flex"
            >
              {versionLabel}
            </span>

            <NotificationBell />

            {hasUpdate && (
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                title={
                  updater.version
                    ? `Actualización ${updater.version} disponible`
                    : 'Actualización disponible'
                }
                aria-label="Actualización disponible"
                className="relative grid h-10 w-10 cursor-pointer place-items-center rounded-full border border-accent bg-accent-soft text-accent-ink transition-colors hover:border-accent/70"
              >
                <Icon name="download" size={18} />
                <span
                  aria-hidden="true"
                  className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-surface bg-accent"
                />
              </button>
            )}

            {/* TOGGLE DIRECTO CLARO / OSCURO */}
            <button
              type="button"
              onClick={toggleTheme}
              className="grid h-10 w-10 cursor-pointer place-items-center rounded-full border border-line bg-surface text-muted transition-colors hover:border-line-strong hover:text-ink"
              title={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              aria-label={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            >
              {isDark ? <Icon name="sun" size={18} /> : <Icon name="moon" size={18} />}
            </button>

            {/* BOTÓN ÚNICO DE CONFIGURACIÓN */}
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className={`grid h-10 w-10 cursor-pointer place-items-center rounded-full border transition-colors ${
                isSettingsOpen
                  ? 'border-accent bg-accent-soft text-accent-ink'
                  : 'border-line bg-surface text-muted hover:border-line-strong hover:text-ink'
              }`}
              title="Configuración"
              aria-label="Configuración"
            >
              <Icon name="settings" size={18} />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}