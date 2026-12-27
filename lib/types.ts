export type Priority = 'urgente' | 'alta' | 'media' | 'baja';
export type StatusFilter = 'todos' | 'pendientes' | 'comprados';
export type SortMode = 'prioridad' | 'precio-desc' | 'precio-asc' | 'nombre' | 'manual';
export type AccountSortMode = 'manual' | 'balance-desc' | 'balance-asc' | 'type' | 'name';

export type View =
  | 'home'
  | 'list'
  | 'wishlist'
  | 'moodboard'
  | 'dashboard'
  | 'finance'
  | 'notes'
  | 'hogar'
  | 'tareas'
  | 'habitos'
  | 'agenda'
  | 'entrenamiento'
  | 'estudios'
  | 'proyectos'
  | 'salud'
  | 'nutrition'
  | 'history';

export type ViewMode = 'grid' | 'table' | 'list';
export type StartView = 'home' | 'list' | 'finance';
export type Currency = 'ARS' | 'USD';

export type AccountType = 'banco' | 'billetera' | 'efectivo' | 'tarjeta';
export type TransactionType = 'ingreso' | 'gasto' | 'transferencia';

export type HomeLayout = 'cards-sm' | 'cards-lg' | 'list';
export type HomeModuleId =
  | 'finanzas'
  | 'compras'
  | 'hogar'
  | 'notas'
  | 'tareas'
  | 'habitos'
  | 'entrenamiento'
  | 'estudios'
  | 'proyectos'
  | 'salud'
  | 'agenda';

export type CardAccentColor =
  | 'accent'
  | 'high'
  | 'medium'
  | 'low'
  | 'urgent'
  | 'neutral'
  | 'indigo'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'sky'
  | 'violet'
  | 'slate';

export type CardSurfaceStyle =
  | 'default'
  | 'bordered'
  | 'tinted'
  | 'outlined'
  | 'elevated'
  | 'minimal';

export type NoteColorId = 'default' | 'mint' | 'amber' | 'coral' | 'sky' | 'lavender';

export type RecurringFrequency = 'mensual' | 'semanal' | 'bimestral' | 'anual';
export type RecurringExpenseState = 'paid' | 'overdue' | 'due-soon' | 'upcoming' | 'paused';

export type TaskDueGroup = 'overdue' | 'today' | 'upcoming' | 'none' | 'nodate';

export interface TaskSubtask {
  id: string;
  title: string;
  done: boolean;
}

export interface TaskList {
  id: string;
  name: string;
  color: CardAccentColor;
  createdAt: number;
}

export interface TaskItem {
  id: string;
  listId: string;
  title: string;
  notes: string;
  completed: boolean;
  completedAt: number | null;
  important: boolean;
  dueDate: string | null;
  subtasks: TaskSubtask[];
  createdAt: number;
  updatedAt: number;
}

export type GroceryAisle =
  | 'frutas_verduras'
  | 'frescos'
  | 'lacteos'
  | 'almacen'
  | 'bebidas'
  | 'congelados'
  | 'limpieza'
  | 'perfumeria'
  | 'otros';

export type GroceryUnit = 'un' | 'kg' | 'g' | 'l' | 'ml' | 'pack';
export type HealthProfile = 'saludable' | 'basico' | 'antojo';
export type PurchaseDealType = 'normal' | 'oferta' | 'mayorista';
export type PantryStockStatus = 'en_stock' | 'falta' | 'en_carrito';

export interface PantryItem {
  id: string;
  name: string;
  aisle: GroceryAisle;
  status: PantryStockStatus;
  quantity: number;
  minStock: number;
  unit: GroceryUnit;
  netContent: number | null;
  healthProfile: HealthProfile;
  dealType: PurchaseDealType;
  regularPrice: number;
  unitPrice: number;
  lastPaidPrice: number | null;
  bestPrice: number | null;
  bestPriceStore: string;
  preferredStore: string;
  notes: string;
  updatedAt: number;
  createdAt: number;
}

export interface GroceryReceiptItem {
  pantryItemId: string | null;
  name: string;
  aisle: GroceryAisle;
  quantity: number;
  unit: GroceryUnit;
  healthProfile: HealthProfile;
  dealType: PurchaseDealType;
  regularPrice: number;
  paidPrice: number;
}

