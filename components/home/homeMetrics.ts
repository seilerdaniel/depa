import { PRIORITY } from '@/lib/config';
import { analyzePantryCart } from '@/lib/pantry';
import {
  computeHabitStats,
  getHabitDayMode,
  getHabitMissedAlert,
  getHabitWindowForHour,
  isHabitPausedToday,
  isHabitScheduledOnDate,
  matchesHabitWindow,
  toHabitDateKey,
} from '@/lib/habits';
import { toIsoDateLocal } from '@/lib/calendarAgenda';
import {
  formatStudyMinutes,
  getMonthlyMinutes,
  getOverallAverageProgress,
} from '@/lib/studyCourses';
import {
  currentDateKey,
  currentMonthKey,
  getInstallmentStatus,
  moneyWithCurrency,
  summarizePurchases,
  toArs,
} from '@/lib/utils';
import { selectSavingsGoalStats } from '@/state/financeSelectors';
import {
  computeProjectProgress,
  getProjectHorizon,
} from '@/lib/projects';
import type {
  Account,
  CalendarEventItem,
  HabitItem,
  HealthLog,
  HealthMeal,
  HealthRecord,
  HomeModuleId,
  Item,
  Note,
  PantryItem,
  PersonalProject,
  SavingsGoal,
  StudyCheckpoint,
  StudyCourse,
  StudyItem,
  StudySession,
  TaskItem,
  Transaction,
  View,
  WorkoutRoutine,
  WorkoutSession,
} from '@/lib/types';
import {
  DAY_MS,
  FOURTEEN_DAYS_MS,
  SEVEN_DAYS_MS,
  type ModuleKpi,
  type RadarAlert,
} from './homeUi';

export interface HomeSummary {
  totalBalance: number;
  realLiquidity: number;
  monthlyIncome: number;
  monthlyExpenses: number;
  latestTx: Transaction | null;
  latestTxAmount: number;
  savedTotal: number;
  savingsGoalsCount: number;
  savingsActiveCount: number;
  savingsActiveTargetArs: number;
  savingsActiveProgress: number;
  pendingCount: number;
  totalPendingValue: number;
  boughtTotal: number;
  monthlyInstallments: number;
  pantryNeededCount: number;
  activeNotesCount: number;
  pinnedNotesCount: number;
  openTasksCount: number;
  dueTodayOrOverdueCount: number;
  habitsTotal: number;
  habitsCompletedToday: number;
  bestStreak: number;
  urgentPendingItem: Item | null;
  alerts: RadarAlert[];
}

export interface HomeSummaryInput {
  accounts: Account[];
  transactions: Transaction[];
  savingsGoals: SavingsGoal[];
  items: Item[];
  pantryItems: PantryItem[];
  notes: Note[];
  tasks: TaskItem[];
  habits: HabitItem[];
  budget: number | null;
  usdRate?: number | null;
  lastBackupAt: number | null;
  fmt: (amount: number) => string;
  exportData?: () => void;
  setSettingsOpen: (open: boolean) => void;
  setView: (view: View) => void;
}

