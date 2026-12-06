import type {
  GroceryAisle,
  GroceryReceipt,
  GroceryReceiptItem,
  GroceryUnit,
  HealthProfile,
  PantryItem,
  PantryStockStatus,
  PurchaseDealType,
} from './types';
import { createId, normalizeLabel, roundMoney } from './utils';

// ==========================================
// CONSTANTES Y CATÁLOGOS DE SÚPER
// ==========================================

export const GROCERY_AISLES: readonly {
  id: GroceryAisle;
  label: string;
  defaultHealth: HealthProfile;
}[] = [
    { id: 'frutas_verduras', label: 'Frutas y Verduras', defaultHealth: 'saludable' },
    { id: 'frescos', label: 'Frescos y Carnes', defaultHealth: 'saludable' },
    { id: 'lacteos', label: 'Lácteos y Huevos', defaultHealth: 'basico' },
    { id: 'almacen', label: 'Almacén', defaultHealth: 'basico' },
    { id: 'bebidas', label: 'Bebidas', defaultHealth: 'basico' },
    { id: 'congelados', label: 'Congelados', defaultHealth: 'basico' },
    { id: 'limpieza', label: 'Limpieza', defaultHealth: 'basico' },
    { id: 'perfumeria', label: 'Perfumería e Higiene', defaultHealth: 'basico' },
    { id: 'otros', label: 'Otros', defaultHealth: 'basico' },
  ];

export const AISLE_MAP = new Map(GROCERY_AISLES.map((a) => [a.id, a] as const));

export const GROCERY_UNITS: readonly { id: GroceryUnit; label: string }[] = [
  { id: 'un', label: 'un.' },
  { id: 'kg', label: 'kg' },
  { id: 'g', label: 'g' },
  { id: 'l', label: 'L' },
  { id: 'ml', label: 'ml' },
  { id: 'pack', label: 'pack' },
];

export const HEALTH_PROFILE_META: Record<
  HealthProfile,
  { label: string; shortLabel: string; badgeClass: string; barClass: string }
> = {
  saludable: {
    label: 'Saludable / Fresco',
    shortLabel: 'Saludable',
    badgeClass: 'bg-low-soft text-low',
    barClass: 'bg-low',
  },
  basico: {
    label: 'Básico / Despensa',
    shortLabel: 'Básico',
    badgeClass: 'bg-surface-3 text-muted',
    barClass: 'bg-accent',
  },
  antojo: {
    label: 'Antojo / Ultraprocesado',
    shortLabel: 'Antojo',
    badgeClass: 'bg-medium-soft text-medium',
    barClass: 'bg-medium',
  },
};

export const DEAL_TYPE_META: Record<
  PurchaseDealType,
  { label: string; badgeClass: string }
> = {
  normal: { label: 'Precio regular', badgeClass: 'bg-surface-3 text-muted' },
  oferta: { label: 'Oferta / Promo', badgeClass: 'bg-low-soft text-low' },
  mayorista: { label: 'Cantidad / Mayorista', badgeClass: 'bg-accent-soft text-accent' },
};

