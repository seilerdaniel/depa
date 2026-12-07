'use client';

import { useRef, useState } from 'react';
import { useData, usePrefs, useUI } from '@/state/AppProvider';
import {
  DEFAULT_ITEM_FIELDS,
  HOME_ICON_NAMES,
  HOME_LAYOUT_OPTIONS,
  HOME_MODULES,
  ITEM_FIELD_OPTIONS,
  createDefaultHomeCards,
} from '@/lib/config';
import type { HomeCardConfig, HomeModuleId } from '@/lib/types';
import { Icon } from './Icon';

type IconName = (typeof HOME_ICON_NAMES)[number];

const DEFAULT_CARDS_FALLBACK = createDefaultHomeCards();
const VALID_ICON_SET: ReadonlySet<IconName> = new Set(HOME_ICON_NAMES);

function resolveCardConfig(
  homeCards: Partial<Record<HomeModuleId, HomeCardConfig>> | undefined,
  moduleId: HomeModuleId,
): HomeCardConfig {
  const fallback = DEFAULT_CARDS_FALLBACK[moduleId];
  const current = homeCards?.[moduleId];
  if (!current) return fallback;

  const icon: IconName =
    typeof current.icon === 'string' && VALID_ICON_SET.has(current.icon as IconName)
      ? (current.icon as IconName)
      : fallback.icon;

  return {
    ...fallback,
    ...current,
    visible: typeof current.visible === 'boolean' ? current.visible : fallback.visible,
    color: current.color ?? fallback.color,
    surface: current.surface ?? fallback.surface,
    icon,
  };
}

function LayoutPreview({ type, isActive }: { type: string; isActive: boolean }) {
  const colorClass = isActive ? 'bg-accent/40' : 'bg-line-strong';

  if (type === 'cards-lg') {
    return (
      <div className="mb-3 flex h-10 w-full gap-1.5">
        <div className={`flex-1 rounded-md ${colorClass}`} />
        <div className={`flex-1 rounded-md ${colorClass}`} />
      </div>
    );
  }
  if (type === 'cards-sm') {
    return (
      <div className="mb-3 grid h-10 w-full grid-cols-3 gap-1.5">
        <div className={`rounded-md ${colorClass}`} />
        <div className={`rounded-md ${colorClass}`} />
        <div className={`rounded-md ${colorClass}`} />
      </div>
    );
  }
  return (
    <div className="mb-3 flex h-10 w-full flex-col justify-center gap-1.5">
      <div className={`h-2.5 w-full rounded-sm ${colorClass}`} />
      <div className={`h-2.5 w-full rounded-sm ${colorClass}`} />
      <div className={`h-2.5 w-full rounded-sm ${colorClass}`} />
    </div>
  );
}