export interface GroceryReceipt {
  id: string;
  store: string;
  date: number;
  accountId: string | null;
  transactionId: string | null;
  subtotalRegular: number;
  subtotalAfterItemDeals: number;
  extraDiscount: number;
  totalPaid: number;
  totalSaved: number;
  healthySpend: number;
  basicSpend: number;
  treatSpend: number;
  items: GroceryReceiptItem[];
  notes: string;
  createdAt: number;
}

export interface Dimensions {
  height: number | null;
  width: number | null;
  depth: number | null;
  unit?: 'cm' | 'm';
}

export interface Installments {
  count: number;
  amount: number;
  startMonth?: string | null;
}

export interface ItemOption {
  id: string;
  label: string;
  brand: string;
  model: string;
  storeName: string;
  storeLocation: string;
  price: number;
  installments: Installments | null;
  purchaseUrl: string;
  rating: number;
  badge: string;
  pros: string;
  cons: string;
  createdAt: number;
}

export interface Item {
  id: string;
  name: string;
  price: number;
  category: string;
  subcategory?: string;
  priority: Priority;
  store?: string;
  storeName?: string;
  storeLocation?: string;
  url?: string;
  purchaseUrl: string;
  purchaseMonth?: string | null;
  quantity: number;
  shippingCost: number;
  brand?: string;
  model?: string;
  color?: string;
  warranty?: number | string | null;
  currency?: Currency;
  notes: string;
  image?: string;
  imageUrl?: string | null;
  imageData?: string | null;
  bought: boolean;
  wishlist: boolean;
  installments: Installments | null;
  dimensions: Dimensions | null;
  orderNumber: string;
  options: ItemOption[];
  selectedOptionId: string | null;
  createdAt: number;
  person?: string;
  environment?: string;
}

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  balance: number;
  currency?: Currency;
  color?: string;
  closingDay?: number | null;
  dueDay?: number | null;
  favorite?: boolean;
  createdAt: number;
}

export interface Transaction {
  id: string;
  accountId: string;
  destinationAccountId?: string | null;
  destinationAmount?: number | null;
  exchangeRate?: number | null;
  toAccountId?: string;
  type: TransactionType;
  amount: number;
  date: number;
  category: string;
  notes: string;
  linkedItemId?: string | null;
  recurringExpenseId?: string | null;
  createdAt?: number;
}

export interface SavingsGoal {
  id: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  currency: Currency;
  notes: string;
  color?: string;
  deadline?: string | null;
  createdAt: number;
}

export interface Debt {
  id: string;
  name?: string;
  title: string;
  creditor: string;
  totalAmount: number;
  paidAmount: number;
  remainingAmount?: number;
  currency: Currency;
  dueDate?: string | null;
  priority: Priority;
  notes: string;
  createdAt: number;
}

export interface RecurringExpense {
  id: string;
  name: string;
  category: string;
  amount: number;
  currency?: Currency;
  taxPercent?: number;
  dueDay: number;
  frequency: RecurringFrequency;
  accountId?: string | null;
  active: boolean;
  lastPaidMonth?: string | null;
  lastPaidAt?: string | number | null;
  notes: string;
  createdAt: number;
}

export interface RecurringExpenseStatus {
  appliesThisMonth: boolean;
  isPaidThisMonth: boolean;
  dueDateThisMonth: Date;
  daysUntilDue: number;
  state: RecurringExpenseState;
}

export interface CreditCardStatement {
  hasSchedule?: boolean;
  statementToPay: number;
  nextClosingDate: Date | null;
  nextDueDate: Date | null;
  daysToClosing: number | null;
  daysToDue: number | null;
  currentCycleSpend: number;
}

export interface CashflowMonth {
  key: string;
  label: string;
  estimatedIncome: number;
  activeInstallments: number;
  plannedPurchases: number;
  recurringTotal: number;
  subscriptionsTotal: number;
  debtOutflow: number;
  totalOutflow: number;
  netCashflow: number;
  projectedLiquidity: number;
}

export interface CashflowForecastResult {
  startingLiquidity: number;
  defaultMonthlyIncome: number;
  months: CashflowMonth[];
  hasNegativeMonth: boolean;
  firstNegativeMonth: CashflowMonth | null;
}

export interface NoteChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface Note {
  id: string;
  title: string;
  content: string;
  checklist: NoteChecklistItem[];
  isChecklist: boolean;
  color: NoteColorId;
  pinned: boolean;
  archived: boolean;
  tags: string[];
  createdAt: number;
  updatedAt: number;
}

