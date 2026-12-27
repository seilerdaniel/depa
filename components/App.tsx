'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { AppProvider, useData, useFinance, useTasks, useUI } from '@/state/AppProvider';
import type { View } from '@/lib/types';
import { CalendarSection } from '@/components/CalendarSection';
import {
  buildMonthAnchorsForRange,
  toIsoDateLocal,
  type CalendarOverlayCandidate,
} from '@/lib/calendarAgenda';
import {
  HOME_CARE_CHANGE_EVENT,
  loadHomeMaintenance,
  maintenanceStatus,
  nextMaintenanceDue,
  type HomeMaintenanceTask,
} from '@/lib/homeCare';
import { Header } from './Header';
import { PurchasesPanel } from './PurchasesPanel';
import { ItemForm } from './ItemForm';
import { ListView } from './ListView';
import { Moodboard } from './Moodboard';
import { Toast } from './Toast';
import { ItemModal } from './ItemModal';
import { CategoryManager } from './CategoryManager';
import { SettingsModal } from './SettingsModal';
import { BuyItemModal } from './BuyItemModal';
import { ErrorBoundary } from './ErrorBoundary';
import { TasksSection } from './TasksSection';
import { HabitsSection } from './HabitsSection';
import { CommandPalette } from './CommandPalette';
import { Icon } from './Icon';

function toMonthDayIso(
  dayOfMonth?: number | null,
  referenceIso: string = toIsoDateLocal(),
): string | null {
  if (!dayOfMonth || dayOfMonth < 1 || dayOfMonth > 31) return null;
  const [yStr, mStr] = referenceIso.split('-');
  const year = Number(yStr);
  const monthIdx = Number(mStr) - 1;
  if (!Number.isFinite(year) || !Number.isFinite(monthIdx)) return null;
  const maxDay = new Date(year, monthIdx + 1, 0).getDate();
  const clamped = Math.min(dayOfMonth, maxDay);
  return toIsoDateLocal(new Date(year, monthIdx, clamped, 12, 0, 0, 0));
}

