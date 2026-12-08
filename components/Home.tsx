'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  useData,
  useFinance,
  usePrefs,
  useUI,
  useToast,
  useWorkout,
  useTasks,
  useHabits,
  useGrocery,
  useStudies,
  useProjects,
  useHealth,
} from '@/state/AppProvider';
import { HOME_MODULES } from '@/lib/config';
import { analyzePantryCart } from '@/lib/pantry';
import { loadNotes } from '@/lib/notesStorage';
import { parsePrice, currentDateKey } from '@/lib/utils';
import {
  ACCENT_HOVER_BORDER,
  ACCENT_THEMES,
  LAYOUT_GRID,
  SURFACE_THEMES,
  accentSurfaceClass,
} from './homeCardTheme';
import type {
  Currency,
  HomeCardConfig,
  HomeModuleId,
  Note,
} from '@/lib/types';
import { Icon } from './Icon';

const LAST_BACKUP_KEY = 'depa.lastBackupAt';
const FOURTEEN_DAYS_MS = 14 * 24 * 60 * 60 * 1000;

type AccentKey = keyof typeof ACCENT_THEMES;
type SurfaceKey = keyof typeof SURFACE_THEMES;

function readInitialLastBackupTs(): number | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(LAST_BACKUP_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
    const dateMs = Date.parse(raw);
    if (Number.isFinite(dateMs) && dateMs > 0) {
      return dateMs;
    }
    return null;
  } catch {
    return null;
  }
}

function resolveAccentKey(color: unknown): AccentKey {
  if (
    typeof color === 'string' &&
    color in ACCENT_THEMES &&
    color in ACCENT_HOVER_BORDER
  ) {
    return color as AccentKey;
  }
  if ('emerald' in ACCENT_THEMES && 'emerald' in ACCENT_HOVER_BORDER) {
    return 'emerald' as AccentKey;
  }
  return Object.keys(ACCENT_THEMES)[0] as AccentKey;
}

function resolveSurfaceKey(surface: unknown): SurfaceKey {
  if (typeof surface === 'string' && surface in SURFACE_THEMES) {
    return surface as SurfaceKey;
  }
  if ('tinted' in SURFACE_THEMES) {
    return 'tinted' as SurfaceKey;
  }
  return Object.keys(SURFACE_THEMES)[0] as SurfaceKey;
}

function normalizeCardConfig(
  rawConfig: Partial<HomeCardConfig> | undefined,
  fallbackModule?: (typeof HOME_MODULES)[number],
): HomeCardConfig {
  const raw = (rawConfig ?? {}) as Record<string, unknown>;
  const color = resolveAccentKey(
    raw.color ?? fallbackModule?.defaultColor,
  );
  const surface = resolveSurfaceKey(
    raw.surface ?? fallbackModule?.defaultSurface,
  );
  const rawIcon = raw.icon ?? fallbackModule?.defaultIcon ?? 'grid';
  const icon = (
    typeof rawIcon === 'string' && rawIcon.trim() ? rawIcon : 'grid'
  ) as HomeCardConfig['icon'];

  return {
    ...(raw as unknown as HomeCardConfig),
    color,
    surface,
    icon,
    visible:
      typeof raw.visible === 'boolean'
        ? raw.visible
        : (fallbackModule?.defaultVisible ?? true),
  };
}

interface ModuleKpi {
  label: string;
  value: string;
  danger?: boolean;
  secondary: { label: string; value: string; tone?: 'low' | 'danger' }[];
  progress?: { ratio: number; tone?: 'accent' | 'medium' | 'danger' };
  hoverPreview?: {
    label: string;
    value: string;
    tone?: 'low' | 'danger' | 'accent';
  };
}

interface HomeModuleView {
  id: HomeModuleId;
  title: string;
  description: string;
  status: 'active' | 'soon';
  config: HomeCardConfig;
  kpi: ModuleKpi | null;
  onOpen: () => void;
}

interface RadarAlert {
  id: string;
  title: string;
  detail: string;
  tone: 'urgent' | 'medium' | 'accent';
  actionLabel: string;
  onAction: () => void;
}

type QuickActionKind = 'expense' | 'purchase' | null;

const TONE: Record<'low' | 'danger', string> = {
  low: 'text-low',
  danger: 'text-danger',
};

const HOVER_TONE: Record<'low' | 'danger' | 'accent', string> = {
  low: 'text-low',
  danger: 'text-danger',
  accent: 'text-accent-ink',
};

const ALERT_STYLES: Record<
  RadarAlert['tone'],
  { box: string; badge: string; btn: string }
> = {
  urgent: {
    box: 'border-danger/35 bg-danger-soft/35',
    badge: 'bg-danger-soft text-danger',
    btn: 'border-danger/40 bg-surface text-danger hover:bg-danger-soft',
  },
  medium: {
    box: 'border-medium/35 bg-medium-soft/35',
    badge: 'bg-medium-soft text-medium',
    btn: 'border-medium/40 bg-surface text-ink hover:bg-medium-soft/60',
  },
  accent: {
    box: 'border-accent/35 bg-accent-soft/35',
    badge: 'bg-accent-soft text-accent-ink',
    btn: 'border-accent/40 bg-surface text-accent-ink hover:bg-accent-soft/60',
  },
};

function formatCurrencyValue(
  amount: number,
  currency: Currency,
  usdRate?: number | null,
): string {
  const rate = usdRate && usdRate > 0 ? usdRate : 1200;
  const converted = currency === 'USD' ? amount / rate : amount;
  const formatted = new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: currency === 'USD' ? 2 : 0,
    maximumFractionDigits: currency === 'USD' ? 2 : 0,
  }).format(Math.round(converted * 100) / 100);
  return currency === 'USD' ? `US$ ${formatted}` : `$ ${formatted}`;
}

