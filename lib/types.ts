export type Priority = 'urgente' | 'alta' | 'media' | 'baja';
export type StatusFilter = 'todos' | 'pendientes' | 'comprados';
export type SortMode = 'prioridad' | 'precio-desc' | 'precio-asc' | 'nombre' | 'manual';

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
  | 'entrenamiento'
  | 'history'
  | 'settings';

export type ViewMode = 'grid' | 'table' | 'list';
export type StartView = 'home' | 'list' | 'finance';
export type Currency = 'ARS' | 'USD';
export type HomeLayout = 'cards-lg' | 'cards-sm' | 'list';
export type CardAccentColor = 'accent' | 'high' | 'medium' | 'low' | 'urgent' | 'neutral';
export type CardSurfaceStyle = 'default' | 'tinted' | 'outlined' | 'elevated';

export type HomeModuleId =
  | 'finanzas'
  | 'compras'
  | 'hogar'
  | 'notas'
  | 'tareas'
  | 'habitos'
  | 'entrenamiento';

export interface HomeCardConfig {
  visible: boolean;
  color: CardAccentColor;
  surface: CardSurfaceStyle;
  icon: string;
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

export interface Prefs {
  userName?: string;
  budget: number | null;
  currency?: Currency;
  usdRate?: number | null;
  startView: StartView;
  homeLayout: HomeLayout;
  homeCards: Record<HomeModuleId, HomeCardConfig>;
  itemFields: ItemFieldVisibility;
  search?: string;
  sort?: SortMode;
  wishlistSort?: SortMode;
  wishlistCategory?: string;
  subcategory?: string;
  wishlistSubcategory?: string;
  status?: StatusFilter;
  viewMode?: ViewMode;
  accountSort?: string;
  category?: string;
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
  purchaseUrl?: string;
  purchaseMonth?: string | null;
  quantity?: number;
  shippingCost?: number;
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
}

export type AccountType = 'efectivo' | 'banco' | 'billetera' | 'tarjeta';
export type TransactionType = 'ingreso' | 'gasto' | 'transferencia';
export type AccountSortMode = 'manual' | 'balance-desc' | 'balance-asc' | 'name' | 'type';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  balance: number;
  currency?: Currency;
  color?: string;
  closingDay?: number | null;
  dueDay?: number | null;
  createdAt: number;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  accountId: string;
  toAccountId?: string;
  destinationAccountId?: string | null;
  linkedItemId?: string | null;
  recurringExpenseId?: string | null;
  category: string;
  notes: string;
  date: number;
  createdAt: number;
}

export interface SavingsGoal {
  id: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  deadline?: string | null;
  color?: string;
  createdAt: number;
}

export type RecurringFrequency = 'mensual' | 'semanal' | 'bimestral' | 'anual';
export type RecurringExpenseState = 'paused' | 'paid' | 'overdue' | 'due-soon' | 'upcoming';

export interface RecurringExpense {
  id: string;
  name: string;
  amount: number;
  currency?: Currency;
  frequency: RecurringFrequency;
  dueDay: number;
  accountId?: string | null;
  category: string;
  active: boolean;
  lastPaidMonth?: string | null;
  lastPaidAt?: string | number | null;
  notes: string;
  createdAt: number;
  taxPercent?: number;
}

export interface RecurringExpenseStatus {
  appliesThisMonth: boolean;
  isPaidThisMonth: boolean;
  dueDateThisMonth: Date;
  daysUntilDue: number;
  state: RecurringExpenseState;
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

export interface CreditCardStatement {
  statementToPay: number;
  nextClosingDate: Date | null;
  nextDueDate: Date | null;
  daysToClosing: number | null;
  daysToDue: number | null;
  currentCycleSpend: number;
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
export type PantryStockStatus = 'en_stock' | 'falta' | 'en_carrito';
export type PurchaseDealType = 'normal' | 'oferta' | 'mayorista';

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

export type HabitFrequencyMode = 'daily' | 'weekly_days' | 'weekly_target';

export interface HabitItem {
  id: string;
  name: string;
  description: string;
  color: CardAccentColor;
  frequencyMode: HabitFrequencyMode;
  daysOfWeek: number[];
  weeklyTarget: number;
  completedDates: string[];
  archived: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface HabitStats {
  completedToday: boolean;
  currentStreak: number;
  bestStreak: number;
  last30Rate: number;
  weeklyProgress: {
    done: number;
    target: number;
  };
}

export type TaskDueGroup = 'overdue' | 'today' | 'upcoming' | 'nodate' | 'none';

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
  dueDate: string | null;
  completed: boolean;
  completedAt: number | null;
  important: boolean;
  subtasks: TaskSubtask[];
  createdAt: number;
  updatedAt: number;
}

export type NoteColorId = 'default' | 'mint' | 'amber' | 'coral' | 'sky' | 'lavender';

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

// ==========================================
// ENTRENAMIENTO EN CASA
// ==========================================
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