export function buildHomeSummary({
  accounts,
  transactions,
  savingsGoals,
  items,
  pantryItems,
  notes,
  tasks,
  habits,
  budget,
  usdRate: rawUsdRate,
  lastBackupAt,
  fmt,
  exportData,
  setSettingsOpen,
  setView,
}: HomeSummaryInput): HomeSummary {
  const now = new Date();
  const nowMs = now.getTime();
  const monthKey = currentMonthKey(now);
  const todayIso = currentDateKey(now);
  const usdRate = rawUsdRate ?? undefined;

  const purchases = summarizePurchases(items, monthKey, usdRate);
  const cuotasMes = purchases.monthlyAmount;

  const accountsById = new Map(accounts.map((account) => [account.id, account] as const));
  const liquidAccounts = accounts.filter((a) => a.type !== 'tarjeta');
  const liquidBalance = liquidAccounts.reduce(
    (acc, a) => acc + toArs(a.balance, a.currency ?? 'ARS', usdRate),
    0,
  );
  const totalBalance = accounts.reduce(
    (acc, a) => acc + toArs(a.balance, a.currency ?? 'ARS', usdRate),
    0,
  );
  const realLiquidity = liquidBalance - cuotasMes;

  const savingsStats = selectSavingsGoalStats(savingsGoals, usdRate);
  const savedTotal = savingsStats.savedArs;

  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime();
  const currentMonthTx = transactions.filter(
    (t) => t.date >= monthStart && t.date < monthEnd,
  );
  const txInArs = (t: (typeof transactions)[number]) =>
    toArs(t.amount, accountsById.get(t.accountId)?.currency ?? 'ARS', usdRate);

  const monthlyIncome = currentMonthTx
    .filter((t) => t.type === 'ingreso')
    .reduce((acc, t) => acc + txInArs(t), 0);
  const monthlyExpenses = currentMonthTx
    .filter((t) => t.type === 'gasto')
    .reduce((acc, t) => acc + txInArs(t), 0);

  const sortedTx = [...transactions].sort((a, b) => b.date - a.date);
  const latestTx = sortedTx[0] ?? null;
  const latestTxAmount = latestTx ? txInArs(latestTx) : 0;

  const activeInstallmentItems = items.filter((item) => {
    if (!item.bought || item.wishlist) return false;
    const status = getInstallmentStatus(item.installments, monthKey);
    return Boolean(status?.active && status.monthlyAmount > 0);
  });
  const linkedExpenseIds = new Set(
    currentMonthTx
      .filter((t) => t.type === 'gasto' && t.linkedItemId)
      .map((t) => t.linkedItemId as string),
  );
  const pendingInstallmentItems = activeInstallmentItems.filter(
    (item) => !linkedExpenseIds.has(item.id),
  );
  const pendingInstallmentsAmount = pendingInstallmentItems.reduce((acc, item) => {
    const status = getInstallmentStatus(item.installments, monthKey);
    return acc + toArs(status?.monthlyAmount ?? 0, item.currency ?? 'ARS', usdRate);
  }, 0);

  const pendingItems = items.filter((i) => !i.bought && !i.wishlist);
  const totalPendingValue = purchases.pendingTotal;
  const boughtTotal = purchases.boughtTotal;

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

  const habitsList = habits.filter((h) => !h.archived);
  const habitsCompletedToday = habitsList.filter((h) => {
    const mode = getHabitDayMode(h, todayIso);
    return mode === 'full' || mode === 'minimum';
  }).length;
  const habitStatsList = habitsList.map((h) => computeHabitStats(h, now));
  const bestStreak = habitStatsList.reduce(
    (acc, st) => Math.max(acc, st.bestStreak),
    0,
  );
  const missedHabitEntry =
    habitsList
      .map((habit) => ({ habit, alert: getHabitMissedAlert(habit, now) }))
      .filter(
        (entry): entry is { habit: HabitItem; alert: NonNullable<ReturnType<typeof getHabitMissedAlert>> } =>
          entry.alert !== null,
      )
      .sort((a, b) => b.alert.days - a.alert.days)[0] ?? null;

  const sortedPending = [...pendingItems].sort((a, b) => {
    const rankDiff = (PRIORITY[a.priority]?.rank ?? 99) - (PRIORITY[b.priority]?.rank ?? 99);
    if (rankDiff !== 0) return rankDiff;
    return (a.purchaseMonth ?? '9999-99').localeCompare(b.purchaseMonth ?? '9999-99');
  });
  const urgentPendingItem = sortedPending[0] ?? null;

  const alerts: RadarAlert[] = [];

  if (lastBackupAt !== null && nowMs - lastBackupAt > FOURTEEN_DAYS_MS) {
    const daysAgo = Math.floor((nowMs - lastBackupAt) / DAY_MS);
    alerts.push({
      id: 'backup-stale',
      title: `Respaldo hace ${daysAgo} días`,
      detail: 'Exportá un JSON para mantener tu copia local actualizada.',
      tone: 'medium',
      actionLabel: 'Exportar respaldo',
      onAction: () => exportData?.(),
    });
  } else if (lastBackupAt === null && items.length > 0) {
    alerts.push({
      id: 'backup-never',
      title: 'Sin copia de seguridad exportada',
      detail: 'Guardá tu primer respaldo JSON desde Respaldo y datos.',
      tone: 'accent',
      actionLabel: 'Ir a respaldo',
      onAction: () => setSettingsOpen(true),
    });
  }

  if (budget && budget > 0) {
    const ratio = boughtTotal / budget;
    if (ratio >= 0.85) {
      alerts.push({
        id: 'budget-high',
        title: `Presupuesto al ${Math.round(ratio * 100)}%`,
        detail: `${fmt(boughtTotal)} ejecutados de ${fmt(budget)}.`,
        tone: ratio >= 1 ? 'urgent' : 'medium',
        actionLabel: 'Ver compras',
        onAction: () => setView('list'),
      });
    }
  }

  const goalDeadlineMs = (g: (typeof savingsGoals)[number]): number | null => {
    const rawGoal = g as typeof g & { deadline?: string | number | null };
    if (!rawGoal.deadline) return null;
    if (typeof rawGoal.deadline === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(rawGoal.deadline)) {
      const [year, month] = rawGoal.deadline.split('-').map(Number);
      return new Date(year, month, 0, 23, 59, 59, 999).getTime();
    }
    const targetMs =
      typeof rawGoal.deadline === 'number'
        ? rawGoal.deadline
        : Date.parse(rawGoal.deadline);
    return Number.isFinite(targetMs) ? targetMs : null;
  };

  const dueSavingsGoal = savingsGoals
    .filter((g) => (g.currentAmount ?? 0) < g.targetAmount)
    .map((g) => ({ goal: g, targetMs: goalDeadlineMs(g) }))
    .filter(
      (entry): entry is { goal: (typeof savingsGoals)[number]; targetMs: number } =>
        entry.targetMs !== null && entry.targetMs - nowMs <= SEVEN_DAYS_MS,
    )
    .sort((a, b) => a.targetMs - b.targetMs)[0];

  if (dueSavingsGoal) {
    const diffDays = Math.ceil((dueSavingsGoal.targetMs - nowMs) / DAY_MS);
    const overdue = diffDays < 0;
    alerts.push({
      id: `goal-${dueSavingsGoal.goal.id}`,
      title: overdue
        ? `Meta vencida: ${dueSavingsGoal.goal.name}`
        : `Meta por vencer: ${dueSavingsGoal.goal.name}`,
      detail: `${moneyWithCurrency(
        dueSavingsGoal.goal.currentAmount ?? 0,
        dueSavingsGoal.goal.currency ?? 'ARS',
      )} de ${moneyWithCurrency(
        dueSavingsGoal.goal.targetAmount,
        dueSavingsGoal.goal.currency ?? 'ARS',
      )}${overdue ? ' · plazo cumplido' : ` · ${diffDays} día${diffDays === 1 ? '' : 's'}`}.`,
      tone: overdue ? 'urgent' : 'medium',
      actionLabel: 'Ver metas',
      onAction: () => setView('finance'),
    });
  }

  if (activeInstallmentItems.length > 0 && pendingInstallmentItems.length > 0) {
    alerts.push({
      id: 'installments-pending-month',
      title: `Cuotas del mes sin registrar`,
      detail: `${pendingInstallmentItems.length} compra${
        pendingInstallmentItems.length === 1 ? '' : 's'
      } en cuotas por ${fmt(pendingInstallmentsAmount)}.`,
      tone: 'medium',
      actionLabel: 'Registrar en Finanzas',
      onAction: () => setView('finance'),
    });
  }

  if (dueTodayOrOverdueTasks.length > 0) {
    alerts.push({
      id: 'tasks-due',
      title: `${dueTodayOrOverdueTasks.length} ${
        dueTodayOrOverdueTasks.length === 1
          ? 'tarea vence hoy o está atrasada'
          : 'tareas vencen hoy o están atrasadas'
      }`,
      detail: `${openTasks.length} pendiente${openTasks.length === 1 ? '' : 's'} en total.`,
      tone: 'urgent',
      actionLabel: 'Ver tareas',
      onAction: () => setView('tareas'),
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
      onAction: () => setView('habitos'),
    });
  }

  if (missedHabitEntry) {
    alerts.push({
      id: `habit-missed-${missedHabitEntry.habit.id}`,
      title: `${missedHabitEntry.alert.label}: ${missedHabitEntry.habit.name}`,
      detail: missedHabitEntry.alert.detail,
      tone: missedHabitEntry.alert.tone === 'red' ? 'urgent' : 'medium',
      actionLabel: 'Ver hábitos',
      onAction: () => setView('habitos'),
    });
  }

  const urgentPurchase =
    urgentPendingItem &&
    String(urgentPendingItem.priority ?? '').toLowerCase() === 'urgente'
      ? urgentPendingItem
      : null;

  if (urgentPurchase) {
    alerts.push({
      id: `urgent-purchase-${urgentPurchase.id}`,
      title: `Compra urgente: ${urgentPurchase.name}`,
      detail: `Pendiente en Compras${urgentPurchase.price > 0 ? ` · ${fmt(urgentPurchase.price)}` : ''}.`,
      tone: 'urgent',
      actionLabel: 'Ver compras',
      onAction: () => setView('list'),
    });
  }

  if (pantryNeededCount > 0) {
    alerts.push({
      id: 'pantry-restock',
      title: `Súper: ${pantryNeededCount} ${
        pantryNeededCount === 1 ? 'producto por reponer' : 'productos por reponer'
      }`,
      detail: 'Hay faltantes o productos en el carrito de la despensa.',
      tone: 'medium',
      actionLabel: 'Ver despensa',
      onAction: () => setView('hogar'),
    });
  }

  const toneRank: Record<RadarAlert['tone'], number> = {
    urgent: 0,
    medium: 1,
    accent: 2,
  };
  const prioritizedAlerts = [...alerts]
    .sort((a, b) => toneRank[a.tone] - toneRank[b.tone])
    .slice(0, 4);

  return {
    totalBalance,
    realLiquidity,
    monthlyIncome,
    monthlyExpenses,
    latestTx,
    latestTxAmount,
    savedTotal,
    savingsGoalsCount: savingsGoals.length,
    savingsActiveCount: savingsStats.activeCount,
    savingsActiveTargetArs: savingsStats.activeTargetArs,
    savingsActiveProgress: savingsStats.activeProgress,
    pendingCount: pendingItems.length,
    totalPendingValue,
    boughtTotal,
    monthlyInstallments: cuotasMes,
    pantryNeededCount,
    activeNotesCount: activeNotes.length,
    pinnedNotesCount,
    openTasksCount: openTasks.length,
    dueTodayOrOverdueCount: dueTodayOrOverdueTasks.length,
    habitsTotal: habitsList.length,
    habitsCompletedToday,
    bestStreak,
    urgentPendingItem,
    alerts: prioritizedAlerts,
  };
}

