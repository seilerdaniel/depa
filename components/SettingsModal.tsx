'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  useData, useFinance, usePrefs, useToast, useUI, type Theme,
} from '@/state/AppProvider';
import {
  CARD_COLOR_OPTIONS, CARD_SURFACE_OPTIONS, DEFAULT_ITEM_FIELDS, DEFAULT_PREFS,
  HOME_ICON_NAMES, HOME_LAYOUT_OPTIONS, HOME_MODULES, ITEM_FIELD_OPTIONS,
  START_VIEW_OPTIONS, createDefaultHomeCards,
} from '@/lib/config';
import { money, parsePrice, readLastBackupAt, writeLastBackupAt } from '@/lib/utils';
import { isTauri } from '@/lib/nativeImages';
import {
  checkForUpdates,
  downloadAndInstallUpdate,
  getAppUpdateState,
  restartApplication,
  useAppUpdater,
  type UpdateCheckResult,
} from '@/lib/appUpdater';
import { appEnvironmentLabel, appVersionLabel, useAppVersion } from '@/lib/appVersion';
import { listAutoBackups, type AutoBackupEntry } from '@/lib/autoBackup';
import { ACCENT_THEMES } from './homeCardTheme';
import type { CardAccentColor, Currency, HomeCardConfig, HomeLayout, HomeModuleId } from '@/lib/types';
import { Icon } from './Icon';

type SettingsTab = 'general' | 'home' | 'data';

const DEFAULT_CARDS_FALLBACK = createDefaultHomeCards();

const THEME_OPTIONS: { id: Theme; label: string; hint: string }[] = [
  { id: 'light', label: 'Claro', hint: 'Fondo cálido de día' },
  { id: 'dark', label: 'Oscuro', hint: 'Alto contraste nocturno' },
  { id: 'system', label: 'Sistema', hint: 'Sigue a Windows' },
];

const CURRENCY_OPTIONS: { id: Currency; label: string; symbol: string }[] = [
  { id: 'ARS', label: 'Peso Argentino', symbol: '$' },
  { id: 'USD', label: 'Dólar Estadounidense', symbol: 'US$' },
];

const SWATCH: Record<CardAccentColor, string> = {
  accent: 'bg-accent',
  high: 'bg-high',
  medium: 'bg-medium',
  low: 'bg-low',
  urgent: 'bg-urgent',
  neutral: 'bg-surface-3 border border-line-strong',
  indigo: 'bg-indigo-500',
  emerald: 'bg-emerald-500',
  amber: 'bg-amber-500',
  rose: 'bg-rose-500',
  sky: 'bg-sky-500',
  violet: 'bg-violet-500',
  slate: 'bg-slate-500',
};

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function LayoutPreview({ layout }: { layout: HomeLayout }) {
  if (layout === 'list') {
    return (
      <span aria-hidden="true" className="flex w-full flex-col gap-1.5">
        <span className="h-2 w-full rounded bg-line-strong/80" />
        <span className="h-2 w-full rounded bg-line-strong/80" />
        <span className="h-2 w-full rounded bg-line-strong/80" />
      </span>
    );
  }

  const columns = layout === 'cards-lg' ? 'grid-cols-2' : 'grid-cols-3';

  return (
    <span aria-hidden="true" className={`grid w-full gap-1.5 ${columns}`}>
      <span className="h-7 rounded bg-line-strong/80" />
      <span className="h-7 rounded bg-line-strong/80" />
      {layout === 'cards-sm' && <span className="h-7 rounded bg-line-strong/80" />}
    </span>
  );
}

