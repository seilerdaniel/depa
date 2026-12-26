import type {
  AccountType,
  CardAccentColor,
  CardSurfaceStyle,
  Currency,
  HealthMealType,
  HealthRecordKind,
  HealthRecordStatus,
  HomeCardConfig,
  HomeLayout,
  HomeModuleId,
  ItemFieldVisibility,
  NoteColorId,
  Prefs,
  Priority,
  ProjectCategory,
  ProjectPriority,
  ProjectProgressMode,
  ProjectStatus,
  SortMode,
  StartView,
  StatusFilter,
  StudyKind,
  StudyStatus,
  TransactionType,
  ViewMode,
} from './types';
import {
  DEFAULT_PROJECT_CATEGORIES,
  DEFAULT_PROJECT_CATEGORY_LABELS,
} from './projectCategories';

export const CATEGORY_MAX_LENGTH = 40;
export const SUBCATEGORY_MAX_LENGTH = 40;
export const NOTES_MAX_LENGTH = 500;
export const DEFAULT_USD_RATE = 1200;
export const MAX_PHOTO_SIDE = 1280;
export const MAX_PHOTO_DATA_LENGTH = 2_000_000;
export const PHOTO_QUALITIES: readonly number[] = [0.85, 0.72, 0.55];
export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

export const STORAGE_KEYS = {
  STATE: 'depa.state.v1',
  PREFS: 'depa.prefs.v1',
  THEME: 'depa.theme',
  LAST_BACKUP_AT: 'depa.lastBackupAt',
  ACCOUNT_FAVORITES: 'depa.accountFavorites.v1',
} as const;

export const PRIORITY: Record<Priority, { label: string; rank: number }> = {
  urgente: { label: 'Urgente', rank: 0 },
  alta: { label: 'Alta', rank: 1 },
  media: { label: 'Media', rank: 2 },
  baja: { label: 'Baja', rank: 3 },
};

export const PRIORITY_MAP: ReadonlyMap<Priority, { label: string; rank: number }> = new Map(
  (Object.keys(PRIORITY) as Priority[]).map((k) => [k, PRIORITY[k]]),
);

export const VALID_PRIORITIES: ReadonlySet<Priority> = new Set([
  'urgente',
  'alta',
  'media',
  'baja',
]);

export const PRIORITY_LIST: readonly { id: Priority; label: string; rank: number }[] = [
  { id: 'urgente', label: 'Urgente', rank: 0 },
  { id: 'alta', label: 'Alta', rank: 1 },
  { id: 'media', label: 'Media', rank: 2 },
  { id: 'baja', label: 'Baja', rank: 3 },
];

export const PRIORITIES = PRIORITY_LIST;

export const ACCOUNT_TYPES: ReadonlySet<AccountType> = new Set([
  'efectivo',
  'banco',
  'billetera',
  'tarjeta',
]);

export const TRANSACTION_TYPES: ReadonlySet<TransactionType> = new Set([
  'ingreso',
  'gasto',
  'transferencia',
]);

export const CURRENCIES: ReadonlySet<Currency> = new Set(['ARS', 'USD']);

export const CURRENCY_OPTIONS: readonly { id: Currency; label: string; symbol: string }[] = [
  { id: 'ARS', label: 'Peso argentino', symbol: '$' },
  { id: 'USD', label: 'Dólar estadounidense', symbol: 'US$' },
];

export const STATUS_FILTERS: ReadonlySet<StatusFilter> = new Set([
  'todos',
  'pendientes',
  'comprados',
]);

export const SORT_MODES: ReadonlySet<SortMode> = new Set([
  'prioridad',
  'precio-desc',
  'precio-asc',
  'nombre',
  'manual',
]);

export const VIEW_MODES: ReadonlySet<ViewMode> = new Set(['grid', 'table', 'list']);

export const ACCOUNT_SORT_MODES: ReadonlySet<string> = new Set([
  'manual',
  'balance-desc',
  'balance-asc',
  'name',
  'type',
]);