export function buildContextualHabits(habits: HabitItem[], hour: number) {
  const now = new Date();
  const todayKey = toHabitDateKey(now);
  const window = getHabitWindowForHour(hour);
  const active = habits.filter(
    (habit) =>
      !habit.archived &&
      isHabitScheduledOnDate(habit, now) &&
      matchesHabitWindow(habit, window) &&
      !isHabitPausedToday(habit, now),
  );
  const pending: Array<{
    habit: HabitItem;
    stats: ReturnType<typeof computeHabitStats>;
    alert: ReturnType<typeof getHabitMissedAlert>;
  }> = [];
  const done: Array<{
    habit: HabitItem;
    mode: 'full' | 'minimum';
    stats: ReturnType<typeof computeHabitStats>;
  }> = [];

  for (const habit of active) {
    const mode = getHabitDayMode(habit, todayKey);
    const stats = computeHabitStats(habit, now);
    if (mode === 'full' || mode === 'minimum') {
      done.push({ habit, mode, stats });
    } else {
      pending.push({ habit, stats, alert: getHabitMissedAlert(habit, now) });
    }
  }

  return { window, todayKey, pending, done };
}

export type ContextualHabits = ReturnType<typeof buildContextualHabits>;

export interface HomeKpisInput {
  summary: HomeSummary;
  budget: number | null;
  fmt: (amount: number) => string;
  routines: WorkoutRoutine[];
  sessions: WorkoutSession[];
  studies: StudyItem[];
  studyCourses: StudyCourse[];
  studyCheckpoints: StudyCheckpoint[];
  studySessions: StudySession[];
  projects: PersonalProject[];
  savingsGoals: SavingsGoal[];
  meals: HealthMeal[];
  logs: HealthLog[];
  records: HealthRecord[];
  calendarEvents: CalendarEventItem[];
}