export interface HomeCardConfig {
  visible: boolean;
  icon: string;
  color: CardAccentColor;
  surface: CardSurfaceStyle;
}

export interface ItemFieldVisibility {
  subcategory: boolean;
  priority: boolean;
  purchaseMonth: boolean;
  installments: boolean;
  quantity: boolean;
  shippingCost: boolean;
  purchaseUrl: boolean;
  store: boolean;
  specs: boolean;
  warranty: boolean;
  orderNumber: boolean;
  notes: boolean;
  photo: boolean;
}

export interface CategoryMutationResult {
  ok: boolean;
  error?: string;
  category?: string;
  movedItems?: number;
}

export interface Prefs {
  sort?: SortMode;
  category?: string;
  subcategory?: string;
  status?: StatusFilter;
  search?: string;
  budget: number | null;
  userName?: string;
  currency?: Currency;
  wishlistSort?: SortMode;
  wishlistCategory?: string;
  wishlistSubcategory?: string;
  viewMode?: ViewMode;
  accountSort?: AccountSortMode | string;
  usdRate?: number | null;
  homeLayout: HomeLayout;
  homeCards: Record<HomeModuleId, HomeCardConfig>;
  startView: StartView;
  itemFields: ItemFieldVisibility;
}

export type HabitFrequencyMode = 'daily' | 'weekly_days' | 'weekly_target';
export type HabitWindowOfDay = 'morning' | 'afternoon' | 'evening' | 'anytime';
export type HabitCompletionMode = 'full' | 'minimum' | 'skipped';
export type HabitSkipReason = 'time' | 'fatigue' | 'friction' | 'priority' | 'other';

export interface HabitCompletionEntry {
  mode: HabitCompletionMode;
  skipReason?: HabitSkipReason;
  updatedAt?: number;
}