function extractInstallmentInfo(
  rawInstallments: unknown,
  fallbackPrice: number,
): {
  count: number;
  monthlyAmount: number;
} {
  if (!rawInstallments) return { count: 0, monthlyAmount: 0 };

  if (typeof rawInstallments === 'number') {
    const count =
      Number.isFinite(rawInstallments) && rawInstallments > 1 ? rawInstallments : 0;
    return {
      count,
      monthlyAmount: count > 0 && fallbackPrice > 0 ? fallbackPrice / count : 0,
    };
  }

  if (typeof rawInstallments === 'object') {
    const obj = rawInstallments as Record<string, unknown>;
    const countCandidate = Number(obj.count ?? obj.months ?? obj.total ?? 0);
    const count =
      Number.isFinite(countCandidate) && countCandidate > 1 ? countCandidate : 0;
    const directMonthly = Number(
      obj.monthlyAmount ?? obj.installmentAmount ?? obj.amount ?? 0,
    );
    if (Number.isFinite(directMonthly) && directMonthly > 0) {
      return { count: Math.max(count, 2), monthlyAmount: directMonthly };
    }
    if (count > 0 && fallbackPrice > 0) {
      return { count, monthlyAmount: fallbackPrice / count };
    }
  }

  return { count: 0, monthlyAmount: 0 };
}

function HoverPreviewBanner({ preview }: { preview?: ModuleKpi['hoverPreview'] }) {
  if (!preview) return null;

  return (
    <span className="mt-2.5 flex max-h-0 items-center justify-between gap-2 overflow-hidden border-t border-transparent pt-0 text-[0.68rem] opacity-0 transition-all duration-200 group-hover:max-h-12 group-hover:border-line/70 group-hover:pt-2 group-hover:opacity-100 group-focus-visible:max-h-12 group-focus-visible:border-line/70 group-focus-visible:pt-2 group-focus-visible:opacity-100">
      <span className="truncate font-semibold uppercase tracking-wide text-muted">
        {preview.label}
      </span>
      <span
        className={`truncate font-bold tabular-nums ${preview.tone ? HOVER_TONE[preview.tone] : 'text-ink'
          }`}
      >
        {preview.value}
      </span>
    </span>
  );
}

function SoonBadge() {
  return (
    <span className="rounded-full bg-surface-3 px-2 py-0.5 text-[0.6rem] font-bold uppercase tracking-wide text-muted">
      Próximamente
    </span>
  );
}

function CardIcon({ config, large }: { config: HomeCardConfig; large?: boolean }) {
  const safeColor = resolveAccentKey(config?.color);
  const accent = ACCENT_THEMES[safeColor];

  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center rounded-2xl shadow-sm transition-transform duration-300 ${large ? 'h-14 w-14' : 'h-11 w-11'
        } ${accent?.tile ?? ''}`}
    >
      <Icon name={config?.icon ?? 'grid'} size={large ? 28 : 20} />
    </span>
  );
}

function cardClasses(config: HomeCardConfig, extra = ''): string {
  const safeColor = resolveAccentKey(config?.color);
  const safeSurface = resolveSurfaceKey(config?.surface);
  const accent = ACCENT_THEMES[safeColor];
  const surfaceClass = SURFACE_THEMES[safeSurface] ?? '';
  const accentSurface =
    accent && typeof accentSurfaceClass === 'function'
      ? accentSurfaceClass(safeSurface, accent)
      : '';
  const hoverClass = ACCENT_HOVER_BORDER[safeColor] ?? '';

  return [surfaceClass, accentSurface, hoverClass, extra].filter(Boolean).join(' ');
}

function ProgressBar({
  ratio,
  tone = 'accent',
}: {
  ratio: number;
  tone?: 'accent' | 'medium' | 'danger';
}) {
  const clamped = Math.max(0, Math.min(100, ratio * 100));
  const fill =
    tone === 'danger' ? 'bg-danger' : tone === 'medium' ? 'bg-medium' : 'bg-accent';

  return (
    <span
      aria-hidden="true"
      className="mt-3 block h-1.5 w-full overflow-hidden rounded-full bg-surface-3"
    >
      <span
        className={`block h-full rounded-full transition-all duration-300 ${fill}`}
        style={{ width: `${clamped}%` }}
      />
    </span>
  );
}

function LargeModuleCard({ module }: { module: HomeModuleView }) {
  const safeColor = resolveAccentKey(module.config?.color);
  const accent = ACCENT_THEMES[safeColor];
  const { kpi } = module;

  return (
    <button
      type="button"
      onClick={module.onOpen}
      className={`group relative flex w-full cursor-pointer flex-col items-start overflow-hidden rounded-[2rem] p-8 text-left transition-all duration-300 hover:-translate-y-1 hover:shadow-xl ${cardClasses(
        module.config,
      )}`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute -right-10 -top-10 h-48 w-48 rounded-full opacity-40 blur-3xl transition-opacity duration-500 group-hover:opacity-70 ${accent?.glow ?? ''
          }`}
      />

      <CardIcon config={module.config} large />

      <span className="mb-7 mt-6">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-2xl font-bold text-ink">{module.title}</span>
          {module.status === 'soon' && <SoonBadge />}
        </span>
        <span className="mt-1 block text-sm text-muted">{module.description}</span>
      </span>

      {kpi ? (
        <span className="mt-auto block w-full border-t border-line pt-5">
          <span className="flex items-end justify-between gap-3">
            <span className="min-w-0">
              <span className="mb-1 block text-[0.7rem] font-bold uppercase tracking-wider text-muted">
                {kpi.label}
              </span>
              <span
                className={`block text-3xl font-bold tabular-nums tracking-tight ${kpi.danger ? 'text-danger' : 'text-ink'
                  }`}
              >
                {kpi.value}
              </span>
            </span>
            {kpi.secondary.length > 0 && (
              <span className="shrink-0 space-y-1 text-right">
                {kpi.secondary.map((item) => (
                  <span key={item.label} className="block leading-snug">
                    <span className="block text-[0.62rem] font-semibold uppercase tracking-wide text-muted">
                      {item.label}
                    </span>
                    <span
                      className={`block text-xs font-bold tabular-nums ${item.tone ? TONE[item.tone] : 'text-ink'
                        }`}
                    >
                      {item.value}
                    </span>
                  </span>
                ))}
              </span>
            )}
          </span>
          {kpi.progress && <ProgressBar ratio={kpi.progress.ratio} tone={kpi.progress.tone} />}
          <HoverPreviewBanner preview={kpi.hoverPreview} />
        </span>
      ) : (
        <span className="mt-auto block w-full border-t border-line pt-5 text-xs font-semibold text-muted">
          Disponible en próximas etapas
        </span>
      )}
    </button>
  );
}