function AgendaSectionView() {
  const { tasks, toggleTaskCompleted } = useTasks();
  const finance = useFinance();
  const [maintenanceTasks, setMaintenanceTasks] = useState<HomeMaintenanceTask[]>(() =>
    typeof window === 'undefined' ? [] : loadHomeMaintenance(),
  );

  useEffect(() => {
    const reload = () => setMaintenanceTasks(loadHomeMaintenance());
    window.addEventListener(HOME_CARE_CHANGE_EVENT, reload);
    window.addEventListener('depa:restore-lifestyle-modules', reload);
    return () => {
      window.removeEventListener(HOME_CARE_CHANGE_EVENT, reload);
      window.removeEventListener('depa:restore-lifestyle-modules', reload);
    };
  }, []);

  const resolveOverlayCandidates = useCallback(
    (startIso: string, endIso: string): CalendarOverlayCandidate[] => {
      const list: CalendarOverlayCandidate[] = [];
      const monthAnchors = buildMonthAnchorsForRange(startIso, endIso);

      // 1. Vencimientos de tareas
      for (const t of tasks ?? []) {
        if (!t.dueDate || !/^\d{4}-\d{2}-\d{2}$/.test(t.dueDate)) continue;
        if (t.dueDate < startIso || t.dueDate > endIso) continue;
        list.push({
          id: `task_${t.id}`,
          source: 'tasks',
          title: t.title,
          date: t.dueDate,
          subtitle: t.completed ? 'Tarea completada' : 'Vencimiento de tarea',
          done: Boolean(t.completed),
          originView: 'tareas',
          taskId: t.id,
        });
      }

      // 2. Servicios fijos / gastos recurrentes (una ocurrencia por mes del rango)
      for (const rec of finance.recurringExpenses ?? []) {
        for (const monthIso of monthAnchors) {
          const iso = toMonthDayIso(rec.dueDay, monthIso);
          if (!iso || iso < startIso || iso > endIso) continue;
          const monthKey = monthIso.slice(0, 7);
          const paidThisMonth =
            typeof rec.lastPaidMonth === 'string' && rec.lastPaidMonth === monthKey;
          list.push({
            id: `rec_${rec.id}_${monthKey}`,
            source: 'recurring',
            title: rec.name || 'Servicio recurrente',
            date: iso,
            subtitle: rec.category
              ? `Servicio fijo · ${rec.category}`
              : 'Servicio fijo / recurrente',
            done: paidThisMonth,
            originView: 'finance',
          });
        }
      }

      // 3. Cierres y vencimientos de tarjetas de crédito
      for (const acc of finance.accounts ?? []) {
        if (acc.type !== 'tarjeta') continue;
        const cardLabel = acc.name || 'Tarjeta';
        for (const monthIso of monthAnchors) {
          const monthKey = monthIso.slice(0, 7);
          const closeIso = toMonthDayIso(acc.closingDay, monthIso);
          if (closeIso && closeIso >= startIso && closeIso <= endIso) {
            list.push({
              id: `card_close_${acc.id}_${monthKey}`,
              source: 'cards',
              title: `Cierre ${cardLabel}`,
              date: closeIso,
              subtitle: 'Cierre de tarjeta',
              originView: 'finance',
            });
          }
          const dueIso = toMonthDayIso(acc.dueDay, monthIso);
          if (dueIso && dueIso >= startIso && dueIso <= endIso) {
            list.push({
              id: `card_due_${acc.id}_${monthKey}`,
              source: 'cards',
              title: `Vencimiento ${cardLabel}`,
              date: dueIso,
              subtitle: 'Vencimiento de tarjeta',
              originView: 'finance',
            });
          }
        }
      }

      // 4. Recordatorios de mantenimiento del hogar (fuente real: lib/homeCare.ts)
      for (const task of maintenanceTasks) {
        const due = nextMaintenanceDue(task);
        const dueIso = toIsoDateLocal(due);
        if (dueIso < startIso || dueIso > endIso) continue;
        const status = maintenanceStatus(task);
        const statusLabel =
          status.state === 'overdue'
            ? `Vencido hace ${Math.abs(status.daysUntil)} d`
            : status.state === 'today'
              ? 'Vence hoy'
              : status.state === 'soon'
                ? `Próximo (${status.daysUntil} d)`
                : `Al día (${status.daysUntil} d)`;
        list.push({
          id: `maint_${task.id}_${dueIso}`,
          source: 'maintenance',
          title: task.title || 'Mantenimiento del hogar',
          date: dueIso,
          subtitle: `Mantenimiento del hogar · ${statusLabel}`,
          done: false,
          originView: 'hogar',
        });
      }

      return list;
    },
    [
      tasks,
      finance.recurringExpenses,
      finance.accounts,
      maintenanceTasks,
    ],
  );

  return (
    <CalendarSection
      resolveOverlayCandidates={resolveOverlayCandidates}
      onToggleOverlayTask={toggleTaskCompleted}
    />
  );
}

const Home = dynamic(() => import('./Home').then((mod) => mod.Home), {
  loading: () => <p className="animate-pulse p-4 text-center text-sm text-muted">Cargando...</p>,
  ssr: false,
});

const Dashboard = dynamic(() => import('./Dashboard').then((mod) => mod.Dashboard), {
  loading: () => (
    <p className="animate-pulse p-4 text-center text-sm text-muted">Cargando Dashboard...</p>
  ),
  ssr: false,
});

const FinanceDashboard = dynamic(
  () => import('./FinanceDashboard').then((mod) => mod.FinanceDashboard),
  {
    loading: () => (
      <p className="animate-pulse p-4 text-center text-sm text-muted">Cargando Mis Finanzas...</p>
    ),
    ssr: false,
  },
);

const NotesSection = dynamic(
  () => import('./NotesSection').then((mod) => mod.default),
  {
    loading: () => (
      <p className="animate-pulse p-4 text-center text-sm text-muted">Cargando Mis Notas...</p>
    ),
    ssr: false,
  },
);

const WorkoutSection = dynamic(
  () => import('./WorkoutSection').then((mod) => mod.WorkoutSection),
  {
    loading: () => (
      <p className="animate-pulse p-4 text-center text-sm text-muted">
        Cargando Mi Entrenamiento...
      </p>
    ),
    ssr: false,
  },
);