function formatLastBackup(ts: number | null): string {
  if (!ts) return 'Todavía no exportaste ninguna copia';
  return new Intl.DateTimeFormat('es-AR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(ts));
}

const AUTO_BACKUP_DATE = new Intl.DateTimeFormat('es-AR', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

function formatAutoBackupDate(timestamp: number): string {
  if (!Number.isFinite(timestamp) || timestamp <= 0) return 'Fecha desconocida';
  return `${AUTO_BACKUP_DATE.format(new Date(timestamp))} hs`;
}

function resolveCardConfig(
  homeCards: Partial<Record<HomeModuleId, HomeCardConfig>> | undefined,
  moduleId: HomeModuleId,
): HomeCardConfig {
  const fallback = DEFAULT_CARDS_FALLBACK[moduleId];
  const current = homeCards?.[moduleId];
  if (!current) return fallback;

  const color: CardAccentColor =
    current.color && current.color in ACCENT_THEMES ? current.color : fallback.color;

  return {
    ...fallback,
    ...current,
    visible: typeof current.visible === 'boolean' ? current.visible : fallback.visible,
    color,
    surface: current.surface ?? fallback.surface,
    icon: current.icon ?? fallback.icon,
  };
}

export function SettingsModal() {
  const {
    items, categories, exportData, importData,
    triggerManualLocalBackup, restoreLocalBackup,
  } = useData();
  const { accounts, transactions, savingsGoals } = useFinance();
  const { prefs, setPrefs } = usePrefs();
  const {
    isSettingsOpen, setSettingsOpen, theme, setTheme, setCategoryManagerOpen,
  } = useUI();
  const { showToast } = useToast();

  const [tab, setTab] = useState<SettingsTab>('general');
  const [expanded, setExpanded] = useState<HomeModuleId | null>(null);
  const [fieldsOpen, setFieldsOpen] = useState(false);
  const [confirmResetHome, setConfirmResetHome] = useState(false);

  const [userNameDraft, setUserNameDraft] = useState<string | null>(null);
  const [budgetDraft, setBudgetDraft] = useState<string | null>(null);
  const [usdRateDraft, setUsdRateDraft] = useState<string | null>(null);
  const [savedField, setSavedField] = useState<'name' | 'usd' | 'budget' | null>(null);
  const [lastBackup, setLastBackup] = useState<number | null>(() => readLastBackupAt());

  const [inTauri] = useState<boolean>(() => isTauri());
  const updater = useAppUpdater({ autoCheck: true });
  const appVersion = useAppVersion();
  const versionLabel = appVersionLabel(appVersion);
  const environmentLabel = appEnvironmentLabel(appVersion);
  const [lastCheck, setLastCheck] = useState<UpdateCheckResult | null>(null);
  const updaterBusy =
    updater.status === 'checking' ||
    updater.status === 'downloading' ||
    updater.status === 'installing';
  const [localBackups, setLocalBackups] = useState<AutoBackupEntry[]>([]);
  const [loadingBackups, setLoadingBackups] = useState(false);
  const [backingUp, setBackingUp] = useState(false);
  const [confirmRestoreName, setConfirmRestoreName] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const skipFocusRestoreRef = useRef(false);
  const savedTimerRef = useRef<number | null>(null);
  const titleId = useId();
  const panelBaseId = useId();
  const fieldsPanelId = useId();

  const userNameValue = userNameDraft ?? (prefs.userName ?? '');
  const budgetValue = budgetDraft ?? (prefs.budget ? String(prefs.budget) : '');
  const usdRateValue = usdRateDraft ?? (prefs.usdRate ? String(prefs.usdRate) : '');

  const flashSaved = (field: 'name' | 'usd' | 'budget') => {
    setSavedField(field);
    if (savedTimerRef.current) window.clearTimeout(savedTimerRef.current);
    savedTimerRef.current = window.setTimeout(() => {
      setSavedField(null);
    }, 1800);
  };

  useEffect(() => {
    return () => {
      if (savedTimerRef.current) window.clearTimeout(savedTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isSettingsOpen) return;

    skipFocusRestoreRef.current = false;
    restoreFocusRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    dialogRef.current?.focus();

    const close = () => setSettingsOpen(false);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        close();
        return;
      }

      if (event.key !== 'Tab' || !dialogRef.current) return;

      const focusables = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE),
      ).filter((el) => el.offsetParent !== null);

      if (focusables.length === 0) return;

      const first = focusables[0];
      const last = focusables[focusables.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (!skipFocusRestoreRef.current) {
        restoreFocusRef.current?.focus();
      }
      restoreFocusRef.current = null;
    };
  }, [isSettingsOpen, setSettingsOpen]);

  const refreshLocalBackups = useCallback(async () => {
    setLoadingBackups(true);
    try {
      const entries = await listAutoBackups();
      setLocalBackups(entries);
    } finally {
      setLoadingBackups(false);
    }
  }, []);

  useEffect(() => {
    if (!isSettingsOpen || tab !== 'data') return;
    let cancelled = false;
    void (async () => {
      setLoadingBackups(true);
      try {
        const entries = await listAutoBackups();
        if (!cancelled) {
          setConfirmRestoreName(null);
          setLocalBackups(entries);
        }
      } finally {
        if (!cancelled) setLoadingBackups(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isSettingsOpen, tab]);

  if (!isSettingsOpen) return null;

  const updateCard = (id: HomeModuleId, patch: Partial<HomeCardConfig>) => {
    setConfirmResetHome(false);
    const currentCard = resolveCardConfig(prefs.homeCards, id);
    setPrefs({
      homeCards: {
        ...DEFAULT_CARDS_FALLBACK,
        ...prefs.homeCards,
        [id]: { ...currentCard, ...patch },
      },
    });
  };

  const handleResetDesign = () => {
    if (!confirmResetHome) {
      setConfirmResetHome(true);
      return;
    }
    setConfirmResetHome(false);
    setPrefs({
      homeLayout: DEFAULT_PREFS.homeLayout,
      homeCards: createDefaultHomeCards(),
    });
    setExpanded(null);
    showToast('Diseño del Inicio restaurado');
  };

  const commitUserName = () => {
    const clean = userNameValue.trim().slice(0, 40) || DEFAULT_PREFS.userName;
    setUserNameDraft(null);
    if (clean !== prefs.userName) {
      setPrefs({ userName: clean });
      flashSaved('name');
    }
  };

  const commitBudget = () => {
    const trimmed = budgetValue.trim();
    if (!trimmed) {
      setBudgetDraft(null);
      if (prefs.budget !== null) {
        setPrefs({ budget: null });
        flashSaved('budget');
      }
      return;
    }
    const parsed = parsePrice(trimmed);
    if (Number.isNaN(parsed) || parsed <= 0) {
      setBudgetDraft(null);
      showToast('Ingresá un monto válido mayor a 0');
      return;
    }
    setBudgetDraft(null);
    if (parsed !== prefs.budget) {
      setPrefs({ budget: parsed });
      flashSaved('budget');
    }
  };

  const commitUsdRate = () => {
    const parsed = parsePrice(usdRateValue.trim());
    if (Number.isNaN(parsed) || parsed <= 0) {
      setUsdRateDraft(null);
      showToast('Ingresá una cotización válida mayor a 0');
      return;
    }
    setUsdRateDraft(null);
    if (parsed !== prefs.usdRate) {
      setPrefs({ usdRate: parsed });
      flashSaved('usd');
    }
  };

  const handleExport = () => {
    exportData();
    setLastBackup(writeLastBackupAt());
  };

  const handleImportFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    importData(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setSettingsOpen(false);
  };

  const openCategories = () => {
    skipFocusRestoreRef.current = true;
    setSettingsOpen(false);
    setCategoryManagerOpen(true);
  };

  const handleManualBackup = async () => {
    setConfirmRestoreName(null);
    setBackingUp(true);
    const ok = await triggerManualLocalBackup();
    setBackingUp(false);
    if (ok) await refreshLocalBackups();
  };

  const handleRestoreBackup = async (fileName: string) => {
    if (confirmRestoreName !== fileName) {
      setConfirmRestoreName(fileName);
      return;
    }

    setConfirmRestoreName(null);
    const ok = await restoreLocalBackup(fileName);

    if (ok) {
      setLocalBackups(await listAutoBackups());
      setSettingsOpen(false);
    }
  };

  const toggleAllFields = (value: boolean) => {
    const next = { ...DEFAULT_ITEM_FIELDS };
    for (const field of ITEM_FIELD_OPTIONS) {
      next[field.key] = value;
    }
    setPrefs({ itemFields: next });
  };

  const handleCheckUpdates = async () => {
    setLastCheck(null);
    const result = await checkForUpdates();
    setLastCheck(result);
    if (result === 'available') {
      const version = getAppUpdateState().version;
      showToast(version ? `Nueva versión ${version} disponible` : 'Actualización disponible');
    } else if (result === 'up-to-date') {
      showToast('Depa ya está en la última versión');
    } else if (result === 'unsupported') {
      showToast('Las actualizaciones automáticas solo están disponibles en la app de escritorio');
    } else if (result === 'error') {
      showToast('No se pudo consultar actualizaciones');
    }
  };

  const handleInstallUpdate = async () => {
    const ok = await downloadAndInstallUpdate();
    if (ok) showToast('Actualización instalada. Reiniciá Depa para aplicarla.');
  };

  const handleRestartApp = async () => {
    const ok = await restartApplication();
    if (!ok) showToast('No se pudo reiniciar la aplicación');
  };

  const activeFieldsCount = ITEM_FIELD_OPTIONS.filter(
    (f) => prefs.itemFields?.[f.key] ?? true,
  ).length;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm sm:p-6"
      onClick={() => setSettingsOpen(false)}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-2xl outline-none"
      >
        <div className="shrink-0 border-b border-line bg-surface-2/50 px-5 pt-3.5 pb-3">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h2 id={titleId} className="flex items-center gap-2 text-base font-bold text-ink">
                <Icon name="settings" size={18} className="text-accent" />
                Configuración
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                Apariencia, módulos del Inicio, presupuesto y copias de seguridad.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              aria-label="Cerrar configuración"
              className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-full border border-line bg-surface text-muted transition-colors hover:border-line-strong hover:text-ink"
            >
              <Icon name="cancel" size={18} />
            </button>
          </div>

          <div role="tablist" aria-label="Secciones de configuración" className="mt-3.5 flex gap-1.5">
            {(
              [
                { id: 'general', label: 'General' },
                { id: 'home', label: 'Inicio y módulos' },
                { id: 'data', label: 'Respaldo y datos' },
              ] as const
            ).map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setTab(item.id);
                    setConfirmResetHome(false);
                    setConfirmRestoreName(null);
                  }}
                  className={`cursor-pointer rounded-xl px-3.5 py-1.5 text-xs font-bold transition-colors ${active
                    ? 'bg-accent text-accent-on shadow-sm'
                    : 'border border-line bg-surface text-muted hover:border-line-strong hover:text-ink'
                    }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain p-5">
          {tab === 'general' && (
            <>
              <section aria-labelledby={`${titleId}-theme`}>
                <h3
                  id={`${titleId}-theme`}
                  className="text-[0.7rem] font-bold uppercase tracking-wider text-muted"
                >
                  Apariencia
                </h3>
                <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {THEME_OPTIONS.map((option) => {
                    const active = theme === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setTheme(option.id)}
                        className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-3 text-left transition-all ${active
                          ? 'border-accent bg-accent-soft/60 ring-1 ring-accent'
                          : 'border-line bg-surface-2/40 hover:border-line-strong'
                          }`}
                      >
                        <span
                          className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${active ? 'bg-accent text-accent-on' : 'bg-surface text-muted'
                            }`}
                        >
                          {option.id === 'light' && <Icon name="sun" size={18} />}
                          {option.id === 'dark' && <Icon name="moon" size={18} />}
                          {option.id === 'system' && (
                            <svg
                              aria-hidden="true"
                              viewBox="0 0 24 24"
                              className="h-[18px] w-[18px] fill-none stroke-current stroke-2"
                            >
                              <rect x="2" y="3" width="20" height="14" rx="2" />
                              <path d="M8 21h8M12 17v4" />
                            </svg>
                          )}
                        </span>
                        <span className="min-w-0">
                          <span
                            className={`block text-xs font-bold ${active ? 'text-accent-ink' : 'text-ink'
                              }`}
                          >
                            {option.label}
                          </span>
                          <span className="mt-0.5 block truncate text-[0.68rem] leading-tight text-muted">
                            {option.hint}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section aria-labelledby={`${titleId}-profile`}>
                <h3
                  id={`${titleId}-profile`}
                  className="text-[0.7rem] font-bold uppercase tracking-wider text-muted"
                >
                  Perfil y moneda
                </h3>
                <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="rounded-2xl border border-line bg-surface-2/40 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor={`${titleId}-username`} className="text-sm font-bold text-ink">
                        Tu nombre
                      </label>
                      {savedField === 'name' && (
                        <span className="text-[0.68rem] font-bold text-low">✓ Guardado</span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-muted">Se muestra en el saludo del Inicio.</p>
                    <input
                      id={`${titleId}-username`}
                      type="text"
                      maxLength={40}
                      placeholder="Ej. Daniel"
                      value={userNameValue}
                      onChange={(e) => setUserNameDraft(e.target.value)}
                      onBlur={commitUserName}
                      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                      className="mt-2.5 w-full rounded-xl border border-line bg-surface px-3 py-1.5 text-sm font-bold text-ink outline-none focus:border-accent"
                    />
                  </div>

                  <div className="rounded-2xl border border-line bg-surface-2/40 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor={`${titleId}-usdrate`} className="text-sm font-bold text-ink">
                        Cotización USD (ARS)
                      </label>
                      {savedField === 'usd' && (
                        <span className="text-[0.68rem] font-bold text-low">✓ Guardado</span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-muted">
                      Referencia para conversiones rápidas.
                    </p>
                    <input
                      id={`${titleId}-usdrate`}
                      type="text"
                      inputMode="decimal"
                      placeholder="Ej. 1200"
                      value={usdRateValue}
                      onChange={(e) => setUsdRateDraft(e.target.value)}
                      onBlur={commitUsdRate}
                      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                      className="mt-2.5 w-full rounded-xl border border-line bg-surface px-3 py-1.5 text-sm font-bold text-ink tabular-nums outline-none focus:border-accent"
                    />
                  </div>
                </div>

                <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {CURRENCY_OPTIONS.map((curr) => {
                    const active = prefs.currency === curr.id;
                    return (
                      <button
                        key={curr.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setPrefs({ currency: curr.id })}
                        className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-3 text-left transition-all ${active
                          ? 'border-accent bg-accent-soft/60 ring-1 ring-accent'
                          : 'border-line bg-surface-2/40 hover:border-line-strong'
                          }`}
                      >
                        <span
                          className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl text-xs font-extrabold ${active ? 'bg-accent text-accent-on' : 'bg-surface text-muted'
                            }`}
                        >
                          {curr.symbol}
                        </span>
                        <span className="min-w-0">
                          <span
                            className={`block text-xs font-bold ${active ? 'text-accent-ink' : 'text-ink'
                              }`}
                          >
                            {curr.label} ({curr.id})
                          </span>
                          <span className="mt-0.5 block truncate text-[0.68rem] leading-tight text-muted">
                            Moneda principal de visualización
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section aria-labelledby={`${titleId}-start-view`}>
                <h3
                  id={`${titleId}-start-view`}
                  className="text-[0.7rem] font-bold uppercase tracking-wider text-muted"
                >
                  Pantalla inicial al abrir Depa
                </h3>
                <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {START_VIEW_OPTIONS.map((option) => {
                    const active = prefs.startView === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setPrefs({ startView: option.id })}
                        className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-3 text-left transition-all ${active
                          ? 'border-accent bg-accent-soft/60 ring-1 ring-accent'
                          : 'border-line bg-surface-2/40 hover:border-line-strong'
                          }`}
                      >
                        <span
                          className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${active ? 'bg-accent text-accent-on' : 'bg-surface text-muted'
                            }`}
                        >
                          {option.id === 'home' && <Icon name="brand" size={18} />}
                          {option.id === 'list' && <Icon name="store" size={18} />}
                          {option.id === 'finance' && <Icon name="finance" size={18} />}
                        </span>
                        <span className="min-w-0">
                          <span
                            className={`block text-xs font-bold ${active ? 'text-accent-ink' : 'text-ink'
                              }`}
                          >
                            {option.label}
                          </span>
                          <span className="mt-0.5 block truncate text-[0.68rem] leading-tight text-muted">
                            {option.hint}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section aria-labelledby={`${titleId}-budget`}>
                <h3
                  id={`${titleId}-budget`}
                  className="text-[0.7rem] font-bold uppercase tracking-wider text-muted"
                >
                  Presupuesto de compras
                </h3>
                <div className="mt-2.5 rounded-2xl border border-line bg-surface-2/40 p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <label htmlFor={`${titleId}-budget-input`} className="text-sm font-bold text-ink">
                          Tope global de equipamiento
                        </label>
                        {savedField === 'budget' && (
                          <span className="text-[0.68rem] font-bold text-low">✓ Guardado</span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-muted">
                        {prefs.budget
                          ? `Límite actual: ${money(prefs.budget)} (dejá vacío para quitar)`
                          : 'Sin límite configurado actualmente.'}
                      </p>
                    </div>
                    <input
                      id={`${titleId}-budget-input`}
                      type="text"
                      inputMode="decimal"
                      placeholder="Ej. 2500000"
                      value={budgetValue}
                      onChange={(e) => setBudgetDraft(e.target.value)}
                      onBlur={commitBudget}
                      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                      className="w-full rounded-xl border border-line bg-surface px-3 py-1.5 text-sm font-bold text-ink tabular-nums outline-none focus:border-accent sm:w-40"
                    />
                  </div>
                </div>
              </section>

              <section aria-labelledby={`${titleId}-about`}>
                <h3
                  id={`${titleId}-about`}
                  className="text-[0.7rem] font-bold uppercase tracking-wider text-muted"
                >
                  Acerca de DEPA
                </h3>
                <div className="mt-2.5 rounded-2xl border border-line bg-surface-2/40 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-ink">Depa</p>
                    <span
                      title="Versión de la aplicación"
                      className="rounded-full border border-line bg-surface px-2 py-0.5 text-[0.65rem] font-bold tabular-nums tracking-wide text-muted"
                    >
                      {versionLabel ?? '···'}
                    </span>
                    <span className="rounded-full border border-line bg-surface px-2 py-0.5 text-[0.6rem] font-bold uppercase tracking-wide text-muted">
                      {environmentLabel}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted">
                    Organizá las compras de tu primer departamento.
                  </p>

                  <div className="mt-3 border-t border-line pt-3">
                    {!inTauri ? (
                      <p className="text-xs text-muted">
                        Estás usando la versión web. Las actualizaciones automáticas están
                        disponibles en la app de escritorio.
                      </p>
                    ) : (
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-bold text-ink">
                              {updater.status === 'available'
                                ? `Nueva versión ${updater.version ?? ''} disponible`
                                : updater.status === 'ready'
                                  ? 'Actualización lista para aplicar'
                                  : 'Actualizaciones'}
                            </p>
                            {updater.status === 'error' && (
                              <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[0.6rem] font-bold uppercase tracking-wide text-danger">
                                Error
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-muted">
                            {updater.status === 'checking' && 'Buscando actualizaciones...'}
                            {updater.status === 'downloading' &&
                              (updater.progress !== null
                                ? `Descargando actualización... ${updater.progress}%`
                                : 'Descargando actualización...')}
                            {updater.status === 'installing' && 'Instalando actualización...'}
                            {updater.status === 'ready' &&
                              'Reiniciá Depa para usar la nueva versión. Tus datos locales no se modifican.'}
                            {updater.status === 'available' &&
                              'Se descargará e instalará la nueva versión. Tus datos locales (base, imágenes y respaldos) quedan intactos.'}
                            {updater.status === 'error' &&
                              (updater.error ?? 'No se pudo completar la actualización.')}
                            {updater.status === 'idle' &&
                              (lastCheck === 'up-to-date'
                                ? `Estás en la última versión${versionLabel ? ` (${versionLabel})` : ''}.`
                                : 'Buscá actualizaciones desde GitHub Releases. Tus datos locales quedan intactos.')}
                          </p>
                          {updater.status === 'downloading' && (
                            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-3">
                              <div
                                className="h-full rounded-full bg-accent transition-all"
                                style={{ width: `${updater.progress ?? 0}%` }}
                              />
                            </div>
                          )}
                          {updater.status === 'available' && updater.notes && (
                            <p className="mt-2 max-h-24 overflow-y-auto whitespace-pre-line rounded-xl border border-line bg-surface px-3 py-2 text-[0.7rem] text-muted">
                              {updater.notes}
                            </p>
                          )}
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          {updater.status === 'ready' ? (
                            <button
                              type="button"
                              onClick={() => void handleRestartApp()}
                              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2 text-xs font-bold text-accent-on shadow-sm transition-all hover:brightness-110"
                            >
                              <Icon name="check" size={14} />
                              Reiniciar ahora
                            </button>
                          ) : updater.status === 'available' ? (
                            <button
                              type="button"
                              onClick={() => void handleInstallUpdate()}
                              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2 text-xs font-bold text-accent-on shadow-sm transition-all hover:brightness-110"
                            >
                              <Icon name="download" size={14} />
                              Descargar e instalar
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleCheckUpdates()}
                              disabled={updaterBusy}
                              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 py-2 text-xs font-bold text-ink transition-colors hover:border-line-strong disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <Icon name="download" size={14} />
                              {updater.status === 'checking'
                                ? 'Buscando...'
                                : updater.status === 'downloading'
                                  ? 'Descargando...'
                                  : updater.status === 'installing'
                                    ? 'Instalando...'
                                    : updater.status === 'error'
                                      ? 'Reintentar'
                                      : 'Buscar actualizaciones'}
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </section>

              <section aria-labelledby={`${titleId}-categories`}>
                <h3
                  id={`${titleId}-categories`}
                  className="text-[0.7rem] font-bold uppercase tracking-wider text-muted"
                >
                  Organización
                </h3>
                <div className="mt-2.5 flex items-center justify-between gap-4 rounded-2xl border border-line bg-surface-2/40 p-4">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-ink">Categorías de artículos</p>
                    <p className="mt-0.5 text-xs text-muted">
                      {categories.length > 0
                        ? `${categories.length} categoría${categories.length === 1 ? '' : 's'} configurada${categories.length === 1 ? '' : 's'}.`
                        : 'Sin categorías personalizadas aún (se usa "Otros" por defecto).'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={openCategories}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-bold text-ink transition-colors hover:border-line-strong"
                  >
                    <Icon name="edit" size={14} />
                    Administrar
                  </button>
                </div>
              </section>

              <section aria-labelledby={`${titleId}-item-fields`}>
                <div className="overflow-hidden rounded-2xl border border-line bg-surface-2/40">
                  <button
                    type="button"
                    onClick={() => setFieldsOpen((v) => !v)}
                    aria-expanded={fieldsOpen}
                    aria-controls={fieldsPanelId}
                    className="flex w-full cursor-pointer items-center justify-between gap-4 p-4 text-left transition-colors hover:bg-surface-2/70"
                  >
                    <div className="min-w-0">
                      <h3 id={`${titleId}-item-fields`} className="text-sm font-bold text-ink">
                        Mis Compras · Campos del formulario
                      </h3>
                      <p className="mt-0.5 text-xs text-muted">
                        {activeFieldsCount} de {ITEM_FIELD_OPTIONS.length} campos opcionales activos
                      </p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-muted">
                      <span>{fieldsOpen ? 'Ocultar' : 'Configurar'}</span>
                      <Icon
                        name="chevron"
                        size={14}
                        className={`transition-transform ${fieldsOpen ? 'rotate-180' : ''}`}
                      />
                    </span>
                  </button>

                  {fieldsOpen && (
                    <div id={fieldsPanelId} className="border-t border-line p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs text-muted">
                          Nombre, precio y categoría siempre están activos.
                        </p>
                        <div className="flex items-center gap-3 text-[0.68rem] font-semibold">
                          <button
                            type="button"
                            onClick={() => toggleAllFields(true)}
                            className="cursor-pointer text-accent-ink hover:underline"
                          >
                            Marcar todos
                          </button>
                          <span aria-hidden="true" className="text-line-strong">·</span>
                          <button
                            type="button"
                            onClick={() => toggleAllFields(false)}
                            className="cursor-pointer text-muted hover:text-ink hover:underline"
                          >
                            Desmarcar todos
                          </button>
                        </div>
                      </div>

                      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {ITEM_FIELD_OPTIONS.map((field) => {
                          const checked = prefs.itemFields?.[field.key] ?? true;
                          const toggleField = () => {
                            setPrefs({
                              itemFields: {
                                ...DEFAULT_ITEM_FIELDS,
                                ...prefs.itemFields,
                                [field.key]: !checked,
                              },
                            });
                          };

                          return (
                            <label
                              key={field.key}
                              className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3 transition-colors ${checked
                                ? 'border-accent/40 bg-accent-soft/30'
                                : 'border-line bg-surface hover:border-line-strong'
                                }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={toggleField}
                                className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-line-strong accent-accent"
                              />
                              <span className="min-w-0">
                                <span className="block text-xs font-bold text-ink">
                                  {field.label}
                                </span>
                                <span className="mt-0.5 block text-[0.68rem] leading-tight text-muted">
                                  {field.hint}
                                </span>
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </section>
            </>
          )}

          {tab === 'home' && (
            <>
              <section aria-labelledby={`${titleId}-layout`}>
                <h3
                  id={`${titleId}-layout`}
                  className="text-[0.7rem] font-bold uppercase tracking-wider text-muted"
                >
                  Vista y densidad del Inicio
                </h3>
                <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {HOME_LAYOUT_OPTIONS.map((option) => {
                    const active = prefs.homeLayout === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setConfirmResetHome(false);
                          setPrefs({ homeLayout: option.id });
                        }}
                        className={`flex cursor-pointer flex-col gap-2 rounded-2xl border p-3 text-left transition-all ${active
                          ? 'border-accent bg-accent-soft/60 ring-1 ring-accent'
                          : 'border-line bg-surface-2/40 hover:border-line-strong'
                          }`}
                      >
                        <span className="flex h-11 w-full items-center rounded-xl bg-surface/80 px-2.5">
                          <LayoutPreview layout={option.id} />
                        </span>
                        <span>
                          <span
                            className={`block text-xs font-bold ${active ? 'text-accent-ink' : 'text-ink'
                              }`}
                          >
                            {option.label}
                          </span>
                          <span className="mt-0.5 block text-[0.68rem] leading-tight text-muted">
                            {option.hint}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section aria-labelledby={`${titleId}-modules`}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3
                    id={`${titleId}-modules`}
                    className="text-[0.7rem] font-bold uppercase tracking-wider text-muted"
                  >
                    Cards y módulos
                  </h3>
                  <p className="text-[0.68rem] text-muted">
                    Activá o personalizá cada tarjeta del Inicio.
                  </p>
                </div>

                <ul className="mt-2.5 space-y-2">
                  {HOME_MODULES.map((module) => {
                    const card = resolveCardConfig(prefs.homeCards, module.id);
                    const accent = ACCENT_THEMES[card.color] ?? ACCENT_THEMES.accent;
                    const isOpen = expanded === module.id;
                    const panelId = `${panelBaseId}-${module.id}`;

                    return (
                      <li
                        key={module.id}
                        className="overflow-hidden rounded-2xl border border-line bg-surface"
                      >
                        <div className="flex items-center gap-3 p-3">
                          <span
                            aria-hidden="true"
                            className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${accent.tile}`}
                          >
                            <Icon name={card.icon} size={20} />
                          </span>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-bold text-ink">{module.title}</p>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[0.6rem] font-bold uppercase tracking-wide ${module.status === 'active'
                                  ? 'bg-low-soft text-low'
                                  : 'bg-surface-3 text-muted'
                                  }`}
                              >
                                {module.status === 'active' ? 'Activo' : 'Próximamente'}
                              </span>
                            </div>
                            <p
                              className="mt-0.5 truncate text-xs text-muted"
                              title={module.description}
                            >
                              {module.description}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={card.visible}
                              aria-label={`Mostrar ${module.title} en el Inicio`}
                              onClick={() => updateCard(module.id, { visible: !card.visible })}
                              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${card.visible
                                ? 'border-accent bg-accent'
                                : 'border-line-strong bg-surface-3'
                                }`}
                            >
                              <span
                                aria-hidden="true"
                                className={`h-4 w-4 rounded-full bg-surface shadow transition-transform ${card.visible ? 'translate-x-5' : 'translate-x-1'
                                  }`}
                              />
                            </button>

                            <button
                              type="button"
                              onClick={() => setExpanded(isOpen ? null : module.id)}
                              aria-expanded={isOpen}
                              aria-controls={panelId}
                              aria-label={`Personalizar ${module.title}`}
                              className={`inline-flex cursor-pointer items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors ${isOpen
                                ? 'border-accent bg-accent-soft text-accent-ink'
                                : 'border-line bg-surface-2/60 text-muted hover:text-ink'
                                }`}
                            >
                              <span>Editar</span>
                              <Icon
                                name="chevron"
                                size={14}
                                className={`transition-transform ${isOpen ? 'rotate-180' : ''}`}
                              />
                            </button>
                          </div>
                        </div>

                        {isOpen && (
                          <div
                            id={panelId}
                            className="space-y-4 border-t border-line bg-surface-2/35 px-4 py-3.5"
                          >
                            <fieldset className="min-w-0">
                              <legend className="mb-2 text-[0.68rem] font-bold uppercase tracking-wider text-muted">
                                Color de tarjeta e ícono
                              </legend>
                              <div className="flex flex-wrap gap-2.5">
                                {CARD_COLOR_OPTIONS.map((option) => {
                                  const selected = card.color === option.id;
                                  const optionTheme = ACCENT_THEMES[option.id] ?? ACCENT_THEMES.accent;
                                  return (
                                    <button
                                      key={option.id}
                                      type="button"
                                      aria-label={`Color ${option.label}`}
                                      aria-pressed={selected}
                                      title={option.label}
                                      onClick={() => updateCard(module.id, { color: option.id })}
                                      className={`grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-full transition-transform ${SWATCH[option.id]} ${selected
                                        ? 'scale-110 ring-2 ring-ink ring-offset-2 ring-offset-surface'
                                        : 'hover:scale-105'
                                        }`}
                                    >
                                      {selected && (
                                        <Icon
                                          name="check"
                                          size={14}
                                          className={optionTheme.onSwatch}
                                        />
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            </fieldset>

                            <fieldset className="min-w-0">
                              <legend className="mb-2 text-[0.68rem] font-bold uppercase tracking-wider text-muted">
                                Estilo de borde y fondo
                              </legend>
                              <div className="flex flex-wrap gap-2">
                                {CARD_SURFACE_OPTIONS.map((option) => {
                                  const selected = card.surface === option.id;
                                  return (
                                    <button
                                      key={option.id}
                                      type="button"
                                      aria-pressed={selected}
                                      onClick={() => updateCard(module.id, { surface: option.id })}
                                      className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${selected
                                        ? 'border-accent bg-accent-soft text-accent-ink'
                                        : 'border-line bg-surface text-muted hover:text-ink'
                                        }`}
                                    >
                                      {option.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </fieldset>

                            <fieldset className="min-w-0">
                              <legend className="mb-2 text-[0.68rem] font-bold uppercase tracking-wider text-muted">
                                Ícono
                              </legend>
                              <div className="grid grid-cols-6 gap-2 sm:grid-cols-8">
                                {HOME_ICON_NAMES.map((name) => {
                                  const selected = card.icon === name;
                                  return (
                                    <button
                                      key={name}
                                      type="button"
                                      aria-label={`Ícono ${name}`}
                                      aria-pressed={selected}
                                      title={name}
                                      onClick={() => updateCard(module.id, { icon: name })}
                                      className={`grid h-10 w-10 cursor-pointer place-items-center rounded-xl border transition-colors ${selected
                                        ? 'border-accent bg-accent-soft text-accent-ink'
                                        : 'border-line bg-surface text-muted hover:border-line-strong hover:text-ink'
                                        }`}
                                    >
                                      <Icon name={name} size={16} />
                                    </button>
                                  );
                                })}
                              </div>
                            </fieldset>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            </>
          )}

          {tab === 'data' && (
            <section aria-labelledby={`${titleId}-backup`} className="space-y-4">
              <h3
                id={`${titleId}-backup`}
                className="text-[0.7rem] font-bold uppercase tracking-wider text-muted"
              >
                Copias de seguridad (JSON portable)
              </h3>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {[
                  { label: 'Artículos', value: items.length },
                  { label: 'Cuentas', value: accounts.length },
                  { label: 'Movimientos', value: transactions.length },
                  { label: 'Metas ahorro', value: savingsGoals.length },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-2xl border border-line bg-surface-2/40 p-3"
                  >
                    <p className="text-[0.65rem] font-bold uppercase tracking-wider text-muted">
                      {stat.label}
                    </p>
                    <p className="mt-1 text-lg font-bold text-ink tabular-nums">{stat.value}</p>
                  </div>
                ))}
              </div>

              <div className="flex flex-col justify-between gap-3 rounded-2xl border border-line bg-surface-2/40 p-4 sm:flex-row sm:items-center">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-ink">Exportar copia de seguridad</p>
                  <p className="mt-0.5 text-xs text-muted">
                    Descarga un archivo <code className="font-mono">.json</code> con tus compras,
                    fotos, cuentas, movimientos y metas.
                  </p>
                  <p className="mt-1.5 text-[0.7rem] font-semibold text-accent-ink">
                    Último respaldo: {formatLastBackup(lastBackup)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExport}
                  className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-xs font-bold text-accent-on shadow-sm transition-all hover:brightness-110"
                >
                  <Icon name="download" size={16} />
                  Descargar JSON
                </button>
              </div>

              <div className="flex flex-col justify-between gap-3 rounded-2xl border border-line bg-surface-2/40 p-4 sm:flex-row sm:items-center">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-ink">Restaurar desde archivo</p>
                  <p className="mt-0.5 text-xs text-muted">
                    Reemplaza los datos actuales por los de una copia de seguridad de DEPA.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 py-2.5 text-xs font-bold text-ink transition-colors hover:border-line-strong"
                >
                  <Icon name="upload" size={16} />
                  Importar JSON
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json"
                  onChange={handleImportFile}
                  className="hidden"
                />
              </div>

              <div className="rounded-2xl border border-line bg-surface-2/40 p-4">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-ink">Respaldos automáticos locales</p>
                      {!inTauri && (
                        <span className="rounded-full bg-surface-3 px-2 py-0.5 text-[0.6rem] font-bold uppercase tracking-wide text-muted">
                          Solo escritorio
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-muted">
                      Se conservan automáticamente las últimas 5 copias en la carpeta local de
                      DEPA.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleManualBackup()}
                    disabled={!inTauri || backingUp}
                    className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 py-2.5 text-xs font-bold text-ink transition-colors hover:border-line-strong disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Icon name="archive" size={16} />
                    {backingUp ? 'Guardando…' : 'Respaldar ahora'}
                  </button>
                </div>

                {!inTauri ? (
                  <p className="mt-3 rounded-xl border border-line bg-surface px-3 py-2 text-[0.7rem] text-muted">
                    Estás en la versión web: usá <strong>Descargar JSON</strong> arriba para guardar copias manuales.
                  </p>
                ) : loadingBackups ? (
                  <p className="mt-3 text-[0.7rem] text-muted">Buscando copias en disco…</p>
                ) : localBackups.length === 0 ? (
                  <p className="mt-3 rounded-xl border border-dashed border-line px-3 py-3 text-[0.7rem] text-muted">
                    Todavía no hay copias automáticas. Se crean al abrir la app y al guardar
                    cambios.
                  </p>
                ) : (
                  <ul className="mt-3 divide-y divide-line/60 overflow-hidden rounded-xl border border-line bg-surface">
                    {localBackups.map((entry, index) => {
                      const confirming = confirmRestoreName === entry.fileName;

                      return (
                        <li
                          key={entry.fileName}
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5"
                        >
                          <div className="min-w-0">
                            <p className="flex flex-wrap items-center gap-2 text-xs font-semibold text-ink">
                              {formatAutoBackupDate(entry.timestamp)}
                              {index === 0 && (
                                <span className="rounded-full bg-low-soft px-2 py-0.5 text-[0.58rem] font-bold uppercase tracking-wide text-low">
                                  Más reciente
                                </span>
                              )}
                            </p>
                            <p className="mt-0.5 truncate font-mono text-[0.62rem] text-muted">
                              {entry.fileName}
                            </p>
                            {confirming && (
                              <p className="mt-1 text-[0.65rem] font-semibold text-danger">
                                ¿Restaurar esta copia? Se reemplazan los datos actuales.
                              </p>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => void handleRestoreBackup(entry.fileName)}
                            className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[0.7rem] font-bold transition-colors ${confirming
                              ? 'border-danger/40 bg-danger-soft text-danger'
                              : 'border-line bg-surface text-muted hover:border-line-strong hover:text-ink'
                              }`}
                          >
                            <Icon name={confirming ? 'check' : 'history'} size={13} />
                            {confirming ? 'Confirmar' : 'Restaurar'}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </section>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-line bg-surface-2/50 px-5 py-3">
          {tab === 'home' ? (
            <button
              type="button"
              onClick={handleResetDesign}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${confirmResetHome
                ? 'border-danger/40 bg-danger-soft text-danger'
                : 'border-line bg-surface text-muted hover:border-line-strong hover:text-ink'
                }`}
            >
              <Icon name={confirmResetHome ? 'check' : 'history'} size={14} />
              {confirmResetHome ? 'Confirmar restauración' : 'Restaurar diseño del Inicio'}
            </button>
          ) : (
            <span className="text-[0.7rem] text-muted">
              Los cambios se guardan automáticamente en local.
            </span>
          )}

          <button
            type="button"
            onClick={() => setSettingsOpen(false)}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-accent px-5 py-2 text-sm font-bold text-accent-on shadow-sm transition-all hover:brightness-110"
          >
            <Icon name="check" size={16} />
            Listo
          </button>
        </div>
      </div>
    </div>
  );
}