export const COMMON_GROCERY_PRESETS: readonly {
  name: string;
  aisle: GroceryAisle;
  unit: GroceryUnit;
  healthProfile: HealthProfile;
}[] = [
    { name: 'Leche entera / descremada', aisle: 'lacteos', unit: 'l', healthProfile: 'basico' },
    { name: 'Huevos (maple x30)', aisle: 'lacteos', unit: 'pack', healthProfile: 'saludable' },
    { name: 'Pechuga de pollo', aisle: 'frescos', unit: 'kg', healthProfile: 'saludable' },
    { name: 'Carne picada / cortes', aisle: 'frescos', unit: 'kg', healthProfile: 'saludable' },
    { name: 'Banana / Manzana', aisle: 'frutas_verduras', unit: 'kg', healthProfile: 'saludable' },
    { name: 'Tomate / Papa / Cebolla', aisle: 'frutas_verduras', unit: 'kg', healthProfile: 'saludable' },
    { name: 'Arroz integral / largo fino', aisle: 'almacen', unit: 'kg', healthProfile: 'basico' },
    { name: 'Fideos secos', aisle: 'almacen', unit: 'un', healthProfile: 'basico' },
    { name: 'Aceite de girasol / oliva', aisle: 'almacen', unit: 'l', healthProfile: 'basico' },
    { name: 'Yerba mate', aisle: 'almacen', unit: 'kg', healthProfile: 'basico' },
    { name: 'Café', aisle: 'almacen', unit: 'un', healthProfile: 'basico' },
    { name: 'Papel higiénico', aisle: 'perfumeria', unit: 'pack', healthProfile: 'basico' },
    { name: 'Rollo de cocina', aisle: 'limpieza', unit: 'pack', healthProfile: 'basico' },
    { name: 'Lavandina / Desinfectante', aisle: 'limpieza', unit: 'l', healthProfile: 'basico' },
    { name: 'Jabón líquido ropa', aisle: 'limpieza', unit: 'l', healthProfile: 'basico' },
    { name: 'Detergente vajilla', aisle: 'limpieza', unit: 'un', healthProfile: 'basico' },
  ];

// ==========================================
// NORMALIZACIÓN
// ==========================================

const VALID_AISLES = new Set<GroceryAisle>(GROCERY_AISLES.map((a) => a.id));
const VALID_UNITS = new Set<GroceryUnit>(GROCERY_UNITS.map((u) => u.id));
const VALID_HEALTH = new Set<HealthProfile>(['saludable', 'basico', 'antojo']);
const VALID_DEALS = new Set<PurchaseDealType>(['normal', 'oferta', 'mayorista']);
const VALID_STATUS = new Set<PantryStockStatus>(['en_stock', 'falta', 'en_carrito']);

export function normalizePantryItem(raw: unknown): PantryItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;

  const name = normalizeLabel(r.name, 70);
  if (!name) return null;

  const aisle: GroceryAisle =
    typeof r.aisle === 'string' && VALID_AISLES.has(r.aisle as GroceryAisle)
      ? (r.aisle as GroceryAisle)
      : 'almacen';

  const status: PantryStockStatus =
    typeof r.status === 'string' && VALID_STATUS.has(r.status as PantryStockStatus)
      ? (r.status as PantryStockStatus)
      : 'falta';

  const unit: GroceryUnit =
    typeof r.unit === 'string' && VALID_UNITS.has(r.unit as GroceryUnit)
      ? (r.unit as GroceryUnit)
      : 'un';

  const healthProfile: HealthProfile =
    typeof r.healthProfile === 'string' && VALID_HEALTH.has(r.healthProfile as HealthProfile)
      ? (r.healthProfile as HealthProfile)
      : AISLE_MAP.get(aisle)?.defaultHealth ?? 'basico';

  const dealType: PurchaseDealType =
    typeof r.dealType === 'string' && VALID_DEALS.has(r.dealType as PurchaseDealType)
      ? (r.dealType as PurchaseDealType)
      : 'normal';

  const rawQty = Number(r.quantity);
  const quantity = Number.isFinite(rawQty) && rawQty > 0 ? roundMoney(rawQty) : 1;

  const rawMinStock = Number(r.minStock);
  const minStock = Number.isFinite(rawMinStock) && rawMinStock >= 0 ? roundMoney(rawMinStock) : 1;
  
  const rawNet = Number(r.netContent);
  const netContent = Number.isFinite(rawNet) && rawNet > 0 ? roundMoney(rawNet) : null;

  const rawUnitPrice = Number(r.unitPrice);
  const unitPrice = Number.isFinite(rawUnitPrice) && rawUnitPrice >= 0 ? roundMoney(rawUnitPrice) : 0;

  const rawRegPrice = Number(r.regularPrice);
  const regularPrice =
    Number.isFinite(rawRegPrice) && rawRegPrice >= unitPrice
      ? roundMoney(rawRegPrice)
      : unitPrice;

  const rawLastPaid = Number(r.lastPaidPrice);
  const lastPaidPrice =
    r.lastPaidPrice !== null && Number.isFinite(rawLastPaid) && rawLastPaid > 0
      ? roundMoney(rawLastPaid)
      : null;

  const rawBest = Number(r.bestPrice);
  const bestPrice =
    r.bestPrice !== null && Number.isFinite(rawBest) && rawBest > 0 ? roundMoney(rawBest) : null;

  return {
    id: typeof r.id === 'string' && r.id ? r.id : createId(),
    name,
    aisle,
    status,
    quantity,
    minStock,
    unit,
    netContent,
    healthProfile,
    dealType,
    regularPrice,
    unitPrice,
    lastPaidPrice,
    bestPrice,
    bestPriceStore: normalizeLabel(r.bestPriceStore, 50),
    preferredStore: normalizeLabel(r.preferredStore, 50),
    notes: normalizeLabel(r.notes, 200),
    updatedAt: Number.isFinite(r.updatedAt) ? (r.updatedAt as number) : Date.now(),
    createdAt: Number.isFinite(r.createdAt) ? (r.createdAt as number) : Date.now(),
  };
}