const StudiesSection = dynamic(
  () => import('./StudiesSection').then((mod) => mod.StudiesSection),
  {
    loading: () => (
      <p className="animate-pulse p-4 text-center text-sm text-muted">Cargando Mis Estudios...</p>
    ),
    ssr: false,
  },
);

const ProjectsSection = dynamic(
  () => import('./ProjectsSection').then((mod) => mod.ProjectsSection),
  {
    loading: () => (
      <p className="animate-pulse p-4 text-center text-sm text-muted">
        Cargando Mis Proyectos Personales...
      </p>
    ),
    ssr: false,
  },
);

const HealthSection = dynamic(
  () => import('./HealthSection').then((mod) => mod.HealthSection),
  {
    loading: () => (
      <p className="animate-pulse p-4 text-center text-sm text-muted">
        Cargando Salud y Bienestar...
      </p>
    ),
    ssr: false,
  },
);

const GrocerySection = dynamic(
  () => import('./GrocerySection').then((mod) => mod.GrocerySection),
  {
    loading: () => (
      <p className="animate-pulse p-4 text-center text-sm text-muted">Cargando Mi Hogar...</p>
    ),
    ssr: false,
  },
);

const NutritionSection = dynamic(
  () => import('./NutritionSection').then((mod) => mod.NutritionSection),
  {
    loading: () => (
      <p className="animate-pulse p-4 text-center text-sm text-muted">Cargando Alimento y Nutrición...</p>
    ),
    ssr: false,
  },
);

const PURCHASE_VIEWS: readonly View[] = ['list', 'wishlist', 'moodboard', 'dashboard', 'history'];

function ModuleHeader({
  title,
  subtitle,
  onBack,
  action,
}: {
  title: string;
  subtitle: string;
  onBack: () => void;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-5">
      <button
        type="button"
        onClick={onBack}
        className="group mb-2 inline-flex cursor-pointer items-center gap-1.5 rounded-lg py-1 pr-2 text-xs font-semibold text-muted transition-colors hover:text-ink"
      >
        <Icon
          name="chevron"
          size={14}
          className="rotate-90 transition-transform duration-200 group-hover:-translate-x-0.5"
        />
        <span>Volver al Inicio</span>
      </button>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-ink sm:text-[1.65rem]">
            {title}
          </h2>
          <p className="mt-0.5 text-sm text-muted">{subtitle}</p>
        </div>
        {action}
      </div>
    </div>
  );
}