export const ACCOUNT_SORT_OPTIONS: readonly { id: string; label: string }[] = [
  { id: 'manual', label: 'Orden manual' },
  { id: 'balance-desc', label: 'Mayor saldo' },
  { id: 'balance-asc', label: 'Menor saldo' },
  { id: 'name', label: 'Nombre (A-Z)' },
  { id: 'type', label: 'Tipo de cuenta' },
];

export const HOME_LAYOUTS: ReadonlySet<HomeLayout> = new Set(['cards-lg', 'cards-sm', 'list']);

export const TAB_ORDER: readonly string[] = [
  'dashboard',
  'all',
  'pending',
  'bought',
  'wishlist',
];

export const START_VIEWS: ReadonlySet<StartView> = new Set(['home', 'list', 'finance']);

export const START_VIEW_OPTIONS: readonly { id: StartView; label: string; hint: string }[] = [
  { id: 'home', label: 'Inicio', hint: 'Panel general de módulos' },
  { id: 'list', label: 'Mis Compras', hint: 'Lista de artículos del depa' },
  { id: 'finance', label: 'Mis Finanzas', hint: 'Cuentas y movimientos' },
];

export const HOME_LAYOUT_OPTIONS: readonly { id: HomeLayout; label: string; hint: string }[] = [
  { id: 'cards-lg', label: 'Tarjetas grandes', hint: 'Vista espaciosa con detalle' },
  { id: 'cards-sm', label: 'Tarjetas compactas', hint: 'Más módulos visibles a la vez' },
  { id: 'list', label: 'Lista compacta', hint: 'Lectura rápida en filas' },
];

export const CARD_COLORS: ReadonlySet<CardAccentColor> = new Set([
  'accent',
  'high',
  'medium',
  'low',
  'urgent',
  'neutral',
  'indigo',
  'emerald',
  'amber',
  'rose',
  'sky',
  'violet',
  'slate',
]);

export const CARD_COLOR_OPTIONS: readonly { id: CardAccentColor; label: string }[] = [
  { id: 'accent', label: 'Esmeralda' },
  { id: 'high', label: 'Ámbar' },
  { id: 'medium', label: 'Cielo' },
  { id: 'low', label: 'Menta' },
  { id: 'urgent', label: 'Coral' },
  { id: 'neutral', label: 'Neutro' },
  { id: 'indigo', label: 'Índigo' },
  { id: 'emerald', label: 'Esmeralda' },
  { id: 'amber', label: 'Ámbar' },
  { id: 'rose', label: 'Coral' },
  { id: 'sky', label: 'Cielo' },
  { id: 'violet', label: 'Violeta' },
  { id: 'slate', label: 'Neutro' },
];

export const CARD_SURFACES: ReadonlySet<CardSurfaceStyle> = new Set([
  'default',
  'tinted',
  'outlined',
  'elevated',
]);

export const CARD_SURFACE_OPTIONS: readonly { id: CardSurfaceStyle; label: string }[] = [
  { id: 'default', label: 'Estándar' },
  { id: 'tinted', label: 'Con tinte' },
  { id: 'outlined', label: 'Borde marcado' },
  { id: 'elevated', label: 'Elevada' },
];

export const HOME_ICONS: ReadonlySet<string> = new Set([
  'home',
  'finance',
  'store',
  'notes',
  'calendar',
  'check',
  'activity',
  'grid',
  'settings',
  'sparkles',
  'list',
  'globe',
  'chart',
  'user',
]);

export const HOME_ICON_NAMES: readonly string[] = Array.from(HOME_ICONS);

export const NOTE_COLOR_IDS: readonly NoteColorId[] = [
  'default',
  'mint',
  'amber',
  'coral',
  'sky',
  'lavender',
];

export interface NoteColorMeta {
  label: string;
  bg: string;
  border: string;
  surface: string;
  dot: string;
}