export function buildHomeKpis({
  summary,
  budget,
  fmt,
  routines,
  sessions,
  studies,
  studyCourses,
  studyCheckpoints,
  studySessions,
  projects,
  savingsGoals,
  meals,
  logs,
  records,
  calendarEvents,
}: HomeKpisInput): Record<HomeModuleId, ModuleKpi | null> {
  const flowTotal = summary.monthlyIncome + summary.monthlyExpenses;
  const incomeRatio = flowTotal > 0 ? summary.monthlyIncome / flowTotal : 0.5;

  const budgetProgress =
    budget && budget > 0
      ? {
          ratio: summary.boughtTotal / budget,
          tone: (
            summary.boughtTotal / budget >= 1
              ? 'danger'
              : summary.boughtTotal / budget >= 0.85
                ? 'medium'
                : 'accent'
          ) as 'accent' | 'medium' | 'danger',
        }
      : undefined;

  const latestTxPreview: ModuleKpi['hoverPreview'] = summary.latestTx
    ? {
        label: 'Último movimiento',
        value: [
          summary.latestTx.notes || summary.latestTx.category || 'Movimiento',
          `${summary.latestTx.type === 'ingreso' ? '+' : '-'}${fmt(summary.latestTxAmount)}`,
          new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: 'short' }).format(
            new Date(summary.latestTx.date),
          ),
        ].join(' · '),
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

  const todayIso = toIsoDateLocal(new Date());
  const openEvents = calendarEvents.filter((ev) => !ev.completed);
  const todayEventsCount = openEvents.filter((ev) => ev.date === todayIso).length;

  return {
    finanzas: {
      label: 'Saldo total',
      value: fmt(summary.totalBalance),
      danger: summary.totalBalance < 0,
      secondary: [],
      micro:
        summary.savingsGoalsCount > 0
          ? {
              label: 'Ahorro separado',
              value: `+${fmt(summary.savedTotal)} en ${summary.savingsGoalsCount} meta${
                summary.savingsGoalsCount === 1 ? '' : 's'
              }`,
              tone: 'low',
            }
          : undefined,
      flow: {
        incomeLabel: fmt(summary.monthlyIncome),
        expensesLabel: fmt(summary.monthlyExpenses),
        ratio: incomeRatio,
      },
      hoverPreview: latestTxPreview,
    },
    compras: {
      label: 'Pendientes',
      value: `${summary.pendingCount} ${
        summary.pendingCount === 1 ? 'artículo' : 'artículos'
      }`,
      secondary: [{ label: 'Valor estimado', value: fmt(summary.totalPendingValue) }],
      micro:
        summary.monthlyInstallments > 0
          ? {
              label: 'Cuotas del mes',
              value: fmt(summary.monthlyInstallments),
              tone: 'danger',
            }
          : undefined,
      progress: budgetProgress
        ? {
            ...budgetProgress,
            label: `Presupuesto: ${Math.round(budgetProgress.ratio * 100)}% de ${fmt(
              budget ?? 0,
            )}`,
          }
        : undefined,
      hoverPreview: nextPurchasePreview,
    },
    hogar: {
      label: 'Súper por reponer',
      value: `${summary.pantryNeededCount} ${
        summary.pantryNeededCount === 1 ? 'producto' : 'productos'
      }`,
      secondary: [{ label: 'Despensa', value: 'Lista y tickets' }],
    },
    notas: {
      label: 'Activas',
      value: `${summary.activeNotesCount} ${
        summary.activeNotesCount === 1 ? 'nota' : 'notas'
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
    agenda: {
      label: 'Hoy',
      value: `${todayEventsCount} ${todayEventsCount === 1 ? 'evento' : 'eventos'}`,
      secondary: [{ label: 'Pendientes', value: String(openEvents.length) }],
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
      if (studyCourses.length > 0) {
        const studyData = {
          tracks: [],
          courses: studyCourses,
          checkpoints: studyCheckpoints,
          sessions: studySessions,
        };
        const active = studyCourses.filter((course) => course.status === 'active').length;
        const monthMinutes = getMonthlyMinutes(studyData, currentMonthKey());
        const pendingCheckpoints = studyCheckpoints.filter(
          (checkpoint) => !checkpoint.completed,
        ).length;
        const avgProgress = getOverallAverageProgress(studyData);
        return {
          label: 'En curso',
          value: `${active} ${active === 1 ? 'curso' : 'cursos'}`,
          secondary: [
            { label: 'Horas del mes', value: formatStudyMinutes(monthMinutes) },
            {
              label: 'Checkpoints pend.',
              value: String(pendingCheckpoints),
              tone: pendingCheckpoints > 0 ? ('danger' as const) : undefined,
            },
          ],
          progress: { ratio: avgProgress / 100, tone: 'accent' as const },
        };
      }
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
      const activeProjects = projects.filter((project) => project.status === 'activa');
      const active = activeProjects.length;
      const pendingMilestones = activeProjects.reduce(
        (acc, project) =>
          acc + project.milestones.filter((milestone) => !milestone.done).length,
        0,
      );
      const avgProgress =
        active > 0
          ? Math.round(
              activeProjects.reduce(
                (acc, project) =>
                  acc + computeProjectProgress(project, savingsGoals).pct,
                0,
              ) / active,
            )
          : 0;
      const horizonCounts = { '2027': 0, '2028+': 0 };
      for (const project of activeProjects) {
        const horizon = getProjectHorizon(project);
        if (horizon === '2027' || horizon === '2028+') {
          horizonCounts[horizon] += 1;
        }
      }
      const horizonParts: string[] = [];
      if (horizonCounts['2027'] > 0) horizonParts.push(`2027: ${horizonCounts['2027']}`);
      if (horizonCounts['2028+'] > 0) horizonParts.push(`2028+: ${horizonCounts['2028+']}`);
      return {
        label: 'Activos',
        value: `${active} ${active === 1 ? 'proyecto' : 'proyectos'}`,
        secondary: [
          {
            label: 'Hitos pendientes',
            value: String(pendingMilestones),
            tone: pendingMilestones > 0 ? ('danger' as const) : undefined,
          },
          { label: 'Progreso promedio', value: `${avgProgress}%` },
        ],
        ...(horizonParts.length > 0
          ? {
              micro: {
                label: 'Horizontes',
                value: horizonParts.join(' · '),
              },
            }
          : {}),
        progress:
          active > 0
            ? {
                ratio: avgProgress / 100,
                tone: 'accent' as const,
                label: `Progreso promedio: ${avgProgress}%`,
              }
            : undefined,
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
}

export interface HomeModuleActivityInput {
  accounts: Account[];
  transactions: Transaction[];
  savingsGoals: SavingsGoal[];
  items: Item[];
  pantryItems: PantryItem[];
  notes: Note[];
  tasks: TaskItem[];
  habits: HabitItem[];
  routines: WorkoutRoutine[];
  sessions: WorkoutSession[];
  studies: StudyItem[];
  studyCourses: StudyCourse[];
  studySessions: StudySession[];
  projects: PersonalProject[];
  meals: HealthMeal[];
  logs: HealthLog[];
  records: HealthRecord[];
  calendarEvents: CalendarEventItem[];
}

export function buildHomeModuleActivity({
  accounts,
  transactions,
  savingsGoals,
  items,
  pantryItems,
  notes,
  tasks,
  habits,
  routines,
  sessions,
  studies,
  studyCourses,
  studySessions,
  projects,
  meals,
  logs,
  records,
  calendarEvents,
}: HomeModuleActivityInput): Record<HomeModuleId, boolean> {
  return {
    finanzas: accounts.length > 0 || transactions.length > 0 || savingsGoals.length > 0,
    compras: items.length > 0,
    hogar: pantryItems.length > 0,
    notas: notes.length > 0,
    tareas: tasks.length > 0,
    habitos: habits.length > 0,
    entrenamiento: routines.length > 0 || sessions.length > 0,
    estudios: studies.length > 0 || studyCourses.length > 0 || studySessions.length > 0,
    proyectos: projects.some((project) => project.status === 'activa'),
    salud: meals.length > 0 || logs.length > 0 || records.length > 0,
    agenda: calendarEvents.length > 0,
  };
}
