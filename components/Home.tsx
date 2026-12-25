'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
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
import { HOME_MODULES, DEFAULT_PREFS } from '@/lib/config';
import { loadNotes } from '@/lib/notesStorage';
import {
  CALENDAR_EVENTS_CHANGE_EVENT,
  loadCalendarEvents,
} from '@/lib/calendarAgenda';
import { parsePrice, readLastBackupAt } from '@/lib/utils';
import type {
  Account,
  CalendarEventItem,
  HealthLog,
  HealthMeal,
  HealthRecord,
  HabitItem,
  HomeModuleId,
  Item,
  Note,
  PantryItem,
  PersonalProject,
  Priority,
  SavingsGoal,
  StudyCheckpoint,
  StudyCourse,
  StudyItem,
  StudySession,
  TaskItem,
  Transaction,
  WorkoutRoutine,
  WorkoutSession,
} from '@/lib/types';
import {
  formatCurrencyValue,
  normalizeCardConfig,
  useSafeList,
  type HomeModuleView,
  type QuickActionKind,
} from './home/homeUi';
import {
  buildContextualHabits,
  buildHomeKpis,
  buildHomeModuleActivity,
  buildHomeSummary,
} from './home/homeMetrics';
import { HomeHeader } from './home/HomeHeader';
import { HomePulse } from './home/HomePulse';
import { HomeFocusRow } from './home/HomeFocusRow';
import { HomeDailySummary } from './home/HomeDailySummary';
import { HomeHabitsSection } from './home/HomeHabitsSection';
import { HomeAlertsRadar } from './home/HomeAlertsRadar';
import { HomeModuleGrid } from './home/HomeModuleGrid';
import { HomeFooter } from './home/HomeFooter';
import { QuickExpenseModal } from './home/QuickExpenseModal';
import { QuickPurchaseModal } from './home/QuickPurchaseModal';

