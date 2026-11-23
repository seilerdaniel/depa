'use client';

import { useRef, useState } from 'react';
import { useData, usePrefs, useUI } from '@/state/AppProvider';
import { 
  HOME_MODULES, 
  HOME_LAYOUT_OPTIONS, 
  START_VIEW_OPTIONS, 
  ITEM_FIELD_OPTIONS 
} from '@/lib/config';
import { Icon } from './Icon';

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

  const toggleModule = (id: string, current: boolean) => {
    setPrefs({
      homeCards: {
        ...prefs.homeCards,
        [id]: { ...prefs.homeCards[id as keyof typeof prefs.homeCards], visible: !current }
      }
    });
  };

  const toggleField = (key: string, current: boolean) => {
    setPrefs({
      itemFields: { ...prefs.itemFields, [key]: !current }
    });
  };

  const tabClass = (tab: string) => 
    `px-4 py-2 rounded-full text-sm font-bold transition-colors ${
      activeTab === tab ? 'bg-accent text-accent-on' : 'bg-surface-2 text-muted hover:text-ink'
    }`;

  return (
    <div className="max-w-3xl mx-auto animate-in fade-in duration-300 pb-10">
      
      {/* Header */}
      <div className="mb-6">
        <button
          onClick={() => setView('home')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink transition-colors mb-2"
        >
          <Icon name="chevron" size={14} className="rotate-90" />
          Volver al Inicio
        </button>
        <h1 className="text-2xl font-bold text-ink tracking-tight">Configuración</h1>
        <p className="text-sm text-muted mt-1">Apariencia, módulos del inicio, presupuesto y copias de seguridad.</p>
      </div>

      {/* Tabs Navigation */}
      <div className="flex gap-2 mb-6 border-b border-line pb-4 overflow-x-auto">
        <button onClick={() => setActiveTab('general')} className={tabClass('general')}>General</button>
        <button onClick={() => setActiveTab('modules')} className={tabClass('modules')}>Inicio y módulos</button>
        <button onClick={() => setActiveTab('backup')} className={tabClass('backup')}>Respaldo y datos</button>
      </div>

      <div className="grid gap-6">
        
        {/* ================= TAB: GENERAL ================= */}
        {activeTab === 'general' && (
          <>
            <section className="bg-surface border border-line rounded-3xl p-6 shadow-soft">
              <h2 className="text-base font-bold text-ink mb-4">Apariencia</h2>
              <div className="grid grid-cols-3 gap-3">
                {(['light', 'dark', 'system'] as const).map((t) => (
                  <button
                    key={t}
                    onClick={() => setTheme(t)}
                    className={`flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border-2 transition-all ${
                      theme === t ? 'border-accent bg-accent-soft text-accent-ink' : 'border-line hover:border-line-strong text-muted'
                    }`}
                  >
                    <Icon name={t === 'light' ? 'sun' : t === 'dark' ? 'moon' : 'monitor'} size={24} />
                    <span className="text-xs font-bold uppercase tracking-wider">
                      {t === 'light' ? 'Claro' : t === 'dark' ? 'Oscuro' : 'Sistema'}
                    </span>
                  </button>
                ))}
              </div>
            </section>

            <section className="bg-surface border border-line rounded-3xl p-6 shadow-soft">
              <h2 className="text-base font-bold text-ink mb-4">Preferencias Generales</h2>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
                <div>
                  <label className="text-xs font-bold text-muted uppercase tracking-wider mb-2 block">Tu Nombre</label>
                  <input
                    type="text"
                    value={prefs.userName || ''}
                    onChange={(e) => setPrefs({ userName: e.target.value })}
                    className="w-full bg-surface-2 border border-line rounded-xl px-4 py-2.5 text-ink outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-muted uppercase tracking-wider mb-2 block">Moneda</label>
                  <select
                    value={prefs.currency || 'ARS'}
                    onChange={(e) => setPrefs({ currency: e.target.value as 'ARS' | 'USD' })}
                    className="w-full bg-surface-2 border border-line rounded-xl px-4 py-2.5 text-ink outline-none focus:border-accent appearance-none"
                  >
                    <option value="ARS">Peso Argentino ($)</option>
                    <option value="USD">Dólar (US$)</option>
                  </select>
                </div>
              </div>

              <div className="mb-6">
                <label className="text-xs font-bold text-muted uppercase tracking-wider mb-2 block">Pantalla Inicial al Abrir DEPA</label>
                <div className="grid grid-cols-3 gap-2">
                  {START_VIEW_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      onClick={() => setPrefs({ startView: opt.id })}
                      className={`flex flex-col items-start p-3 rounded-xl border-2 transition-all text-left ${
                        prefs.startView === opt.id ? 'border-accent bg-accent-soft/30' : 'border-line hover:border-line-strong'
                      }`}
                    >
                      <span className="text-sm font-bold text-ink">{opt.label}</span>
                      <span className="text-[0.65rem] text-muted mt-0.5">{opt.hint}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-muted uppercase tracking-wider mb-2 block">Presupuesto Límite de Compras</label>
                <input
                  type="number"
                  value={prefs.budget || ''}
                  onChange={(e) => setPrefs({ budget: e.target.value ? Number(e.target.value) : null })}
                  placeholder="Sin límite configurado"
                  className="w-full bg-surface-2 border border-line rounded-xl px-4 py-2.5 text-ink outline-none focus:border-accent"
                />
              </div>
            </section>
          </>
        )}

        {/* ================= TAB: MODULES ================= */}
        {activeTab === 'modules' && (
          <>
            <section className="bg-surface border border-line rounded-3xl p-6 shadow-soft">
              <h2 className="text-base font-bold text-ink mb-1">Vista y Densidad del Inicio</h2>
              <p className="text-xs text-muted mb-4">Elegí cómo querés ver tus módulos en la pantalla principal.</p>
              
              <div className="grid grid-cols-3 gap-3">
                {HOME_LAYOUT_OPTIONS.map((layout) => (
                  <button
                    key={layout.id}
                    onClick={() => setPrefs({ homeLayout: layout.id })}
                    className={`border-2 rounded-xl p-4 text-center transition-all ${
                      prefs.homeLayout === layout.id ? 'border-accent bg-accent-soft/20' : 'border-line hover:border-line-strong'
                    }`}
                  >
                    <div className={`w-full h-10 rounded-md mb-3 ${prefs.homeLayout === layout.id ? 'bg-accent/30' : 'bg-line'}`}></div>
                    <span className="text-sm font-bold text-ink block">{layout.label}</span>
                    <span className="text-[0.65rem] text-muted block mt-1">{layout.hint}</span>
                  </button>
                ))}
              </div>
            </section>

            <section className="bg-surface border border-line rounded-3xl p-6 shadow-soft">
              <h2 className="text-base font-bold text-ink mb-4">Cards y Módulos</h2>
              <div className="space-y-2">
                {HOME_MODULES.map((mod) => {
                  const isVisible = prefs.homeCards[mod.id]?.visible ?? false;
                  return (
                    <div key={mod.id} className="flex items-center justify-between p-3.5 bg-surface-2 border border-line rounded-2xl">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-surface rounded-xl flex items-center justify-center text-ink shadow-sm">
                          <Icon name={prefs.homeCards[mod.id]?.icon || 'grid'} size={18} />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="font-bold text-ink text-sm">{mod.title}</p>
                            {mod.status === 'soon' && (
                              <span className="text-[0.55rem] font-bold bg-surface-3 px-1.5 py-0.5 rounded text-muted uppercase">Pronto</span>
                            )}
                          </div>
                          <p className="text-xs text-muted">{mod.description}</p>
                        </div>
                      </div>
                      <button
                        onClick={() => toggleModule(mod.id, isVisible)}
                        className={`w-11 h-6 rounded-full relative transition-colors shrink-0 ${isVisible ? 'bg-accent' : 'bg-line-strong'}`}
                      >
                        <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-transform ${isVisible ? 'left-6' : 'left-1'}`}></div>
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="bg-surface border border-line rounded-3xl p-6 shadow-soft">
              <h2 className="text-base font-bold text-ink mb-4">Mis Compras · Campos del Formulario</h2>
              <p className="text-xs text-muted mb-4">Elegí qué datos querés completar al agregar un artículo.</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {ITEM_FIELD_OPTIONS.map((field) => {
                  const isVisible = prefs.itemFields[field.key] ?? true;
                  return (
                    <div key={field.key} className="flex items-center justify-between p-3 bg-surface-2 border border-line rounded-xl">
                      <div>
                        <p className="font-bold text-ink text-sm">{field.label}</p>
                        <p className="text-[0.65rem] text-muted">{field.hint}</p>
                      </div>
                      <button
                        onClick={() => toggleField(field.key, isVisible)}
                        className={`w-9 h-5 rounded-full relative transition-colors shrink-0 ${isVisible ? 'bg-accent' : 'bg-line-strong'}`}
                      >
                        <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-transform ${isVisible ? 'left-4.5' : 'left-0.5'}`}></div>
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
          <section className="bg-surface border border-line rounded-3xl p-6 shadow-soft">
            <h2 className="text-base font-bold text-ink mb-4">Copias de Seguridad (JSON)</h2>
            <p className="text-sm text-muted mb-6">Descargá un archivo .json con todas tus compras y finanzas, o restaurá una copia anterior.</p>
            
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                onClick={exportData}
                className="flex-1 bg-surface-2 border border-line hover:bg-surface-3 text-ink font-bold py-3 px-4 rounded-xl transition-colors flex items-center justify-center gap-2"
              >
                <Icon name="download" size={18} /> Exportar Copia
              </button>
              <button
                onClick={handleImportClick}
                className="flex-1 bg-surface-2 border border-line hover:bg-surface-3 text-ink font-bold py-3 px-4 rounded-xl transition-colors flex items-center justify-center gap-2"
              >
                <Icon name="upload" size={18} /> Importar Copia
              </button>
              <input type="file" accept=".json" ref={fileInputRef} onChange={handleFileChange} className="hidden" />
            </div>
          </section>
        )}
      </div>
    </div>
  );
}