export function SettingsView() {
  const { exportData, importData } = useData();
  const { prefs, setPrefs } = usePrefs();
  const { theme, setTheme, setView } = useUI();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [activeTab, setActiveTab] = useState<'general' | 'modules' | 'backup'>('general');

  const handleImportClick = () => fileInputRef.current?.click();

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      importData(file);
      e.target.value = '';
    }
  };

  const toggleModule = (id: HomeModuleId, current: boolean) => {
    const currentCard = resolveCardConfig(prefs.homeCards, id);
    setPrefs({
      homeCards: {
        ...DEFAULT_CARDS_FALLBACK,
        ...prefs.homeCards,
        [id]: { ...currentCard, visible: !current },
      },
    });
  };

  const toggleField = (key: keyof typeof DEFAULT_ITEM_FIELDS, current: boolean) => {
    setPrefs({
      itemFields: {
        ...DEFAULT_ITEM_FIELDS,
        ...prefs.itemFields,
        [key]: !current,
      },
    });
  };

  const tabClass = (tab: 'general' | 'modules' | 'backup') =>
    `px-4 py-2 rounded-full text-sm font-bold transition-colors ${
      activeTab === tab ? 'bg-accent text-accent-on' : 'bg-surface-2 text-muted hover:text-ink'
    }`;

  return (
    <div className="mx-auto max-w-3xl pb-10 animate-in fade-in duration-300">
      {/* Header */}
      <div className="mb-6">
        <button
          type="button"
          onClick={() => setView('home')}
          className="mb-2 inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-muted transition-colors hover:text-ink"
        >
          <Icon name="chevron" size={14} className="rotate-90" />
          Volver al Inicio
        </button>
        <h1 className="text-2xl font-bold tracking-tight text-ink">Configuración</h1>
        <p className="mt-1 text-sm text-muted">
          Apariencia, módulos del inicio y copias de seguridad.
        </p>
      </div>

      {/* Tabs Navigation */}
      <div className="mb-6 flex gap-2 overflow-x-auto border-b border-line pb-4">
        <button type="button" onClick={() => setActiveTab('general')} className={tabClass('general')}>
          General
        </button>
        <button type="button" onClick={() => setActiveTab('modules')} className={tabClass('modules')}>
          Inicio y módulos
        </button>
        <button type="button" onClick={() => setActiveTab('backup')} className={tabClass('backup')}>
          Respaldo y datos
        </button>
      </div>

      <div className="grid gap-6">
        {/* ================= TAB: GENERAL ================= */}
        {activeTab === 'general' && (
          <>
            <section className="rounded-3xl border border-line bg-surface p-6 shadow-soft">
              <h2 className="mb-4 text-base font-bold text-ink">Apariencia</h2>
              <div className="grid grid-cols-3 gap-3">
                {(['light', 'dark', 'system'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTheme(t)}
                    className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 p-4 transition-all ${
                      theme === t
                        ? 'border-accent bg-accent-soft text-accent-ink'
                        : 'border-line text-muted hover:border-line-strong'
                    }`}
                  >
                    <Icon
                      name={t === 'light' ? 'sun' : t === 'dark' ? 'moon' : 'monitor'}
                      size={24}
                    />
                    <span className="text-xs font-bold uppercase tracking-wider">
                      {t === 'light' ? 'Claro' : t === 'dark' ? 'Oscuro' : 'Sistema'}
                    </span>
                  </button>
                ))}
              </div>
            </section>

            <section className="rounded-3xl border border-line bg-surface p-6 shadow-soft">
              <h2 className="mb-4 text-base font-bold text-ink">Preferencias Generales</h2>

              <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-muted">
                    Moneda
                  </label>
                  <select
                    value={prefs.currency || 'ARS'}
                    onChange={(e) => setPrefs({ currency: e.target.value as 'ARS' | 'USD' })}
                    className="w-full appearance-none rounded-xl border border-line bg-surface-2 px-4 py-2.5 text-ink outline-none focus:border-accent"
                  >
                    <option value="ARS">Peso Argentino ($)</option>
                    <option value="USD">Dólar (US$)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-muted">
                    Presupuesto Límite
                  </label>
                  <input
                    type="number"
                    value={prefs.budget || ''}
                    onChange={(e) =>
                      setPrefs({ budget: e.target.value ? Number(e.target.value) : null })
                    }
                    placeholder="Sin límite configurado"
                    className="w-full rounded-xl border border-line bg-surface-2 px-4 py-2.5 text-ink outline-none focus:border-accent"
                  />
                </div>
              </div>
            </section>
          </>
        )}

        {/* ================= TAB: MODULES ================= */}
        {activeTab === 'modules' && (
          <>
            <section className="rounded-3xl border border-line bg-surface p-6 shadow-soft">
              <h2 className="mb-1 text-base font-bold text-ink">Vista y Densidad del Inicio</h2>
              <p className="mb-4 text-xs text-muted">
                Elegí cómo querés ver tus módulos en la pantalla principal.
              </p>

              <div className="grid grid-cols-3 gap-3">
                {HOME_LAYOUT_OPTIONS.map((layout) => (
                  <button
                    key={layout.id}
                    type="button"
                    onClick={() => setPrefs({ homeLayout: layout.id })}
                    className={`cursor-pointer rounded-xl border-2 p-4 text-center transition-all ${
                      prefs.homeLayout === layout.id
                        ? 'border-accent bg-accent-soft/20'
                        : 'border-line hover:border-line-strong'
                    }`}
                  >
                    <LayoutPreview type={layout.id} isActive={prefs.homeLayout === layout.id} />
                    <span className="block text-sm font-bold text-ink">{layout.label}</span>
                    <span className="mt-1 block text-[0.65rem] text-muted">{layout.hint}</span>
                  </button>
                ))}
              </div>
            </section>

            <section className="rounded-3xl border border-line bg-surface p-6 shadow-soft">
              <h2 className="mb-4 text-base font-bold text-ink">Cards y Módulos</h2>
              <div className="space-y-2">
                {HOME_MODULES.map((mod) => {
                  const card = resolveCardConfig(prefs.homeCards, mod.id);
                  const isVisible = card.visible;

                  return (
                    <div
                      key={mod.id}
                      className="flex items-center justify-between rounded-2xl border border-line bg-surface-2 p-3.5"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface text-ink shadow-sm">
                          <Icon name={card.icon} size={18} />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-bold text-ink">{mod.title}</p>
                            {mod.status === 'soon' && (
                              <span className="rounded bg-surface-3 px-1.5 py-0.5 text-[0.55rem] font-bold uppercase text-muted">
                                Pronto
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-muted">{mod.description}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={isVisible}
                        aria-label={`Mostrar ${mod.title} en el Inicio`}
                        onClick={() => toggleModule(mod.id, isVisible)}
                        className={`relative h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors ${
                          isVisible ? 'bg-accent' : 'bg-line-strong'
                        }`}
                      >
                        <div
                          className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-transform ${
                            isVisible ? 'left-6' : 'left-1'
                          }`}
                        />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="rounded-3xl border border-line bg-surface p-6 shadow-soft">
              <h2 className="mb-4 text-base font-bold text-ink">
                Mis Compras · Campos del Formulario
              </h2>
              <p className="mb-4 text-xs text-muted">
                Elegí qué datos querés completar al agregar un artículo.
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {ITEM_FIELD_OPTIONS.map((field) => {
                  const isVisible = prefs.itemFields?.[field.key] ?? true;
                  return (
                    <div
                      key={field.key}
                      className="flex items-center justify-between rounded-xl border border-line bg-surface-2 p-3"
                    >
                      <div>
                        <p className="text-sm font-bold text-ink">{field.label}</p>
                        <p className="text-[0.65rem] text-muted">{field.hint}</p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={isVisible}
                        aria-label={`Mostrar campo ${field.label}`}
                        onClick={() => toggleField(field.key, isVisible)}
                        className={`relative h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors ${
                          isVisible ? 'bg-accent' : 'bg-line-strong'
                        }`}
                      >
                        <div
                          className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${
                            isVisible ? 'left-4.5' : 'left-0.5'
                          }`}
                        />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        )}

        {/* ================= TAB: BACKUP ================= */}
        {activeTab === 'backup' && (
          <section className="rounded-3xl border border-line bg-surface p-6 shadow-soft">
            <h2 className="mb-4 text-base font-bold text-ink">Copias de Seguridad (JSON)</h2>
            <p className="mb-6 text-sm text-muted">
              Descargá un archivo .json con todas tus compras y finanzas, o restaurá una copia
              anterior.
            </p>

            <div className="flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={exportData}
                className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-line bg-surface-2 px-4 py-3 font-bold text-ink transition-colors hover:bg-surface-3"
              >
                <Icon name="download" size={18} /> Exportar Copia
              </button>
              <button
                type="button"
                onClick={handleImportClick}
                className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-line bg-surface-2 px-4 py-3 font-bold text-ink transition-colors hover:bg-surface-3"
              >
                <Icon name="upload" size={18} /> Importar Copia
              </button>
              <input
                type="file"
                accept=".json"
                ref={fileInputRef}
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
          </section>
        )}
      </div>
    </div>
  );
}