function normalizeReceiptItem(raw: unknown): GroceryReceiptItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;

  const name = normalizeLabel(r.name, 70);
  if (!name) return null;

  const aisle: GroceryAisle =
    typeof r.aisle === 'string' && VALID_AISLES.has(r.aisle as GroceryAisle)
      ? (r.aisle as GroceryAisle)
      : 'almacen';

  const unit: GroceryUnit =
    typeof r.unit === 'string' && VALID_UNITS.has(r.unit as GroceryUnit)
      ? (r.unit as GroceryUnit)
      : 'un';

  const healthProfile: HealthProfile =
    typeof r.healthProfile === 'string' && VALID_HEALTH.has(r.healthProfile as HealthProfile)
      ? (r.healthProfile as HealthProfile)
      : 'basico';

  const dealType: PurchaseDealType =
    typeof r.dealType === 'string' && VALID_DEALS.has(r.dealType as PurchaseDealType)
      ? (r.dealType as PurchaseDealType)
      : 'normal';

  const quantity = Math.max(0.01, roundMoney(Number(r.quantity) || 1));
  const paidPrice = Math.max(0, roundMoney(Number(r.paidPrice) || 0));
  const regularPrice = Math.max(paidPrice, roundMoney(Number(r.regularPrice) || paidPrice));

  return {
    pantryItemId: typeof r.pantryItemId === 'string' && r.pantryItemId ? r.pantryItemId : null,
    name,
    aisle,
    quantity,
    unit,
    healthProfile,
    dealType,
    regularPrice,
    paidPrice,
  };
}

export function normalizeGroceryReceipt(raw: unknown): GroceryReceipt | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;

  const items = Array.isArray(r.items)
    ? r.items.map(normalizeReceiptItem).filter((x): x is GroceryReceiptItem => x !== null)
    : [];

  const totalPaid = Math.max(0, roundMoney(Number(r.totalPaid) || 0));
  const subtotalAfterItemDeals = Math.max(
    0,
    roundMoney(Number(r.subtotalAfterItemDeals) || totalPaid),
  );
  const subtotalRegular = Math.max(
    subtotalAfterItemDeals,
    roundMoney(Number(r.subtotalRegular) || subtotalAfterItemDeals),
  );
  const extraDiscount = Math.max(0, roundMoney(Number(r.extraDiscount) || 0));
  const totalSaved = Math.max(
    0,
    roundMoney(Number(r.totalSaved) || subtotalRegular - totalPaid),
  );

  return {
    id: typeof r.id === 'string' && r.id ? r.id : createId(),
    store: normalizeLabel(r.store, 60) || 'Supermercado',
    date: Number.isFinite(r.date) ? (r.date as number) : Date.now(),
    accountId: typeof r.accountId === 'string' && r.accountId ? r.accountId : null,
    transactionId: typeof r.transactionId === 'string' && r.transactionId ? r.transactionId : null,
    subtotalRegular,
    subtotalAfterItemDeals,
    extraDiscount,
    totalPaid,
    totalSaved,
    healthySpend: Math.max(0, roundMoney(Number(r.healthySpend) || 0)),
    basicSpend: Math.max(0, roundMoney(Number(r.basicSpend) || 0)),
    treatSpend: Math.max(0, roundMoney(Number(r.treatSpend) || 0)),
    items,
    notes: normalizeLabel(r.notes, 200),
    createdAt: Number.isFinite(r.createdAt) ? (r.createdAt as number) : Date.now(),
  };
}