function CompactModuleCard({ module }: { module: HomeModuleView }) {
  const { kpi } = module;

  return (
    <button
      type="button"
      onClick={module.onOpen}
      className={`group flex w-full cursor-pointer flex-col gap-3 rounded-2xl p-5 text-left transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg ${cardClasses(
        module.config,
      )}`}
    >
      <span className="flex w-full items-center gap-3">
        <CardIcon config={module.config} />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="truncate text-base font-bold text-ink">{module.title}</span>
            {module.status === 'soon' && <SoonBadge />}
          </span>
        </span>
        <Icon
          name="chevron"
          size={14}
          className="-rotate-90 shrink-0 text-muted transition-transform group-hover:translate-x-0.5"
        />
      </span>

      <span className="block w-full border-t border-line pt-3">
        {kpi ? (
          <>
            <span className="flex items-center justify-between gap-2">
              <span className="text-[0.62rem] font-bold uppercase tracking-wider text-muted">
                {kpi.label}
              </span>
              <span
                className={`text-base font-bold tabular-nums ${kpi.danger ? 'text-danger' : 'text-ink'
                  }`}
              >
                {kpi.value}
              </span>
            </span>
            {kpi.secondary[0] && (
              <span className="mt-1 flex items-center justify-between gap-2 text-[0.68rem] text-muted">
                <span>{kpi.secondary[0].label}</span>
                <span className="font-semibold text-ink tabular-nums">
                  {kpi.secondary[0].value}
                </span>
              </span>
            )}
            {kpi.progress && <ProgressBar ratio={kpi.progress.ratio} tone={kpi.progress.tone} />}
            <HoverPreviewBanner preview={kpi.hoverPreview} />
          </>
        ) : (
          <span className="text-[0.7rem] font-semibold text-muted">
            Disponible en próximas etapas
          </span>
        )}
      </span>
    </button>
  );
}

function ListModuleCard({ module }: { module: HomeModuleView }) {
  const { kpi } = module;

  return (
    <button
      type="button"
      onClick={module.onOpen}
      className={`group flex w-full cursor-pointer items-center gap-3.5 rounded-2xl px-4 py-3.5 text-left transition-colors hover:bg-surface-2 ${cardClasses(
        module.config,
      )}`}
    >
      <CardIcon config={module.config} />

      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-bold text-ink">{module.title}</span>
          {module.status === 'soon' && <SoonBadge />}
        </span>
        <span className="mt-0.5 block truncate text-xs text-muted">
          {kpi?.secondary[0]
            ? `${module.description} · ${kpi.secondary[0].label}: ${kpi.secondary[0].value}`
            : module.description}
        </span>
        {kpi?.hoverPreview && (
          <span className="mt-1 hidden truncate text-[0.66rem] font-medium text-accent-ink opacity-0 transition-opacity duration-200 group-hover:block group-hover:opacity-100">
            {kpi.hoverPreview.label}: {kpi.hoverPreview.value}
          </span>
        )}
      </span>

      {kpi && (
        <span
          className={`shrink-0 text-sm font-bold tabular-nums ${kpi.danger ? 'text-danger' : 'text-ink'
            }`}
        >
          {kpi.value}
        </span>
      )}

      <Icon
        name="chevron"
        size={16}
        className="-rotate-90 shrink-0 text-muted transition-transform group-hover:translate-x-0.5"
      />
    </button>
  );
}