export function Home() {
  const data = useData();
  const finance = useFinance();
  const tasksState = useTasks();
  const habitsState = useHabits();
  const groceryState = useGrocery();
  const studiesState = useStudies();
  const projectsState = useProjects();
  const healthState = useHealth();
  const prefsState = usePrefs();
  const ui = useUI();
  const toast = useToast();
  const workoutState = useWorkout();

  const accounts = useSafeList<Account>(finance?.accounts);
  const transactions = useSafeList<Transaction>(finance?.transactions);
  const savingsGoals = useSafeList<SavingsGoal>(finance?.savingsGoals);
  const addTransaction =
    typeof finance?.addTransaction === 'function' ? finance.addTransaction : undefined;

  const tasks = useSafeList<TaskItem>(tasksState?.tasks);
  const habits = useSafeList<HabitItem>(habitsState?.habits);
  const pantryItems = useSafeList<PantryItem>(groceryState?.pantryItems);
  const studies = useSafeList<StudyItem>(studiesState?.studies);
  const studyCourses = useSafeList<StudyCourse>(studiesState?.courses);
  const studyCheckpoints = useSafeList<StudyCheckpoint>(studiesState?.checkpoints);
  const studySessions = useSafeList<StudySession>(studiesState?.sessions);
  const projects = useSafeList<PersonalProject>(projectsState?.projects);
  const meals = useSafeList<HealthMeal>(healthState?.meals);
  const logs = useSafeList<HealthLog>(healthState?.logs);
  const records = useSafeList<HealthRecord>(healthState?.records);
  const routines = useSafeList<WorkoutRoutine>(workoutState?.routines);
  const sessions = useSafeList<WorkoutSession>(workoutState?.sessions);

  const items = useSafeList<Item>(data?.items);
  const categories = useSafeList<string>(data?.categories);
  const exportData = typeof data?.exportData === 'function' ? data.exportData : undefined;
  const addItem = typeof data?.addItem === 'function' ? data.addItem : undefined;

  const prefs = prefsState?.prefs ?? DEFAULT_PREFS;
  const homeLayout = prefs.homeLayout ?? 'cards-sm';

  const setView = useMemo(() => ui?.setView ?? (() => undefined), [ui?.setView]);
  const setSettingsOpen = useMemo(
    () => ui?.setSettingsOpen ?? (() => undefined),
    [ui?.setSettingsOpen],
  );
  const quickAction = ui?.quickAction ?? null;
  const clearQuickAction = useMemo(
    () => ui?.clearQuickAction ?? (() => undefined),
    [ui?.clearQuickAction],
  );
  const showToast = toast?.showToast ?? (() => undefined);

  const [notes, setNotes] = useState<Note[]>([]);
  const contextLastBackupAt =
    typeof data?.lastBackupAt === 'number' && data.lastBackupAt > 0 ? data.lastBackupAt : null;
  const [storedLastBackupAt] = useState<number | null>(() =>
    typeof window === 'undefined' ? null : readLastBackupAt(),
  );
  const lastBackupAt = contextLastBackupAt ?? storedLastBackupAt;

  // Estado de accesos rápidos
  const [quickModal, setQuickModal] = useState<QuickActionKind>(null);
  const [expenseAmount, setExpenseAmount] = useState('');
  const [expenseAccountId, setExpenseAccountId] = useState('');
  const [expenseCategory, setExpenseCategory] = useState('');
  const [expenseNote, setExpenseNote] = useState('');
  const [purchaseName, setPurchaseName] = useState('');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [purchaseCategory, setPurchaseCategory] = useState('');
  const [purchasePriority, setPurchasePriority] = useState<Priority>('media');

  useEffect(() => {
    let active = true;
    loadNotes().then((loaded) => {
      if (active) setNotes(loaded);
    });
    return () => {
      active = false;
    };
  }, []);

  const [calendarEvents, setCalendarEvents] = useState<CalendarEventItem[]>(() =>
    typeof window === 'undefined' ? [] : loadCalendarEvents(),
  );

  useEffect(() => {
    const syncCalendarEvents = () => setCalendarEvents(loadCalendarEvents());
    window.addEventListener(CALENDAR_EVENTS_CHANGE_EVENT, syncCalendarEvents);
    window.addEventListener('depa:restore-lifestyle-modules', syncCalendarEvents);
    window.addEventListener('storage', syncCalendarEvents);
    return () => {
      window.removeEventListener(CALENDAR_EVENTS_CHANGE_EVENT, syncCalendarEvents);
      window.removeEventListener('depa:restore-lifestyle-modules', syncCalendarEvents);
      window.removeEventListener('storage', syncCalendarEvents);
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
      accounts.find((a) => a?.type !== 'tarjeta')?.id ?? accounts[0]?.id ?? '';
    setExpenseAmount('');
    setExpenseAccountId(defaultAccount);
    setExpenseCategory(categories[0] ?? 'General');
    setExpenseNote('');
    setQuickModal('expense');
  }, [accounts, categories]);

  const openQuickPurchase = useCallback(() => {
    const firstCat =
      typeof categories?.[0] === 'string'
        ? categories[0]
        : (categories?.[0] as { name?: string } | undefined)?.name ?? 'General';
    setPurchaseName('');
    setPurchasePrice('');
    setPurchaseCategory(firstCat);
    setPurchasePriority('media');
    setQuickModal('purchase');
  }, [categories]);

  useEffect(() => {
    if (!quickAction) return;
    const timer = window.setTimeout(() => {
      if (quickAction === 'expense') openQuickExpense();
      else openQuickPurchase();
      clearQuickAction();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [quickAction, openQuickExpense, openQuickPurchase, clearQuickAction]);

  const handleSaveQuickExpense = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (accounts.length === 0) {
      showToast('Necesitás una cuenta para registrar el gasto');
      return;
    }
    if (typeof addTransaction !== 'function') {
      showToast('Las finanzas no están disponibles en este entorno');
      return;
    }

    const parsedAmount = parsePrice(expenseAmount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      showToast('Ingresá un monto válido mayor a 0');
      return;
    }

    const account =
      accounts.find((a) => a?.id === expenseAccountId) ??
      accounts.find((a) => a?.type !== 'tarjeta') ??
      accounts[0];
    if (!account) return;

    const displayCurrency = prefs.currency ?? 'ARS';
    const accountCurrency = account.currency ?? 'ARS';
    const saved = addTransaction(
      {
        type: 'gasto',
        amount: parsedAmount,
        accountId: account.id,
        category: expenseCategory.trim() || 'Gasto rápido',
        notes: expenseNote.trim() || 'Gasto rápido desde Inicio',
        date: Date.now(),
      },
      displayCurrency !== accountCurrency ? { currency: displayCurrency } : undefined,
    );

    if (!saved) {
      showToast('No pudimos registrar el gasto');
      return;
    }

    showToast('Gasto rápido registrado');
    setQuickModal(null);
  };

  const handleSaveQuickPurchase = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (typeof addItem !== 'function') {
      showToast('La lista de compras no está disponible en este entorno');
      return;
    }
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

    const saved = addItem({
      name: cleanName,
      price: Number.isFinite(parsedPrice) ? parsedPrice : 0,
      category: purchaseCategory.trim() || 'General',
      priority: purchasePriority,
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

    if (!saved) {
      showToast('No pudimos agregar el artículo');
      return;
    }

    showToast(`"${cleanName}" agregado a Compras`);
    setQuickModal(null);
  };

  const fmt = useMemo(
    () => (amount: number) =>
      formatCurrencyValue(amount, prefs.currency ?? 'ARS', prefs.usdRate),
    [prefs.currency, prefs.usdRate],
  );

  const summary = useMemo(
    () =>
      buildHomeSummary({
        accounts,
        transactions,
        savingsGoals,
        items,
        pantryItems,
        notes,
        tasks,
        habits,
        budget: prefs.budget,
        usdRate: prefs.usdRate,
        lastBackupAt,
        fmt,
        exportData,
        setSettingsOpen,
        setView,
      }),
    [
      accounts,
      transactions,
      savingsGoals,
      items,
      exportData,
      notes,
      pantryItems,
      tasks,
      habits,
      prefs.budget,
      prefs.usdRate,
      lastBackupAt,
      fmt,
      setSettingsOpen,
      setView,
    ],
  );

  const setHabitCompletion = habitsState?.setHabitCompletion;
  const clearHabitCompletion = habitsState?.clearHabitCompletion;

  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? 'Buenos días' : hour < 19 ? 'Buenas tardes' : 'Buenas noches';

  const contextualHabits = useMemo(
    () => buildContextualHabits(habits, hour),
    [habits, hour],
  );

  const kpis = useMemo(
    () =>
      buildHomeKpis({
        summary,
        budget: prefs.budget,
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
      }),
    [
      summary,
      prefs.budget,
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
    ],
  );

  const openModule = (id: HomeModuleId) => {
    if (id === 'finanzas') setView('finance');
    else if (id === 'compras') setView('list');
    else if (id === 'hogar') setView('hogar');
    else if (id === 'notas') setView('notes');
    else if (id === 'tareas') setView('tareas');
    else if (id === 'habitos') setView('habitos');
    else if (id === 'agenda') setView('agenda');
    else if (id === 'entrenamiento') setView('entrenamiento');
    else if (id === 'estudios') setView('estudios');
    else if (id === 'proyectos') setView('proyectos');
    else if (id === 'salud') setView('salud');
    else showToast('Módulo en desarrollo — disponible en próximas etapas');
  };

  const moduleActivity = useMemo(
    () =>
      buildHomeModuleActivity({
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
      }),
    [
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
    ],
  );

  const visibleModules: HomeModuleView[] = HOME_MODULES.filter(
    (module) => prefs.homeCards?.[module.id]?.visible ?? module.defaultVisible,
  ).map((module) => ({
    id: module.id,
    title: module.title,
    description: module.description,
    status: module.status,
    config: normalizeCardConfig(prefs.homeCards?.[module.id], module),
    kpi: kpis[module.id],
    hasActivity: moduleActivity[module.id],
    onOpen: () => openModule(module.id),
  }));

  const handleHabitComplete = (habit: HabitItem, mode: 'full' | 'minimum') => {
    setHabitCompletion?.(habit.id, contextualHabits.todayKey, mode);
    showToast(`${habit.name}: ${mode === 'full' ? 'cumplido' : 'mínimo viable'}`);
  };

  const handleHabitUndo = (habit: HabitItem) => {
    clearHabitCompletion?.(habit.id, contextualHabits.todayKey);
    showToast(`${habit.name}: marcado deshecho`);
  };

  return (
    <div className="mx-auto w-full max-w-5xl px-1 pt-6 pb-12">
      <HomeHeader greeting={greeting} userName={prefs.userName} />

      {summary.alerts.length > 0 && <HomeAlertsRadar alerts={summary.alerts} />}

      <HomePulse
        summary={summary}
        accountsCount={accounts.length}
        fmt={fmt}
        onOpenSavings={() => setView('finance')}
      />

      <HomeFocusRow
        onOpenExpense={openQuickExpense}
        onOpenPurchase={openQuickPurchase}
        onOpenAgenda={() => setView('agenda')}
        onOpenNutrition={() => setView('nutrition')}
      />

      <HomeDailySummary
        dueTodayOrOverdueCount={summary.dueTodayOrOverdueCount}
        habitsCompletedToday={summary.habitsCompletedToday}
        habitsTotal={summary.habitsTotal}
        pantryNeededCount={summary.pantryNeededCount}
        onOpenTasks={() => setView('tareas')}
        onOpenHabits={() => setView('habitos')}
        onOpenPantry={() => openModule('hogar')}
      />

      {(contextualHabits.pending.length > 0 || contextualHabits.done.length > 0) && (
        <HomeHabitsSection
          contextualHabits={contextualHabits}
          onComplete={handleHabitComplete}
          onUndo={handleHabitUndo}
          onView={() => setView('habitos')}
        />
      )}

      <HomeModuleGrid
        visibleModules={visibleModules}
        homeLayout={homeLayout}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <HomeFooter
        urgentPendingItem={summary.urgentPendingItem}
        fmt={fmt}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {quickModal === 'expense' && (
        <QuickExpenseModal
          accounts={accounts}
          categories={categories}
          amount={expenseAmount}
          accountId={expenseAccountId}
          category={expenseCategory}
          note={expenseNote}
          onAmountChange={setExpenseAmount}
          onAccountIdChange={setExpenseAccountId}
          onCategoryChange={setExpenseCategory}
          onNoteChange={setExpenseNote}
          onSubmit={handleSaveQuickExpense}
          onClose={() => setQuickModal(null)}
          onOpenFinance={() => {
            setQuickModal(null);
            setView('finance');
          }}
        />
      )}

      {quickModal === 'purchase' && (
        <QuickPurchaseModal
          categories={categories}
          name={purchaseName}
          price={purchasePrice}
          priority={purchasePriority}
          category={purchaseCategory}
          onNameChange={setPurchaseName}
          onPriceChange={setPurchasePrice}
          onPriorityChange={setPurchasePriority}
          onCategoryChange={setPurchaseCategory}
          onSubmit={handleSaveQuickPurchase}
          onClose={() => setQuickModal(null)}
        />
      )}
    </div>
  );
}