function Shell() {
  const { ready } = useData();
  const {
    view,
    setView,
    setEditingItem,
    selectedItem,
    buyPromptItemId,
    isCategoryManagerOpen,
    isSettingsOpen,
  } = useUI();

  const isPurchaseView = PURCHASE_VIEWS.includes(view);
  const movementFocusTimer = useRef<number | null>(null);
  const [isPaletteOpen, setPaletteOpen] = useState(false);

  // Paleta de Comandos Global: intercepta SIEMPRE Ctrl/Cmd + K en fase de captura
  // para que el WebView/navegador no abra su propia barra de búsqueda.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const isPaletteShortcut =
        (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k';
      if (!isPaletteShortcut) return;
      event.preventDefault();
      event.stopPropagation();
      setPaletteOpen(true);
    };

    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, []);

  useEffect(() => {
    setEditingItem(null);
  }, [view, setEditingItem]);

  useEffect(() => {
    return () => {
      if (movementFocusTimer.current !== null) {
        window.clearTimeout(movementFocusTimer.current);
      }
    };
  }, []);

  useEffect(() => {
    const isTyping = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName.toLowerCase();
      return (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        target.isContentEditable
      );
    };

    const focusSearch = () => {
      const selector = isPurchaseView
        ? '[data-search-target="items"]'
        : view === 'notes'
          ? '[data-search-target="notes"]'
          : '[data-search-target="finance"]';
      const input = document.querySelector<HTMLInputElement>(selector);
      input?.focus();
      input?.select();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (isPaletteOpen) return;
      if (isTyping(event.target)) return;
      if (selectedItem || buyPromptItemId || isCategoryManagerOpen || isSettingsOpen) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;

      if (event.key === 'Escape' || (event.altKey && event.key === 'ArrowLeft')) {
        if (view === 'home') return;
        event.preventDefault();
        setView('home');
        return;
      }

      const slash = event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey;

      if (slash) {
        if (!isPurchaseView && view !== 'finance' && view !== 'notes') return;
        event.preventDefault();
        focusSearch();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    view,
    setView,
    isPurchaseView,
    selectedItem,
    buyPromptItemId,
    isCategoryManagerOpen,
    isSettingsOpen,
    isPaletteOpen,
  ]);

  const jumpToNewMovement = useCallback(() => {
    window.dispatchEvent(new Event('depa:open-new-movement'));
    if (movementFocusTimer.current !== null) {
      window.clearTimeout(movementFocusTimer.current);
    }
    movementFocusTimer.current = window.setTimeout(() => {
      movementFocusTimer.current = null;
      const form = document.getElementById('finance-movement-form');
      form?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      document.getElementById('tx-amount')?.focus();
    }, 60);
  }, []);

  if (!ready) {
    return (
      <div className="grid min-h-[100dvh] place-items-center bg-bg">
        <p className="animate-pulse text-lg font-medium text-muted">Cargando Depa…</p>
      </div>
    );
  }

  return (
    <div className="flex min-h-[100dvh] flex-col">
      <Header />

      <main
        className="mx-auto w-[min(1520px,100%-32px)] flex-1 py-4 pb-10 outline-none focus:outline-none"
        id="contenido"
        tabIndex={-1}
        style={{ outline: 'none' }}
      >
        {view === 'home' && (
          <ErrorBoundary key="home" label="el Inicio">
            <div className="animate-in fade-in duration-300">
              <Home />
            </div>
          </ErrorBoundary>
        )}

        {isPurchaseView && (
          <ErrorBoundary key="purchases-shell" label="Mis Compras">
            <ModuleHeader
              title="Mis Compras"
              subtitle="Equipamiento, presupuestos, wishlist y seguimiento de cuotas."
              onBack={() => setView('home')}
            />

            <ErrorBoundary key="purchases-panel" label="el panel de Mis Compras">
              <PurchasesPanel />
            </ErrorBoundary>

            <ErrorBoundary key={`purchase-subview-${view}`} label="esta vista de Mis Compras">
              <div className="grid items-start gap-6 pt-6 lg:grid-cols-[370px_minmax(0,1fr)]">
                {view === 'list' && (
                  <>
                    <aside className="min-w-0 lg:sticky lg:top-4">
                      <ItemForm />
                    </aside>
                    <div className="min-w-0">
                      <ListView mode="list" />
                    </div>
                  </>
                )}

                {view === 'wishlist' && (
                  <div className="min-w-0 animate-in fade-in duration-300 lg:col-span-2">
                    <ListView mode="wishlist" />
                  </div>
                )}

                {view === 'history' && (
                  <div className="min-w-0 animate-in fade-in duration-300 lg:col-span-2">
                    <ListView mode="history" />
                  </div>
                )}

                {view === 'moodboard' && (
                  <div className="min-w-0 animate-in fade-in duration-300 lg:col-span-2">
                    <Moodboard />
                  </div>
                )}

                {view === 'dashboard' && (
                  <div className="min-w-0 animate-in fade-in duration-300 lg:col-span-2">
                    <Dashboard />
                  </div>
                )}
              </div>
            </ErrorBoundary>
          </ErrorBoundary>
        )}

        {view === 'finance' && (
          <ErrorBoundary key="finance" label="Mis Finanzas">
            <ModuleHeader
              title="Mis Finanzas"
              subtitle="Cuentas, billeteras, metas de ahorro y movimientos."
              onBack={() => setView('home')}
              action={
                <button
                  type="button"
                  onClick={jumpToNewMovement}
                  className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-bold text-accent-on shadow-sm transition-all hover:brightness-110 active:scale-[0.99]"
                >
                  <Icon name="plus" size={17} />
                  Nuevo movimiento
                </button>
              }
            />
            <FinanceDashboard />
          </ErrorBoundary>
        )}

        {view === 'notes' && (
          <ErrorBoundary key="notes" label="Mis Notas">
            <ModuleHeader
              title="Mis Notas"
              subtitle="Ideas rápidas, checklists y recordatorios personales."
              onBack={() => setView('home')}
            />
            <NotesSection />
          </ErrorBoundary>
        )}

        {view === 'hogar' && (
          <ErrorBoundary key="hogar" label="Mi Hogar">
            <ModuleHeader
              title="Mi Hogar"
              subtitle="Lista de súper, despensa, ahorro en ofertas y control saludable."
              onBack={() => setView('home')}
            />
            <GrocerySection />
          </ErrorBoundary>
        )}

        {view === 'tareas' && (
          <ErrorBoundary key="tareas" label="Mis Tareas">
            <ModuleHeader
              title="Mis Tareas"
              subtitle="Listas, vencimientos, subtareas y pendientes diarios."
              onBack={() => setView('home')}
            />
            <TasksSection />
          </ErrorBoundary>
        )}

        {view === 'habitos' && (
          <ErrorBoundary key="habitos" label="Mis Hábitos">
            <ModuleHeader
              title="Mis Hábitos"
              subtitle="Rutinas diarias o semanales, rachas y mapa de constancia."
              onBack={() => setView('home')}
            />
            <HabitsSection />
          </ErrorBoundary>
        )}

        {view === 'agenda' && (
          <ErrorBoundary key="agenda" label="Calendario y Agenda">
            <ModuleHeader
              title="Calendario y Agenda"
              subtitle="Vistas mensual, semanal, diaria y agenda con búsqueda, filtros, repeticiones y superposiciones de DEPA."
              onBack={() => setView('home')}
            />
            <AgendaSectionView />
          </ErrorBoundary>
        )}

        {view === 'entrenamiento' && (
          <ErrorBoundary key="entrenamiento" label="Mi Entrenamiento">
            <ModuleHeader
              title="Mi Entrenamiento"
              subtitle="Rutinas personalizadas, registro de sesiones y constancia semanal."
              onBack={() => setView('home')}
            />
            <WorkoutSection />
          </ErrorBoundary>
        )}

        {view === 'estudios' && (
          <ErrorBoundary key="estudios" label="Mis Estudios">
            <ModuleHeader
              title="Mis Estudios"
              subtitle="Cursos, rutas de aprendizaje, checkpoints y sesiones de estudio."
              onBack={() => setView('home')}
            />
            <StudiesSection />
          </ErrorBoundary>
        )}

        {view === 'proyectos' && (
          <ErrorBoundary key="proyectos" label="Mis Proyectos Personales">
            <ModuleHeader
              title="Mis Proyectos Personales"
              subtitle="Metas personales 2027, progreso, hitos y seguimiento."
              onBack={() => setView('home')}
            />
            <ProjectsSection />
          </ErrorBoundary>
        )}

        {view === 'salud' && (
          <ErrorBoundary key="salud" label="Salud y Bienestar">
            <ModuleHeader
              title="Salud y Bienestar"
              subtitle="Alimentación, agua, sueño, energía, turnos médicos y suplementos."
              onBack={() => setView('home')}
            />
            <HealthSection />
          </ErrorBoundary>
        )}

        {view === 'nutrition' && (
          <ErrorBoundary key="nutrition" label="Alimento y Nutrición">
            <ModuleHeader
              title="Alimento y Nutrición"
              subtitle="Diario de comidas, recetario propio y planificador semanal con faltantes de despensa."
              onBack={() => setView('home')}
            />
            <NutritionSection />
          </ErrorBoundary>
        )}
      </main>

      <Toast />
      <ErrorBoundary key="item-modal" label="el formulario de artículo">
        <ItemModal />
      </ErrorBoundary>
      <ErrorBoundary key="category-manager-modal" label="la gestión de categorías">
        <CategoryManager />
      </ErrorBoundary>
      <ErrorBoundary key="settings-modal" label="los ajustes">
        <SettingsModal />
      </ErrorBoundary>
      <ErrorBoundary key="buy-item-modal" label="la confirmación de compra">
        <BuyItemModal />
      </ErrorBoundary>
      {isPaletteOpen && (
        <ErrorBoundary key="command-palette" label="la paleta de comandos">
          <CommandPalette open onClose={() => setPaletteOpen(false)} />
        </ErrorBoundary>
      )}
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  );
}