// ==========================================
// CÁLCULOS DE CARRITO, AHORRO Y SALUD
// ==========================================

/** Calcula el precio normalizado por kg / L / unidad cuando se carga contenido neto. */
export function getNormalizedUnitPrice(item: PantryItem): {
  price: number;
  unitLabel: string;
} | null {
  if (!item.netContent || item.netContent <= 0 || item.unitPrice <= 0) return null;

  if (item.unit === 'g') {
    return { price: roundMoney((item.unitPrice / item.netContent) * 1000), unitLabel: 'kg' };
  }
  if (item.unit === 'ml') {
    return { price: roundMoney((item.unitPrice / item.netContent) * 1000), unitLabel: 'L' };
  }
  if (item.unit === 'kg' || item.unit === 'l' || item.unit === 'un') {
    return { price: roundMoney(item.unitPrice / item.netContent), unitLabel: item.unit };
  }
  return null;
}

export interface CartMetrics {
  missingCount: number;
  cartCount: number;
  subtotalRegular: number;
  subtotalEffective: number;
  itemDealsSavings: number;
  healthyAmount: number;
  basicAmount: number;
  treatAmount: number;
  healthyPercent: number;
  basicPercent: number;
  treatPercent: number;
}

export function analyzePantryCart(items: PantryItem[]): CartMetrics {
  let missingCount = 0;
  let cartCount = 0;
  let subtotalRegular = 0;
  let subtotalEffective = 0;
  let healthyAmount = 0;
  let basicAmount = 0;
  let treatAmount = 0;

  for (const item of items) {
    if (item.status === 'falta') {
      missingCount += 1;
      continue;
    }
    if (item.status !== 'en_carrito') continue;

    cartCount += 1;
    const qty = item.quantity > 0 ? item.quantity : 1;
    const effective = roundMoney(item.unitPrice * qty);
    const regular = roundMoney(Math.max(item.regularPrice, item.unitPrice) * qty);

    subtotalEffective += effective;
    subtotalRegular += regular;

    if (item.healthProfile === 'saludable') healthyAmount += effective;
    else if (item.healthProfile === 'antojo') treatAmount += effective;
    else basicAmount += effective;
  }

  subtotalRegular = roundMoney(subtotalRegular);
  subtotalEffective = roundMoney(subtotalEffective);
  const itemDealsSavings = roundMoney(Math.max(0, subtotalRegular - subtotalEffective));

  const base = subtotalEffective > 0 ? subtotalEffective : 1;
  const healthyPercent = subtotalEffective > 0 ? Math.round((healthyAmount / base) * 100) : 0;
  const treatPercent = subtotalEffective > 0 ? Math.round((treatAmount / base) * 100) : 0;
  const basicPercent =
    subtotalEffective > 0 ? Math.max(0, 100 - healthyPercent - treatPercent) : 0;

  return {
    missingCount,
    cartCount,
    subtotalRegular,
    subtotalEffective,
    itemDealsSavings,
    healthyAmount: roundMoney(healthyAmount),
    basicAmount: roundMoney(basicAmount),
    treatAmount: roundMoney(treatAmount),
    healthyPercent,
    basicPercent,
    treatPercent,
  };
}