export interface HabitItem {
  id: string;
  name: string;
  description: string;
  color: CardAccentColor;
  frequencyMode: HabitFrequencyMode;
  daysOfWeek: number[];
  weeklyTarget: number;
  completedDates: string[];
  completionLog?: Record<string, HabitCompletionEntry>;
  minTarget?: number;
  minUnit?: string;
  windowOfDay?: HabitWindowOfDay;
  anchorHint?: string;
  pausedUntil?: string;
  pausedFrom?: string;
  transitionNote?: string;
  archived: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface HabitStats {
  completedToday?: boolean;
  completionModeToday?: HabitCompletionMode | null;
  skipReasonToday?: HabitSkipReason | null;
  currentStreak: number;
  bestStreak: number;
  last14Rate: number;
  last30Rate: number;
  floorRate14: number;
  floorRate30: number;
  minimumCount14: number;
  minimumCount30: number;
  missedDays: number;
  paused: boolean;
  weeklyProgress?: { done: number; target: number };
}

export type StudyKind = 'course' | 'university' | 'note';
export type StudyStatus = 'pendiente' | 'en_curso' | 'completado' | 'pausado';

export interface StudyItem {
  id: string;
  kind: StudyKind;
  title: string;
  description: string;
  status: StudyStatus;
  platform: string;
  instructor: string;
  url: string;
  progress: number;
  institution: string;
  period: string;
  grade: number | null;
  content: string;
  tags: string[];
  createdAt: number;
  updatedAt: number;
}

export type StudyTrackStatus = 'active' | 'paused' | 'completed' | 'pending';

export interface StudyTrack {
  id: string;
  title: string;
  description?: string;
  status: StudyTrackStatus;
  targetDate?: string;
}

export type StudyCourseProvider = 'codigofacilito' | 'lectura' | 'musica' | 'otro';
export type StudyCourseModality = 'live_max' | 'recorded' | 'practice';
export type StudyCourseStatus = 'active' | 'paused' | 'completed' | 'pending';

export interface StudyCourse {
  id: string;
  trackId?: string;
  title: string;
  provider: StudyCourseProvider;
  modality: StudyCourseModality;
  status: StudyCourseStatus;
  scheduleHint?: string;
  manualProgress?: number;
  updatedAt: number;
}

export interface StudyCheckpoint {
  id: string;
  courseId: string;
  title: string;
  order: number;
  completed: boolean;
  completedAt?: number;
  linkedTaskId?: string;
}

export interface StudySession {
  id: string;
  courseId: string;
  checkpointId?: string;
  date: string;
  minutes: number;
  summary: string;
  nextStep?: string;
  linkedNoteId?: string;
}

export interface StudyCoursesData {
  tracks: StudyTrack[];
  courses: StudyCourse[];
  checkpoints: StudyCheckpoint[];
  sessions: StudySession[];
}

/** Las categorías base usan slugs; las personalizadas usan su nombre visible. */
export type ProjectCategory = string;

export type ProjectStatus = 'activa' | 'pausada' | 'completada';

export type ProjectProgressMode = 'manual' | 'milestones' | 'linked_savings';

export type ProjectPriority = 'alta' | 'media' | 'baja';

export interface ProjectMilestone {
  id: string;
  title: string;
  done: boolean;
  dueDate?: string;
}

export interface PersonalProject {
  id: string;
  title: string;
  description: string;
  category: ProjectCategory;
  status: ProjectStatus;
  targetDate?: string;
  progressMode: ProjectProgressMode;
  progressPct?: number;
  currentValue?: number;
  targetValue?: number;
  unit?: string;
  linkedSavingsGoalId?: string;
  milestones: ProjectMilestone[];
  notes: string;
  createdAt: number;
  updatedAt: number;
  /** Campos heredados del módulo técnico anterior; se conservan por compatibilidad. */
  priority?: ProjectPriority;
  stack?: string[];
  localPath?: string;
  repoUrl?: string;
  liveUrl?: string;
  nextAction?: string;
}

export type HealthMealType = 'desayuno' | 'almuerzo' | 'merienda' | 'cena' | 'snack';

export interface HealthMeal {
  id: string;
  title: string;
  mealType: HealthMealType;
  isFavoriteRecipe: boolean;
  isHealthy: boolean;
  ingredients: string[];
  prepMinutes: number;
  date: string;
  notes: string;
  createdAt: number;
}

export interface HealthLog {
  id: string;
  date: string;
  waterGlasses: number;
  sleepHours: number;
  energyLevel: number;
  weightKg: number | null;
  notes: string;
  createdAt: number;
}

export type HealthRecordKind = 'turno' | 'control' | 'medicacion';
export type HealthRecordStatus = 'pendiente' | 'activo' | 'realizado' | 'cancelado';

export interface HealthRecord {
  id: string;
  kind: HealthRecordKind;
  title: string;
  specialtyOrSchedule: string;
  date: string;
  status: HealthRecordStatus;
  notes: string;
  createdAt: number;
}

export type WorkoutFocus = 'fuerza' | 'movilidad' | 'cardio' | 'full_body';
export type EffortLevel = 'suave' | 'moderado' | 'intenso';

export interface ExerciseSetLog {
  id: string;
  reps?: number;
  seconds?: number;
  weightKg?: number;
  completed: boolean;
}

export interface WorkoutExerciseLog {
  id: string;
  name: string;
  muscleGroup: string;
  notes: string;
  sets: ExerciseSetLog[];
}

export interface WorkoutRoutineTemplateExercise {
  id: string;
  name: string;
  muscleGroup: string;
  targetSets: number;
  targetRepsOrTime: string;
  notes: string;
}

export interface WorkoutRoutine {
  id: string;
  name: string;
  focus: WorkoutFocus;
  estimatedMinutes: number;
  equipment: string[];
  exercises: WorkoutRoutineTemplateExercise[];
  archived: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface WorkoutSession {
  id: string;
  routineId: string | null;
  title: string;
  date: string;
  durationMinutes: number;
  effort: EffortLevel;
  notes: string;
  exercises: WorkoutExerciseLog[];
  createdAt: number;
}

export type {
  CalendarEventCategory,
  CalendarEventDraft,
  CalendarEventItem,
  CalendarOverlayCandidate,
  CalendarOverlaySettings,
  CalendarOverlaySource,
  CalendarDisplayEntry,
  CalendarEditScope,
  CalendarRecurrence,
  CalendarRecurrenceEndType,
  CalendarRecurrenceFrequency,
  CalendarWeekday,
} from './calendarAgenda';

export type AgendaViewId = 'agenda';

export type {
  MealSlot,
  RecipeIngredient,
  RecipeItem,
  MealLogEntry,
  WeeklyMealPlanSlot,
  MissingIngredientItem,
} from './nutrition';

export type {
  DebtDirection,
  DebtStatus,
  DebtPayment,
  DebtItem,
  DebtCashflowMonth,
} from './debts';