const NOTE_COLOR_ENTRIES: Record<NoteColorId, NoteColorMeta> = {
  default: {
    label: 'Clásica',
    bg: 'bg-surface',
    border: 'border-line',
    surface: 'bg-surface border-line',
    dot: 'bg-surface-3 border border-line-strong',
  },
  mint: {
    label: 'Menta',
    bg: 'bg-low-soft/40',
    border: 'border-low/30',
    surface: 'bg-low-soft/40 border-low/30',
    dot: 'bg-low',
  },
  amber: {
    label: 'Ámbar',
    bg: 'bg-medium-soft/40',
    border: 'border-medium/30',
    surface: 'bg-medium-soft/40 border-medium/30',
    dot: 'bg-medium',
  },
  coral: {
    label: 'Coral',
    bg: 'bg-urgent-soft/40',
    border: 'border-urgent/30',
    surface: 'bg-urgent-soft/40 border-urgent/30',
    dot: 'bg-urgent',
  },
  sky: {
    label: 'Cielo',
    bg: 'bg-accent-soft/35',
    border: 'border-accent/30',
    surface: 'bg-accent-soft/35 border-accent/30',
    dot: 'bg-accent',
  },
  lavender: {
    label: 'Lavanda',
    bg: 'bg-surface-2',
    border: 'border-line-strong',
    surface: 'bg-surface-2 border-line-strong',
    dot: 'bg-high',
  },
};

export const NOTE_COLOR: ReadonlyMap<NoteColorId, NoteColorMeta> = new Map(
  NOTE_COLOR_IDS.map((id) => [id, NOTE_COLOR_ENTRIES[id]]),
);

export const NOTE_COLORS: readonly (NoteColorMeta & { id: NoteColorId })[] = NOTE_COLOR_IDS.map(
  (id) => ({
    id,
    ...NOTE_COLOR_ENTRIES[id],
  }),
);

export const ITEM_FIELD_OPTIONS: readonly {
  key: keyof ItemFieldVisibility;
  label: string;
  hint: string;
}[] = [
  { key: 'subcategory', label: 'Subcategoría', hint: 'Clasificación secundaria' },
  { key: 'priority', label: 'Prioridad', hint: 'Urgente, alta, media o baja' },
  { key: 'purchaseMonth', label: 'Mes de compra', hint: 'Mes estimado o realizado' },
  { key: 'installments', label: 'Cuotas', hint: 'Plan de pagos y monto mensual' },
  { key: 'quantity', label: 'Cantidad', hint: 'Unidades del artículo' },
  { key: 'shippingCost', label: 'Envío', hint: 'Costo de envío estimado' },
  { key: 'purchaseUrl', label: 'Enlace de compra', hint: 'URL del producto' },
  { key: 'store', label: 'Tienda y ubicación', hint: 'Comercio o sucursal' },
  { key: 'specs', label: 'Marca, modelo, color y medidas', hint: 'Ficha técnica del ítem' },
  { key: 'warranty', label: 'Garantía', hint: 'Cobertura o plazo' },
  { key: 'orderNumber', label: 'Número de orden', hint: 'Referencia de compra' },
  { key: 'notes', label: 'Notas', hint: 'Observaciones adicionales' },
  { key: 'photo', label: 'Foto', hint: 'Imagen del artículo' },
];

export interface HomeModuleMeta {
  id: HomeModuleId;
  title: string;
  description: string;
  status: 'active' | 'soon';
  defaultVisible: boolean;
  defaultIcon: string;
  defaultColor: CardAccentColor;
  defaultSurface: CardSurfaceStyle;
}