export function Home() {
  const data = useData();
  const finance = useFinance();
  const { tasks } = useTasks();
  const { habits } = useHabits();
  const { pantryItems } = useGrocery();
  const { studies } = useStudies();
  const { projects } = useProjects();
  const { meals, logs, records } = useHealth();
  const { accounts, transactions, savingsGoals } = finance;
  const { prefs } = usePrefs();
  const { setView, setSettingsOpen } = useUI();
  const { showToast } = useToast();
  const { routines, sessions } = useWorkout();
  const [notes, setNotes] = useState<Note[]>([]);
  const [lastBackupTs, setLastBackupTs] = useState<number | null>(readInitialLastBackupTs);

  // Estado de accesos rápidos
  const [quickModal, setQuickModal] = useState<QuickActionKind>(null);
  const [expenseAmount, setExpenseAmount] = useState('');
  const [expenseAccountId, setExpenseAccountId] = useState('');
  const [expenseNote, setExpenseNote] = useState('');
  const [purchaseName, setPurchaseName] = useState('');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [purchaseCategory, setPurchaseCategory] = useState('');

  useEffect(() => {
    let active = true;
    loadNotes().then((loaded) => {
      if (active) setNotes(loaded);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!quickModal) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setQuickModal(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [quickModal]);

  const openQuickExpense = useCallback(() => {
    const defaultAccount =
      accounts.find((a) => a.type !== 'tarjeta')?.id ?? accounts[0]?.id ?? '';
    setExpenseAmount('');
    setExpenseAccountId(defaultAccount);
    setExpenseNote('');
    setQuickModal('expense');
  }, [accounts]);

  const openQuickPurchase = useCallback(() => {
    const firstCat =
      typeof data.categories?.[0] === 'string'
        ? data.categories[0]
        : (data.categories?.[0] as { name?: string } | undefined)?.name ?? 'General';
    setPurchaseName('');
    setPurchasePrice('');
    setPurchaseCategory(firstCat);
    setQuickModal('purchase');
  }, [data.categories]);

  const handleSaveQuickExpense = (event: React.FormEvent) => {
    event.preventDefault();
    const parsedAmount = parsePrice(expenseAmount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      showToast('Ingresá un monto válido mayor a 0');
      return;
    }

    if (typeof finance.addTransaction === 'function') {
      const accountId = expenseAccountId || accounts[0]?.id;
      if (!accountId) {
        showToast('No hay cuentas disponibles');
        return;
      }
      finance.addTransaction({
        type: 'gasto',
        amount: parsedAmount,
        accountId,
        category: 'Gasto rápido',
        notes: expenseNote.trim() || 'Gasto rápido desde Inicio',
        date: Date.now(),
      });
      showToast('Gasto rápido registrado');
      setQuickModal(null);
      return;
    }

    setQuickModal(null);
    setView('finance');
    showToast('Abrí Finanzas para completar el movimiento');
  };

  const handleSaveQuickPurchase = (event: React.FormEvent) => {
    event.preventDefault();
    const cleanName = purchaseName.trim();
    if (!cleanName) {
      showToast('Escribí el nombre del artículo');
      return;
    }
    const parsedPrice = purchasePrice.trim() ? parsePrice(purchasePrice) : 0;
    if (purchasePrice.trim() && (!Number.isFinite(parsedPrice) || parsedPrice < 0)) {
      showToast('Ingresá un precio válido');
      return;
    }

    if (typeof data.addItem === 'function') {
      data.addItem({
        name: cleanName,
        price: Number.isFinite(parsedPrice) ? parsedPrice : 0,
        category: purchaseCategory || 'General',
        priority: 'media',
        purchaseUrl: '',
        quantity: 1,
        shippingCost: 0,
        notes: '',
        wishlist: false,
        installments: null,
        dimensions: null,
        orderNumber: '',
        options: [],
        selectedOptionId: null,
      });
      showToast(`"${cleanName}" agregado a Compras`);
      setQuickModal(null);
      return;
    }

    setQuickModal(null);
    setView('list');
    showToast('Abrí Compras para agregar el artículo');
  };

  const fmt = useMemo(
    () => (amount: number) =>
      formatCurrencyValue(amount, prefs.currency ?? 'ARS', prefs.usdRate),
    [prefs.currency, prefs.usdRate],
  );

  const summary = useMemo(() => {
    const now = new Date();
    const nowMs = now.getTime();
    const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const todayIso = now.toISOString().slice(0, 10);

    const liquidAccounts = accounts.filter((a) => a.type !== 'tarjeta');
    const liquidBalance = liquidAccounts.reduce((acc, a) => acc + a.balance, 0);
    const totalBalance = accounts.reduce((acc, a) => acc + a.balance, 0);

    const savedTotal = savingsGoals.reduce((acc, g) => acc + (g.currentAmount ?? 0), 0);

    const currentMonthTx = transactions.filter((t) => {
      const date = new Date(t.date);
      return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
    });

    const monthlyIncome = currentMonthTx
      .filter((t) => t.type === 'ingreso')
      .reduce((acc, t) => acc + t.amount, 0);
    const monthlyExpenses = currentMonthTx
      .filter((t) => t.type === 'gasto')
      .reduce((acc, t) => acc + t.amount, 0);

    const sortedTx = [...transactions].sort(
      (a, b) => Date.parse(String(b.date)) - Date.parse(String(a.date)),
    );
    const latestTx = sortedTx[0] ?? null;

    let activeInstallmentItemsCount = 0;
    let monthlyInstallments = 0;

    for (const item of data.items) {
      if (!item.bought) continue;
      const info = extractInstallmentInfo(item.installments, item.price);
      if (info.count > 1 && info.monthlyAmount > 0) {
        activeInstallmentItemsCount += 1;
        monthlyInstallments += info.monthlyAmount;
      }
    }

    const realLiquidity = liquidBalance - monthlyInstallments;

    const pendingItems = data.items.filter((i) => !i.bought && !i.wishlist);
    const totalPendingValue = pendingItems.reduce((acc, i) => acc + i.price, 0);

    const boughtTotal = data.items
      .filter((i) => Boolean(i.bought))
      .reduce((acc, i) => acc + i.price, 0);

    const pantryAnalysis = analyzePantryCart(pantryItems ?? []);
    const pantryNeededCount = pantryAnalysis.missingCount + pantryAnalysis.cartCount;

    const activeNotes = notes.filter((n) => !n.archived);
    const pinnedNotesCount = activeNotes.filter((n) => n.pinned).length;

    const tasksList = tasks ?? [];
    const openTasks = tasksList.filter((t) => !t.completed);
    const dueTodayOrOverdueTasks = openTasks.filter((t) => {
      if (!t.dueDate) return false;
      const dueStr =
        typeof t.dueDate === 'number'
          ? new Date(t.dueDate).toISOString().slice(0, 10)
          : String(t.dueDate).slice(0, 10);
      return dueStr <= todayIso;
    });

    const habitsList = habits ?? [];
    const habitsCompletedToday = habitsList.filter(
      (h) => Array.isArray(h.completedDates) && h.completedDates.includes(todayIso),
    ).length;
    const bestStreak = 0;

    const urgentPendingItem =
      pendingItems.find((i) => String(i.priority).toLowerCase() === 'urgente') ??
      pendingItems[0] ??
      null;

    const hasRecordedInstallmentThisMonth = currentMonthTx.some(
      (t) => t.type === 'gasto' && /cuota/i.test(t.category || t.notes || ''),
    );

    const alerts: RadarAlert[] = [];

    if (lastBackupTs !== null && nowMs - lastBackupTs > FOURTEEN_DAYS_MS) {
      const daysAgo = Math.floor((nowMs - lastBackupTs) / (24 * 60 * 60 * 1000));
      alerts.push({
        id: 'backup-stale',
        title: `Respaldo hace ${daysAgo} días`,
        detail: 'Exportá un JSON para mantener tu copia local actualizada.',
        tone: 'medium',
        actionLabel: 'Respaldar',
        onAction: () => {
          if (data.exportData) {
            data.exportData();
            const nowTs = Date.now();
            setLastBackupTs(nowTs);
            try {
              localStorage.setItem(LAST_BACKUP_KEY, String(nowTs));
            } catch {
              // Ignorar si no hay localStorage
            }
          } else {
            setSettingsOpen(true);
          }
        },
      });
    } else if (lastBackupTs === null && data.items.length > 0) {
      alerts.push({
        id: 'backup-never',
        title: 'Sin copia de seguridad exportada',
        detail: 'Guardá tu primer respaldo JSON desde Respaldo y datos.',
        tone: 'accent',
        actionLabel: 'Ir a respaldo',
        onAction: () => setSettingsOpen(true),
      });
    }

    if (prefs.budget && prefs.budget > 0) {
      const ratio = boughtTotal / prefs.budget;
      if (ratio >= 0.85) {
        alerts.push({
          id: 'budget-high',
          title: `Presupuesto al ${Math.round(ratio * 100)}%`,
          detail: `${fmt(boughtTotal)} ejecutados de ${fmt(prefs.budget)}.`,
          tone: ratio >= 1 ? 'urgent' : 'medium',
          actionLabel: 'Ver compras',
          onAction: () => setView('list'),
        });
      }
    }

    const soonDeadlineGoal = savingsGoals.find((g) => {
      const rawGoal = g as typeof g & { deadline?: string | number | null };
      if (!rawGoal.deadline) return false;
      const targetMs =
        typeof rawGoal.deadline === 'number'
          ? rawGoal.deadline
          : Date.parse(rawGoal.deadline);
      if (!Number.isFinite(targetMs)) return false;
      const diffDays = (targetMs - nowMs) / (24 * 60 * 60 * 1000);
      return diffDays >= 0 && diffDays <= 14 && (g.currentAmount ?? 0) < g.targetAmount;
    });

    if (soonDeadlineGoal) {
      alerts.push({
        id: `goal-${soonDeadlineGoal.id}`,
        title: `Meta próxima: ${soonDeadlineGoal.name}`,
        detail: `${fmt(soonDeadlineGoal.currentAmount ?? 0)} de ${fmt(soonDeadlineGoal.targetAmount)}.`,
        tone: 'accent',
        actionLabel: 'Ver metas',
        onAction: () => setView('finance'),
      });
    }

    if (monthlyInstallments > 0 && !hasRecordedInstallmentThisMonth) {
      alerts.push({
        id: 'installments-pending-month',
        title: `Cuotas del mes (${monthKey}) sin registrar`,
        detail: `${activeInstallmentItemsCount} compra${activeInstallmentItemsCount === 1 ? '' : 's'
          } en cuotas por ${fmt(monthlyInstallments)}.`,
        tone: 'medium',
        actionLabel: 'Abrir finanzas',
        onAction: () => setView('finance'),
      });
    }

    if (dueTodayOrOverdueTasks.length > 0) {
      alerts.push({
        id: 'tasks-due',
        title: `${dueTodayOrOverdueTasks.length} ${dueTodayOrOverdueTasks.length === 1
            ? 'tarea vence hoy o está atrasada'
            : 'tareas vencen hoy o están atrasadas'
          }`,
        detail: `${openTasks.length} pendiente${openTasks.length === 1 ? '' : 's'} en total.`,
        tone: 'urgent',
        actionLabel: 'Ver tareas',
        onAction: () => showToast('Módulo de Tareas en preparación'),
      });
    }

    if (habitsList.length > 0 && habitsCompletedToday < habitsList.length) {
      alerts.push({
        id: 'habits-today',
        title: `Hábitos del día: ${habitsCompletedToday}/${habitsList.length}`,
        detail:
          bestStreak > 0
            ? `Mejor racha activa: ${bestStreak} días.`
            : 'Completá tus rutinas de hoy.',
        tone: 'accent',
        actionLabel: 'Ver hábitos',
        onAction: () => showToast('Módulo de Hábitos en preparación'),
      });
    }

    return {
      totalBalance,
      realLiquidity,
      monthlyIncome,
      monthlyExpenses,
      latestTx,
      savedTotal,
      savingsGoalsCount: savingsGoals.length,
      pendingCount: pendingItems.length,
      totalPendingValue,
      boughtTotal,
      monthlyInstallments,
      pantryNeededCount,
      activeNotesCount: activeNotes.length,
      pinnedNotesCount,
      openTasksCount: openTasks.length,
      dueTodayOrOverdueCount: dueTodayOrOverdueTasks.length,
      habitsTotal: habitsList.length,
      habitsCompletedToday,
      bestStreak,
      urgentPendingItem,
      alerts,
    };
  }, [
    accounts,
    transactions,
    savingsGoals,
    data,
    notes,
    pantryItems,
    tasks,
    habits,
    prefs.budget,
    lastBackupTs,
    fmt,
    setSettingsOpen,
    setView,
    showToast,
  ]);

  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? 'Buenos días' : hour < 19 ? 'Buenas tardes' : 'Buenas noches';

  const kpis: Record<HomeModuleId, ModuleKpi | null> = useMemo(() => {
    const flowTotal = summary.monthlyIncome + summary.monthlyExpenses;
    const incomeRatio = flowTotal > 0 ? summary.monthlyIncome / flowTotal : 0.5;

    const budgetProgress =
      prefs.budget && prefs.budget > 0
        ? {
          ratio: summary.boughtTotal / prefs.budget,
          tone: (
            summary.boughtTotal / prefs.budget >= 1
              ? 'danger'
              : summary.boughtTotal / prefs.budget >= 0.85
                ? 'medium'
                : 'accent'
          ) as 'accent' | 'medium' | 'danger',
        }
        : undefined;

    const latestTxPreview: ModuleKpi['hoverPreview'] = summary.latestTx
      ? {
        label: 'Último movimiento',
        value: `${summary.latestTx.type === 'ingreso' ? '+' : '-'}${fmt(
          summary.latestTx.amount,
        )}${summary.latestTx.notes || summary.latestTx.category
            ? ` · ${summary.latestTx.notes || summary.latestTx.category}`
            : ''
          }`,
        tone: summary.latestTx.type === 'ingreso' ? 'low' : 'danger',
      }
      : undefined;

    const nextPurchasePreview: ModuleKpi['hoverPreview'] = summary.urgentPendingItem
      ? {
        label:
          String(summary.urgentPendingItem.priority).toLowerCase() === 'urgente'
            ? 'Próximo urgente'
            : 'Siguiente pendiente',
        value: `${summary.urgentPendingItem.name} (${fmt(summary.urgentPendingItem.price)})`,
        tone:
          String(summary.urgentPendingItem.priority).toLowerCase() === 'urgente'
            ? 'danger'
            : 'accent',
      }
      : undefined;

    return {
      finanzas: {
        label: 'Saldo total',
        value: fmt(summary.totalBalance),
        danger: summary.totalBalance < 0,
        secondary: [
          { label: 'Ingresos', value: fmt(summary.monthlyIncome), tone: 'low' },
          { label: 'Gastos', value: fmt(summary.monthlyExpenses), tone: 'danger' },
          ...(summary.savingsGoalsCount > 0
            ? [
              {
                label: `Ahorro (${summary.savingsGoalsCount} metas)`,
                value: `+${fmt(summary.savedTotal)}`,
                tone: 'low' as const,
              },
            ]
            : []),
        ],
        progress: { ratio: incomeRatio, tone: 'accent' },
        hoverPreview: latestTxPreview,
      },
      compras: {
        label: 'Pendientes',
        value: `${summary.pendingCount} ${summary.pendingCount === 1 ? 'artículo' : 'artículos'
          }`,
        secondary: [
          { label: 'Valor estimado', value: fmt(summary.totalPendingValue) },
          ...(summary.monthlyInstallments > 0
            ? [{ label: 'Cuotas del mes', value: fmt(summary.monthlyInstallments) }]
            : []),
        ],
        progress: budgetProgress,
        hoverPreview: nextPurchasePreview,
      },
      hogar: {
        label: 'Súper por reponer',
        value: `${summary.pantryNeededCount} ${summary.pantryNeededCount === 1 ? 'producto' : 'productos'
          }`,
        secondary: [{ label: 'Despensa', value: 'Lista y tickets' }],
      },
      notas: {
        label: 'Activas',
        value: `${summary.activeNotesCount} ${summary.activeNotesCount === 1 ? 'nota' : 'notas'
          }`,
        secondary: [
          {
            label: 'Fijadas',
            value: `${summary.pinnedNotesCount}`,
            tone: summary.pinnedNotesCount > 0 ? 'low' : undefined,
          },
        ],
      },
      tareas: {
        label: 'Pendientes',
        value: `${summary.openTasksCount}`,
        danger: summary.dueTodayOrOverdueCount > 0,
        secondary: [
          {
            label: 'Hoy / vencidas',
            value: `${summary.dueTodayOrOverdueCount}`,
            tone: summary.dueTodayOrOverdueCount > 0 ? 'danger' : undefined,
          },
        ],
      },
      habitos: {
        label: 'Hoy',
        value: `${summary.habitsCompletedToday}/${summary.habitsTotal}`,
        secondary: [
          {
            label: 'Mejor racha',
            value: `${summary.bestStreak}d`,
            tone: summary.bestStreak > 0 ? 'low' : undefined,
          },
        ],
      },
      entrenamiento: (() => {
        const now = new Date();
        const sevenDaysAgo = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate() - 6,
        )
          .toISOString()
          .slice(0, 10);
        const weekCount = sessions.filter((s) => s.date >= sevenDaysAgo).length;
        const activeRoutines = routines.filter((r) => !r.archived).length;
        return {
          label: 'Últimos 7 días',
          value: `${weekCount} ${weekCount === 1 ? 'sesión' : 'sesiones'}`,
          secondary: [
            { label: 'Rutinas activas', value: String(activeRoutines) },
            { label: 'Total', value: String(sessions.length) },
          ],
        };
      })(),
      estudios: (() => {
        const active = studies.filter((s) => s.status === 'en_curso').length;
        const pending = studies.filter((s) => s.status === 'pendiente').length;
        const completed = studies.filter((s) => s.status === 'completado').length;
        const avgProgress =
          studies.length > 0
            ? Math.round(studies.reduce((acc, s) => acc + s.progress, 0) / studies.length)
            : 0;
        return {
          label: 'En curso',
          value: `${active} ${active === 1 ? 'estudio' : 'estudios'}`,
          secondary: [
            { label: 'Pendientes', value: String(pending) },
            {
              label: 'Completados',
              value: String(completed),
              tone: completed > 0 ? ('low' as const) : undefined,
            },
          ],
          progress:
            studies.length > 0
              ? { ratio: avgProgress / 100, tone: 'accent' as const }
              : undefined,
        };
      })(),
      proyectos: (() => {
        const active = projects.filter((project) => project.status === 'activo').length;
        const maintenance = projects.filter(
          (project) => project.status === 'mantenimiento',
        ).length;
        const pendingChecklist = projects.reduce(
          (acc, project) => acc + project.checklist.filter((item) => !item.done).length,
          0,
        );
        return {
          label: 'Activos',
          value: `${active} ${active === 1 ? 'proyecto' : 'proyectos'}`,
          secondary: [
            {
              label: 'Tareas pendientes',
              value: String(pendingChecklist),
              tone: pendingChecklist > 0 ? ('danger' as const) : undefined,
            },
            { label: 'Mantenimiento', value: String(maintenance) },
          ],
        };
      })(),
      salud: (() => {
        const today = currentDateKey();
        const todayLog = logs.find((log) => log.date === today);
        const todayMeals = meals.filter((meal) => meal.date === today).length;
        const nextAppointment = records
          .filter((record) => record.kind === 'turno' && record.status === 'pendiente')
          .sort((a, b) => a.date.localeCompare(b.date))[0];
        return {
          label: 'Hoy',
          value: `${todayLog?.waterGlasses ?? 0}/8 vasos`,
          secondary: [
            { label: 'Comidas', value: String(todayMeals) },
            {
              label: 'Próximo turno',
              value: nextAppointment ? nextAppointment.date.slice(5) : 'Sin turnos',
            },
          ],
        };
      })(),
    };
  }, [summary, prefs.budget, fmt, routines, sessions, studies, projects, meals, logs, records]);

  const openModule = (id: HomeModuleId) => {
    if (id === 'finanzas') setView('finance');
    else if (id === 'compras') setView('list');
    else if (id === 'notas') setView('notes');
    else if (id === 'entrenamiento') setView('entrenamiento');
    else if (id === 'estudios') setView('estudios');
    else if (id === 'proyectos') setView('proyectos');
    else if (id === 'salud') setView('salud');
    else showToast('Módulo en desarrollo — disponible en próximas etapas');
  };

  const visibleModules: HomeModuleView[] = HOME_MODULES.filter(
    (module) => prefs.homeCards?.[module.id]?.visible ?? module.defaultVisible,
  ).map((module) => ({
    id: module.id,
    title: module.title,
    description: module.description,
    status: module.status,
    config: normalizeCardConfig(prefs.homeCards?.[module.id], module),
    kpi: kpis[module.id],
    onOpen: () => openModule(module.id),
  }));

  const gridSpacing =
    prefs.homeLayout === 'cards-lg' ? 'gap-6 sm:gap-8' : 'gap-4 sm:gap-5';

  return (
    <div className="mx-auto w-full max-w-5xl px-1 pt-6 pb-12">
      <header className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-ink">
            {greeting}
            {prefs.userName ? `, ${prefs.userName}` : ''} 👋
          </h2>
          <p className="mt-1.5 text-base text-muted">
            Centro de mando de Depa — ¿qué querés gestionar hoy?
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={openQuickExpense}
            className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-2xl border border-line bg-surface px-3.5 py-2 text-xs font-bold text-ink shadow-sm transition-colors hover:border-line-strong hover:bg-surface-2"
          >
            <Icon name="plus" size={14} className="text-danger" />
            <span>Gasto rápido</span>
          </button>

          <button
            type="button"
            onClick={openQuickPurchase}
            className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-2xl border border-line bg-surface px-3.5 py-2 text-xs font-bold text-ink shadow-sm transition-colors hover:border-line-strong hover:bg-surface-2"
          >
            <Icon name="plus" size={14} className="text-accent" />
            <span>Compra rápida</span>
          </button>

          <div className="rounded-2xl border border-line bg-surface px-4 py-2.5 shadow-sm">
            <div className="flex items-center justify-between gap-4">
              <span className="text-[0.68rem] font-bold uppercase tracking-wider text-muted">
                Liquidez real del mes
              </span>
              {summary.monthlyInstallments > 0 && (
                <span className="text-[0.65rem] font-semibold text-muted tabular-nums">
                  -{fmt(summary.monthlyInstallments)} cuotas
                </span>
              )}
            </div>
            <p
              className={`mt-0.5 text-xl font-extrabold tabular-nums ${summary.realLiquidity < 0 ? 'text-danger' : 'text-accent-ink'
                }`}
            >
              {fmt(summary.realLiquidity)}
            </p>
          </div>
        </div>
      </header>

      <section
        aria-label="Resumen rápido del día"
        className="mb-6 grid grid-cols-1 gap-2.5 sm:grid-cols-3"
      >
        <button
          type="button"
          onClick={() => showToast('Módulo de Tareas en preparación')}
          className="flex cursor-pointer items-center justify-between rounded-2xl border border-line bg-surface-2/40 px-4 py-2.5 text-left transition-colors hover:border-line-strong hover:bg-surface"
        >
          <span className="text-xs font-semibold text-muted">Tareas hoy / vencidas</span>
          <span
            className={`text-sm font-bold tabular-nums ${summary.dueTodayOrOverdueCount > 0 ? 'text-danger' : 'text-ink'
              }`}
          >
            {summary.dueTodayOrOverdueCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => showToast('Módulo de Hábitos en preparación')}
          className="flex cursor-pointer items-center justify-between rounded-2xl border border-line bg-surface-2/40 px-4 py-2.5 text-left transition-colors hover:border-line-strong hover:bg-surface"
        >
          <span className="text-xs font-semibold text-muted">Hábitos completados hoy</span>
          <span className="text-sm font-bold text-ink tabular-nums">
            {summary.habitsCompletedToday} / {summary.habitsTotal}
          </span>
        </button>

        <button
          type="button"
          onClick={() => openModule('hogar')}
          className="flex cursor-pointer items-center justify-between rounded-2xl border border-line bg-surface-2/40 px-4 py-2.5 text-left transition-colors hover:border-line-strong hover:bg-surface"
        >
          <span className="text-xs font-semibold text-muted">Súper por reponer</span>
          <span className="text-sm font-bold text-ink tabular-nums">
            {summary.pantryNeededCount}
          </span>
        </button>
      </section>

      {summary.alerts.length > 0 && (
        <section aria-label="Radar de alertas" className="mb-7 space-y-2">
          <h3 className="text-[0.68rem] font-bold uppercase tracking-wider text-muted">
            Radar contextual
          </h3>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {summary.alerts.map((alert) => {
              const st = ALERT_STYLES[alert.tone];
              return (
                <div
                  key={alert.id}
                  className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 ${st.box}`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[0.6rem] font-bold uppercase ${st.badge}`}
                      >
                        Aviso
                      </span>
                      <p className="truncate text-xs font-bold text-ink">{alert.title}</p>
                    </div>
                    <p className="mt-0.5 truncate text-[0.7rem] text-muted">{alert.detail}</p>
                  </div>
                  <button
                    type="button"
                    onClick={alert.onAction}
                    className={`shrink-0 cursor-pointer rounded-xl border px-3 py-1.5 text-[0.7rem] font-bold transition-colors ${st.btn}`}
                  >
                    {alert.actionLabel}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {visibleModules.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-line-strong bg-surface p-10 text-center">
          <Icon name="grid" size={40} className="mx-auto text-muted opacity-40" />
          <h3 className="mt-4 text-base font-semibold text-ink">Tu Inicio está vacío</h3>
          <p className="mx-auto mt-2 max-w-[42ch] text-sm text-muted">
            Ocultaste todos los módulos. Activá al menos uno desde Configuración para volver a verlos.
          </p>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="mt-6 inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-line-strong bg-surface px-5 font-semibold text-ink transition-colors hover:bg-surface-2"
          >
            <Icon name="settings" size={16} />
            Abrir configuración
          </button>
        </div>
      ) : (
        <div className={`${LAYOUT_GRID[prefs.homeLayout]} ${gridSpacing}`}>
          {visibleModules.map((module) => {
            if (prefs.homeLayout === 'cards-lg') {
              return <LargeModuleCard key={module.id} module={module} />;
            }
            if (prefs.homeLayout === 'cards-sm') {
              return <CompactModuleCard key={module.id} module={module} />;
            }
            return <ListModuleCard key={module.id} module={module} />;
          })}
        </div>
      )}

      <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-line/70 pt-4 text-xs text-muted">
        <span>
          {summary.urgentPendingItem
            ? `Próximo artículo en Compras: ${summary.urgentPendingItem.name} (${fmt(
              summary.urgentPendingItem.price,
            )})`
            : 'Sin compras marcadas como urgentes pendientes'}
        </span>
        <span className="font-mono text-[0.68rem]">
          Ctrl + K Buscar · Alt + ← Volver
        </span>
      </footer>

      {quickModal === 'expense' && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
          onClick={() => setQuickModal(null)}
        >
          <form
            onSubmit={handleSaveQuickExpense}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl border border-line bg-surface p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-base font-bold text-ink">Gasto rápido</h3>
              <button
                type="button"
                onClick={() => setQuickModal(null)}
                aria-label="Cerrar gasto rápido"
                className="grid h-8 w-8 cursor-pointer place-items-center rounded-full border border-line bg-surface-2 text-muted hover:text-ink"
              >
                <Icon name="cancel" size={15} />
              </button>
            </div>

            <div className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted">
                  Monto
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  autoFocus
                  placeholder="Ej. 15000"
                  value={expenseAmount}
                  onChange={(e) => setExpenseAmount(e.target.value)}
                  className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2 text-sm font-bold text-ink tabular-nums outline-none focus:border-accent"
                />
              </div>

              {accounts.length > 0 && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-muted">
                    Cuenta
                  </label>
                  <select
                    value={expenseAccountId}
                    onChange={(e) => setExpenseAccountId(e.target.value)}
                    className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2 text-sm font-semibold text-ink outline-none focus:border-accent"
                  >
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-muted">
                  Detalle / nota (opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ej. Café, farmacia, propina..."
                  value={expenseNote}
                  onChange={(e) => setExpenseNote(e.target.value)}
                  className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2 text-sm text-ink outline-none focus:border-accent"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setQuickModal(null)}
                className="cursor-pointer rounded-xl border border-line bg-surface px-4 py-2 text-xs font-bold text-muted hover:text-ink"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="cursor-pointer rounded-xl bg-accent px-4 py-2 text-xs font-bold text-accent-on hover:brightness-110"
              >
                Guardar gasto
              </button>
            </div>
          </form>
        </div>
      )}

      {quickModal === 'purchase' && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
          onClick={() => setQuickModal(null)}
        >
          <form
            onSubmit={handleSaveQuickPurchase}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl border border-line bg-surface p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-base font-bold text-ink">Compra rápida</h3>
              <button
                type="button"
                onClick={() => setQuickModal(null)}
                aria-label="Cerrar compra rápida"
                className="grid h-8 w-8 cursor-pointer place-items-center rounded-full border border-line bg-surface-2 text-muted hover:text-ink"
              >
                <Icon name="cancel" size={15} />
              </button>
            </div>

            <div className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted">
                  Artículo
                </label>
                <input
                  type="text"
                  autoFocus
                  placeholder="Ej. Lámpara de pie, sartén..."
                  value={purchaseName}
                  onChange={(e) => setPurchaseName(e.target.value)}
                  className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2 text-sm font-semibold text-ink outline-none focus:border-accent"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-muted">
                    Precio estimado
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="Ej. 45000"
                    value={purchasePrice}
                    onChange={(e) => setPurchasePrice(e.target.value)}
                    className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2 text-sm font-bold text-ink tabular-nums outline-none focus:border-accent"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-muted">
                    Categoría
                  </label>
                  <input
                    type="text"
                    value={purchaseCategory}
                    onChange={(e) => setPurchaseCategory(e.target.value)}
                    className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2 text-sm text-ink outline-none focus:border-accent"
                  />
                </div>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setQuickModal(null)}
                className="cursor-pointer rounded-xl border border-line bg-surface px-4 py-2 text-xs font-bold text-muted hover:text-ink"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="cursor-pointer rounded-xl bg-accent px-4 py-2 text-xs font-bold text-accent-on hover:brightness-110"
              >
                Agregar artículo
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}