export const HOME_MODULES: readonly HomeModuleMeta[] = [
  {
    id: 'finanzas',
    title: 'Mis Finanzas',
    description: 'Cuentas, saldos, ingresos, gastos y metas de ahorro.',
    status: 'active',
    defaultVisible: true,
    defaultIcon: 'finance',
    defaultColor: 'accent',
    defaultSurface: 'default',
  },
  {
    id: 'compras',
    title: 'Mis Compras',
    description: 'Artículos del departamento, prioridades, cuotas y comparador.',
    status: 'active',
    defaultVisible: true,
    defaultIcon: 'store',
    defaultColor: 'low',
    defaultSurface: 'default',
  },
  {
    id: 'hogar',
    title: 'Mi Hogar',
    description: 'Lista de súper, despensa, ahorro en ofertas y control saludable.',
    status: 'active',
    defaultVisible: true,
    defaultIcon: 'home',
    defaultColor: 'high',
    defaultSurface: 'default',
  },
  {
    id: 'notas',
    title: 'Mis Notas',
    description: 'Notas rápidas, checklists y recordatorios fijados.',
    status: 'active',
    defaultVisible: true,
    defaultIcon: 'notes',
    defaultColor: 'medium',
    defaultSurface: 'default',
  },
  {
    id: 'tareas',
    title: 'Mis Tareas',
    description: 'Pendientes diarios, vencimientos y subtareas.',
    status: 'active',
    defaultVisible: true,
    defaultIcon: 'check',
    defaultColor: 'low',
    defaultSurface: 'default',
  },
  {
    id: 'habitos',
    title: 'Mis Hábitos',
    description: 'Rutinas diarias o semanales, rachas y mapa de constancia.',
    status: 'active',
    defaultVisible: true,
    defaultIcon: 'calendar',
    defaultColor: 'urgent',
    defaultSurface: 'default',
  },
  {
    id: 'entrenamiento',
    title: 'Mi Entrenamiento',
    description: 'Rutinas, sesiones, series, cargas y constancia física.',
    status: 'active',
    defaultVisible: false,
    defaultIcon: 'activity',
    defaultColor: 'low',
    defaultSurface: 'default',
  },
  {
    id: 'estudios',
    title: 'Mis Estudios',
    description: 'Cursos online, rutas de aprendizaje, checkpoints y sesiones.',
    status: 'active',
    defaultVisible: true,
    defaultIcon: 'list',
    defaultColor: 'medium',
    defaultSurface: 'default',
  },
  {
    id: 'proyectos',
    title: 'Mis Proyectos Personales',
    description: 'Metas personales 2027, progreso, hitos y seguimiento.',
    status: 'active',
    defaultVisible: true,
    defaultIcon: 'grid',
    defaultColor: 'accent',
    defaultSurface: 'default',
  },
  {
    id: 'salud',
    title: 'Salud y Bienestar',
    description: 'Alimentación, agua, sueño, energía, turnos médicos y suplementos.',
    status: 'active',
    defaultVisible: true,
    defaultIcon: 'chart',
    defaultColor: 'low',
    defaultSurface: 'default',
  },
  {
    id: 'agenda',
    title: 'Calendario / Agenda',
    description: 'Eventos propios, agenda mensual/semanal y fechas clave de DEPA.',
    status: 'active',
    defaultVisible: true,
    defaultIcon: 'calendar',
    defaultColor: 'medium',
    defaultSurface: 'default',
  },
];

export const STUDY_KINDS: readonly StudyKind[] = ['course', 'university', 'note'];

export const STUDY_STATUSES: readonly StudyStatus[] = [
  'pendiente',
  'en_curso',
  'completado',
  'pausado',
];

export const STUDY_KIND_LABELS: Record<StudyKind, string> = {
  course: 'Cursos online',
  university: 'Universidad',
  note: 'Apuntes',
};

export const STUDY_STATUS_LABELS: Record<StudyStatus, string> = {
  pendiente: 'Pendiente',
  en_curso: 'En curso',
  completado: 'Completado',
  pausado: 'Pausado',
};

export const PROJECT_STATUSES: readonly ProjectStatus[] = [
  'activa',
  'pausada',
  'completada',
];

export const PROJECT_CATEGORIES: readonly ProjectCategory[] = DEFAULT_PROJECT_CATEGORIES;

export const PROJECT_PROGRESS_MODES: readonly ProjectProgressMode[] = [
  'manual',
  'milestones',
  'linked_savings',
];

export const PROJECT_PRIORITIES: readonly ProjectPriority[] = ['alta', 'media', 'baja'];

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  activa: 'Activa',
  pausada: 'Pausada',
  completada: 'Completada',
};

export const PROJECT_CATEGORY_LABELS: Record<ProjectCategory, string> =
  DEFAULT_PROJECT_CATEGORY_LABELS;

export const PROJECT_PROGRESS_MODE_LABELS: Record<ProjectProgressMode, string> = {
  manual: 'Manual (porcentaje o valor)',
  milestones: 'Por hitos',
  linked_savings: 'Vinculado a meta de ahorro',
};

export const PROJECT_PRIORITY_LABELS: Record<ProjectPriority, string> = {
  alta: 'Alta',
  media: 'Media',
  baja: 'Baja',
};

export const HEALTH_MEAL_TYPES: readonly HealthMealType[] = [
  'desayuno',
  'almuerzo',
  'merienda',
  'cena',
  'snack',
];

export const HEALTH_MEAL_TYPE_LABELS: Record<HealthMealType, string> = {
  desayuno: 'Desayuno',
  almuerzo: 'Almuerzo',
  merienda: 'Merienda',
  cena: 'Cena',
  snack: 'Snack',
};

export const HEALTH_RECORD_KINDS: readonly HealthRecordKind[] = ['turno', 'control', 'medicacion'];

export const HEALTH_RECORD_KIND_LABELS: Record<HealthRecordKind, string> = {
  turno: 'Turno médico',
  control: 'Control',
  medicacion: 'Medicación / suplemento',
};

export const HEALTH_RECORD_STATUSES: readonly HealthRecordStatus[] = [
  'pendiente',
  'activo',
  'realizado',
  'cancelado',
];

export const HEALTH_RECORD_STATUS_LABELS: Record<HealthRecordStatus, string> = {
  pendiente: 'Pendiente',
  activo: 'Activo',
  realizado: 'Realizado',
  cancelado: 'Cancelado',
};

export const DEFAULT_ITEM_FIELDS: ItemFieldVisibility = {
  subcategory: true,
  priority: true,
  purchaseMonth: true,
  installments: true,
  quantity: true,
  shippingCost: true,
  purchaseUrl: true,
  store: true,
  specs: true,
  warranty: true,
  orderNumber: true,
  notes: true,
  photo: true,
};

export function createDefaultHomeCards(): Record<HomeModuleId, HomeCardConfig> {
  return HOME_MODULES.reduce((acc, mod) => {
    acc[mod.id] = {
      visible: mod.defaultVisible,
      color: mod.defaultColor,
      surface: mod.defaultSurface,
      icon: mod.defaultIcon,
    };
    return acc;
  }, {} as Record<HomeModuleId, HomeCardConfig>);
}

export const DEFAULT_PREFS: Prefs = {
  userName: '',
  budget: null,
  currency: 'ARS',
  usdRate: DEFAULT_USD_RATE,
  startView: 'home',
  homeLayout: 'cards-sm',
  homeCards: createDefaultHomeCards(),
  itemFields: { ...DEFAULT_ITEM_FIELDS },
  search: '',
  sort: 'prioridad',
  wishlistSort: 'prioridad',
  status: 'todos',
  viewMode: 'grid',
  accountSort: 'manual',
  category: '',
};

export const DEFAULT_CATEGORIES: readonly string[] = [
  'Cocina',
  'Living',
  'Dormitorio',
  'Electro',
  'Baño',
  'General',
];

export const BASE_ITEM_CATEGORIES: ReadonlySet<string> = new Set([
  ...DEFAULT_CATEGORIES,
  'Otros',
]);

export const isBaseItemCategory = (name: string) => BASE_ITEM_CATEGORIES.has(name);