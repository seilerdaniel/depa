'use client';

import { useMemo, useState } from 'react';
import { useFinance, useGrocery, usePrefs, useToast } from '@/state/AppProvider';
import {
  AISLE_MAP,
  COMMON_GROCERY_PRESETS,
  DEAL_TYPE_META,
  GROCERY_AISLES,
  GROCERY_UNITS,
  HEALTH_PROFILE_META,
  analyzePantryCart,
  getNormalizedUnitPrice,
} from '@/lib/pantry';
import { DEFAULT_USD_RATE } from '@/lib/config';
import { money, moneyWithCurrency, parsePrice, roundMoney, sortAccountsByFavorite } from '@/lib/utils';
import type {
  GroceryAisle,
  GroceryUnit,
  HealthProfile,
  PantryItem,
  PantryStockStatus,
  PurchaseDealType,
} from '@/lib/types';
import { Icon } from './Icon';
import { HomeCareSection } from './HomeCareSection';

type GroceryTab = 'lista' | 'cuidado' | 'tickets' | 'analitica';
type StatusFilterTab = 'pendientes' | 'en_carrito' | 'en_stock' | 'todos';

const dateFormatter = new Intl.DateTimeFormat('es-AR', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

const DEFAULT_GROCERY_STORES = [
  'Super chino',
  'Día',
  'Carrefour',
  'ChangoMás',
  'Coto',
  'MaxiConsumo',
  'Easy',
] as const;

const STORES_STORAGE_KEY = 'depa_grocery_stores_v1';

function loadGroceryStores(): string[] {
  if (typeof window === 'undefined') return [...DEFAULT_GROCERY_STORES];
  try {
    const raw = window.localStorage.getItem(STORES_STORAGE_KEY);
    if (!raw) return [...DEFAULT_GROCERY_STORES];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_GROCERY_STORES];
    const cleaned = parsed
      .map((s) => (typeof s === 'string' ? s.trim() : ''))
      .filter(Boolean);
    return cleaned.length > 0 ? Array.from(new Set(cleaned)) : [...DEFAULT_GROCERY_STORES];
  } catch {
    return [...DEFAULT_GROCERY_STORES];
  }
}

export function GrocerySection() {
  const {
    pantryItems,
    groceryReceipts,
    addPantryItem,
    updatePantryItem,
    deletePantryItem,
    setPantryItemStatus,
    checkoutGroceryCart,
    deleteGroceryReceipt,
  } = useGrocery();
  const { accounts } = useFinance();
  const { prefs } = usePrefs();
  const { showToast } = useToast();

  const usdRate = prefs.usdRate ?? DEFAULT_USD_RATE;

  // Navegación interna
  const [tab, setTab] = useState<GroceryTab>('lista');
  const [statusFilter, setStatusFilter] = useState<StatusFilterTab>('pendientes');
  const [aisleFilter, setAisleFilter] = useState<GroceryAisle | 'todos'>('todos');
  const [search, setSearch] = useState('');
  const [showPresets, setShowPresets] = useState(false);

  // Formulario rápido de producto
  const [name, setName] = useState('');
  const [aisle, setAisle] = useState<GroceryAisle>('almacen');
  const [quantity, setQuantity] = useState('1');
  const [minStockInput, setMinStockInput] = useState('1');
  const [unit, setUnit] = useState<GroceryUnit>('un');
  const [netContent, setNetContent] = useState('');
  const [healthProfile, setHealthProfile] = useState<HealthProfile>('basico');
  const [dealType, setDealType] = useState<PurchaseDealType>('normal');
  const [regularPrice, setRegularPrice] = useState('');
  const [unitPrice, setUnitPrice] = useState('');
  const [preferredStore, setPreferredStore] = useState('');
  const [formOpen, setFormOpen] = useState(false);

  // Estados y handlers de tiendas
  const [stores, setStores] = useState<string[]>(() => loadGroceryStores());
  const [managingStores, setManagingStores] = useState(false);
  const [newStoreName, setNewStoreName] = useState('');
  const [editingStoreIdx, setEditingStoreIdx] = useState<number | null>(null);
  const [editingStoreText, setEditingStoreText] = useState('');

  const persistStores = (next: string[]) => {
    const unique = Array.from(new Set(next.map((s) => s.trim()).filter(Boolean)));
    const finalList = unique.length > 0 ? unique : [...DEFAULT_GROCERY_STORES];
    setStores(finalList);
    try {
      window.localStorage.setItem(STORES_STORAGE_KEY, JSON.stringify(finalList));
    } catch {
      // Ignorar errores de cuota de almacenamiento
    }
  };

  const handleAddStore = () => {
    const clean = newStoreName.trim();
    if (!clean) return;
    if (!stores.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      persistStores([...stores, clean]);
    }
    setPreferredStore(clean);
    setStoreName(clean);
    setNewStoreName('');
    showToast(`Comercio "${clean}" guardado`);
  };

  const handleSaveStoreEdit = (index: number) => {
    const clean = editingStoreText.trim();
    const prev = stores[index];
    if (!clean || !prev) {
      setEditingStoreIdx(null);
      return;
    }
    const next = stores.map((s, i) => (i === index ? clean : s));
    persistStores(next);
    if (preferredStore === prev) setPreferredStore(clean);
    if (storeName === prev) setStoreName(clean);
    setEditingStoreIdx(null);
    setEditingStoreText('');
    showToast(`Comercio actualizado a "${clean}"`);
  };

  const handleDeleteStore = (index: number) => {
    const target = stores[index];
    const next = stores.filter((_, i) => i !== index);
    persistStores(next);
    if (preferredStore === target) setPreferredStore('');
    if (storeName === target) setStoreName('');
    if (editingStoreIdx === index) setEditingStoreIdx(null);
    showToast(`Comercio "${target}" eliminado`);
  };

  // Edición rápida de precio en el changuito
  const [quickPriceId, setQuickPriceId] = useState<string | null>(null);
  const [quickPriceValue, setQuickPriceValue] = useState('');

  // Edición completa inline de producto
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editQty, setEditQty] = useState('1');
  const [editMinStock, setEditMinStock] = useState('1');
  const [editRegPrice, setEditRegPrice] = useState('');
  const [editUnitPrice, setEditUnitPrice] = useState('');
  const [editDealType, setEditDealType] = useState<PurchaseDealType>('normal');
  const [editHealth, setEditHealth] = useState<HealthProfile>('basico');

  // Modal de cierre de ticket
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [storeName, setStoreName] = useState('');
  const [selectedAccountId, setSelectedAccountId] = useState<string>(
    () => sortAccountsByFavorite(accounts)[0]?.id ?? '',
  );
  const [extraDiscountInput, setExtraDiscountInput] = useState('');
  const [receiptNotes, setReceiptNotes] = useState('');

  // Métricas en vivo del carrito
  const cartMetrics = useMemo(() => analyzePantryCart(pantryItems), [pantryItems]);

  // Métricas acumuladas del mes actual
  const monthlyStats = useMemo(() => {
    const now = new Date();
    const monthReceipts = groceryReceipts.filter((r) => {
      const d = new Date(r.date);
      return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    });

    let totalPaid = 0;
    let totalSaved = 0;
    let healthySpend = 0;
    let basicSpend = 0;
    let treatSpend = 0;
    let wholesaleCount = 0;
    let offerCount = 0;

    for (const r of monthReceipts) {
      totalPaid += r.totalPaid;
      totalSaved += r.totalSaved;
      healthySpend += r.healthySpend;
      basicSpend += r.basicSpend;
      treatSpend += r.treatSpend;
      for (const it of r.items) {
        if (it.dealType === 'mayorista') wholesaleCount += 1;
        if (it.dealType === 'oferta') offerCount += 1;
      }
    }

    const base = totalPaid > 0 ? totalPaid : 1;
    const healthyPct = totalPaid > 0 ? Math.round((healthySpend / base) * 100) : 0;
    const treatPct = totalPaid > 0 ? Math.round((treatSpend / base) * 100) : 0;
    const basicPct = totalPaid > 0 ? Math.max(0, 100 - healthyPct - treatPct) : 0;

    return {
      trips: monthReceipts.length,
      totalPaid: roundMoney(totalPaid),
      totalSaved: roundMoney(totalSaved),
      healthySpend: roundMoney(healthySpend),
      basicSpend: roundMoney(basicSpend),
      treatSpend: roundMoney(treatSpend),
      healthyPct,
      basicPct,
      treatPct,
      wholesaleCount,
      offerCount,
    };
  }, [groceryReceipts]);

  // Filtrado de ítems
  const filteredItems = useMemo(() => {
    const q: string = search.trim().toLowerCase();
    return pantryItems
      .filter((item: PantryItem) => {
        if (statusFilter === 'pendientes') {
          if (item.status !== 'falta' && item.status !== 'en_carrito') return false;
        } else if (statusFilter !== 'todos' && item.status !== statusFilter) {
          return false;
        }
        if (aisleFilter !== 'todos' && item.aisle !== aisleFilter) return false;
        if (q && !item.name.toLowerCase().includes(q) && !item.preferredStore.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a: PantryItem, b: PantryItem) => {
        const order: Record<PantryStockStatus, number> = {
          en_carrito: 0,
          falta: 1,
          en_stock: 2,
        };
        if (order[a.status as PantryStockStatus] !== order[b.status as PantryStockStatus]) {
          return order[a.status as PantryStockStatus] - order[b.status as PantryStockStatus];
        }
        return a.aisle.localeCompare(b.aisle) || a.name.localeCompare(b.name);
      });
  }, [pantryItems, statusFilter, aisleFilter, search]);

  const handleAisleChange = (nextAisle: GroceryAisle) => {
    setAisle(nextAisle);
    const meta = AISLE_MAP.get(nextAisle);
    if (meta) setHealthProfile(meta.defaultHealth);
  };

  const handleAddProduct = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return;

    const parsedQty = Math.max(0.01, parsePrice(quantity) || 1);
    const parsedMin = Math.max(0, parsePrice(minStockInput) || 1);
    const parsedNet = parsePrice(netContent);
    const parsedUnit = Math.max(0, parsePrice(unitPrice) || 0);
    const parsedReg = Math.max(parsedUnit, parsePrice(regularPrice) || parsedUnit);

    addPantryItem({
      name: cleanName,
      aisle,
      status: 'falta',
      quantity: parsedQty,
      minStock: parsedMin,
      unit,
      netContent: parsedNet > 0 ? parsedNet : null,
      healthProfile,
      dealType: parsedReg > parsedUnit && dealType === 'normal' ? 'oferta' : dealType,
      regularPrice: parsedReg,
      unitPrice: parsedUnit,
      preferredStore: preferredStore.trim(),
      notes: '',
    });

    setName('');
    setQuantity('1');
    setMinStockInput('1');
    setNetContent('');
    setRegularPrice('');
    setUnitPrice('');
    showToast(`"${cleanName}" agregado a la lista`);
  };

  const handleQuickPreset = (preset: (typeof COMMON_GROCERY_PRESETS)[number]) => {
    const existing = pantryItems.find(
      (i) => i.name.toLowerCase() === preset.name.toLowerCase(),
    );
    if (existing) {
      setPantryItemStatus(existing.id, 'falta');
      showToast(`"${existing.name}" marcado para comprar`);
      return;
    }
    addPantryItem({
      name: preset.name,
      aisle: preset.aisle,
      status: 'falta',
      quantity: 1,
      minStock: 1,
      unit: preset.unit,
      netContent: null,
      healthProfile: preset.healthProfile,
      dealType: 'normal',
      regularPrice: 0,
      unitPrice: 0,
      preferredStore: '',
      notes: '',
    });
    showToast(`"${preset.name}" agregado`);
  };

  // Control de stock (+ / -) en despensa
  const handleStepStock = (item: PantryItem, delta: number) => {
    const step = item.unit === 'kg' || item.unit === 'l' ? 0.5 : 1;
    const nextQty = roundMoney(Math.max(0, item.quantity + delta * step));

    if (nextQty <= 0 && item.status === 'en_stock') {
      const reorderQty = item.minStock > 0 ? item.minStock : 1;
      updatePantryItem(item.id, {
        quantity: reorderQty,
        status: 'falta',
        updatedAt: Date.now(),
      });
      showToast(`"${item.name}" se agotó y pasó a "Por comprar"`);
      return;
    }

    updatePantryItem(item.id, {
      quantity: nextQty > 0 ? nextQty : 1,
      updatedAt: Date.now(),
    });
  };

  const handleStepMinStock = (item: PantryItem, delta: number) => {
    const step = item.unit === 'kg' || item.unit === 'l' ? 0.5 : 1;
    const currentMin = item.minStock ?? 1;
    const nextMin = roundMoney(Math.max(0, currentMin + delta * step));
    updatePantryItem(item.id, {
      minStock: nextMin,
      updatedAt: Date.now(),
    });
  };

  // Edición rápida de precio en el changuito
  const openQuickPrice = (item: PantryItem) => {
    setEditingId(null);
    setQuickPriceId(item.id);
    setQuickPriceValue(item.unitPrice > 0 ? String(item.unitPrice) : '');
  };

  const commitQuickPrice = (item: PantryItem) => {
    const parsed = parsePrice(quickPriceValue);
    if (!Number.isNaN(parsed) && parsed >= 0) {
      const cleanUnit = roundMoney(parsed);
      const nextReg = Math.max(roundMoney(item.regularPrice), cleanUnit);
      updatePantryItem(item.id, {
        unitPrice: cleanUnit,
        regularPrice: nextReg,
        dealType: nextReg > cleanUnit && item.dealType === 'normal' ? 'oferta' : item.dealType,
        updatedAt: Date.now(),
      });
      showToast(`Precio de "${item.name}" actualizado`);
    }
    setQuickPriceId(null);
    setQuickPriceValue('');
  };

  const startEdit = (item: PantryItem) => {
    setQuickPriceId(null);
    setEditingId(item.id);
    setEditQty(String(item.quantity));
    setEditMinStock(String(item.minStock ?? 1));
    setEditRegPrice(item.regularPrice > 0 ? String(item.regularPrice) : '');
    setEditUnitPrice(item.unitPrice > 0 ? String(item.unitPrice) : '');
    setEditDealType(item.dealType);
    setEditHealth(item.healthProfile);
  };

  const saveEdit = (item: PantryItem) => {
    const nextQty = Math.max(0.01, parsePrice(editQty) || 1);
    const nextMin = Math.max(0, parsePrice(editMinStock) || 0);
    const nextUnit = Math.max(0, parsePrice(editUnitPrice) || 0);
    const nextReg = Math.max(nextUnit, parsePrice(editRegPrice) || nextUnit);

    updatePantryItem(item.id, {
      quantity: nextQty,
      minStock: nextMin,
      unitPrice: nextUnit,
      regularPrice: nextReg,
      dealType: nextReg > nextUnit && editDealType === 'normal' ? 'oferta' : editDealType,
      healthProfile: editHealth,
      updatedAt: Date.now(),
    });
    setEditingId(null);
    showToast('Producto actualizado');
  };

  const openCheckoutModal = () => {
    if (cartMetrics.cartCount === 0) {
      showToast('Marcá al menos un producto "En carrito" para cerrar el ticket');
      return;
    }
    if (!selectedAccountId && accounts.length > 0) {
      setSelectedAccountId(sortAccountsByFavorite(accounts)[0].id);
    }
    setCheckoutOpen(true);
  };

  const handleConfirmCheckout = (e: React.FormEvent) => {
    e.preventDefault();
    const extraDisc = Math.max(0, parsePrice(extraDiscountInput) || 0);
    const finalStore = storeName.trim() || 'Supermercado';

    checkoutGroceryCart({
      store: finalStore,
      accountId: selectedAccountId || null,
      extraDiscount: extraDisc,
      notes: receiptNotes.trim(),
    });

    setCheckoutOpen(false);
    setStoreName('');
    setExtraDiscountInput('');
    setReceiptNotes('');
    showToast(`Ticket de ${finalStore} cerrado y despensa actualizada`);
  };

  const extraDiscountPreview = Math.max(0, parsePrice(extraDiscountInput) || 0);
  const finalTotalPreview = Math.max(
    0,
    roundMoney(cartMetrics.subtotalEffective - extraDiscountPreview),
  );
  const totalSavingsPreview = roundMoney(
    cartMetrics.itemDealsSavings + Math.min(cartMetrics.subtotalEffective, extraDiscountPreview),
  );

  const selectedAccount = accounts.find((a) => a.id === selectedAccountId) ?? null;

  return (
    <div className="space-y-6">
      {/* KPIs SUPERIORES DEL MES */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <article className="rounded-3xl border border-line bg-surface p-5 shadow-soft">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[0.65rem] font-bold uppercase tracking-wider text-muted">
              Lista y Changuito
            </p>
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent-soft text-accent">
              <Icon name="shopping-cart" size={16} />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold tabular-nums text-ink">
            {cartMetrics.missingCount + cartMetrics.cartCount} prod.
          </p>
          <p className="mt-1 text-xs text-muted">
            {cartMetrics.cartCount} en carrito · {cartMetrics.missingCount} por agarrar
          </p>
        </article>

        <article className="rounded-3xl border border-line bg-surface p-5 shadow-soft">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[0.65rem] font-bold uppercase tracking-wider text-muted">
              Gastado este mes
            </p>
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-high-soft text-high">
              <Icon name="store" size={16} />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold tabular-nums text-ink">
            {money(monthlyStats.totalPaid)}
          </p>
          <p className="mt-1 text-xs text-muted">
            {monthlyStats.trips === 0
              ? 'Sin tickets cerrados en el mes'
              : `${monthlyStats.trips} compra${monthlyStats.trips === 1 ? '' : 's'} cerrada${monthlyStats.trips === 1 ? '' : 's'}`}
          </p>
        </article>

        <article className="rounded-3xl border border-line bg-surface p-5 shadow-soft">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[0.65rem] font-bold uppercase tracking-wider text-muted">
              Ahorro acumulado (Mes)
            </p>
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-low-soft text-low">
              <Icon name="finance" size={16} />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold tabular-nums text-low">
            {money(monthlyStats.totalSaved)}
          </p>
          <p className="mt-1 text-xs text-muted">Ofertas, mayorista y reintegros</p>
        </article>

        <article className="rounded-3xl border border-line bg-surface p-5 shadow-soft">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[0.65rem] font-bold uppercase tracking-wider text-muted">
              Equilibrio Saludable
            </p>
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-low-soft text-low">
              <Icon name="check" size={16} />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold tabular-nums text-ink">
            {cartMetrics.cartCount > 0
              ? `${cartMetrics.healthyPercent}% fresco`
              : monthlyStats.totalPaid > 0
                ? `${monthlyStats.healthyPct}% fresco`
                : '—'}
          </p>
          <p className="mt-1 text-xs text-muted">
            {cartMetrics.cartCount > 0
              ? `Antojos en carrito: ${cartMetrics.treatPercent}%`
              : `Antojos del mes: ${monthlyStats.treatPct}%`}
          </p>
        </article>
      </div>

      {/* TABS DEL MÓDULO */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
        <div className="inline-flex rounded-2xl border border-line bg-surface p-1">
          {[
            {
              id: 'lista',
              label: 'Lista de Súper',
              count: cartMetrics.missingCount + cartMetrics.cartCount,
            },
            { id: 'tickets', label: 'Tickets cerrados', count: groceryReceipts.length },
            { id: 'analitica', label: 'Salud y Ahorro' },
            { id: 'cuidado', label: 'Casa y garantías' },
          ].map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as GroceryTab)}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all ${active
                  ? 'bg-accent text-accent-on shadow-sm'
                  : 'text-muted hover:text-ink'
                  }`}
              >
                <span>{item.label}</span>
                {typeof item.count === 'number' && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[0.65rem] tabular-nums ${active ? 'bg-black/20 text-accent-on' : 'bg-surface-2 text-muted'
                      }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {tab === 'lista' && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPresets((v) => !v)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:border-line-strong"
            >
              <Icon name="list" size={14} />
              <span>Básicos rápidos</span>
            </button>
            <button
              type="button"
              onClick={() => setFormOpen((v) => !v)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-bold text-accent-on shadow-sm transition-all hover:brightness-110"
            >
              <Icon name="plus" size={15} />
              <span>{formOpen ? 'Ocultar formulario' : 'Agregar producto'}</span>
            </button>
          </div>
        )}
      </div>

      {/* ========================================== */}
      {/* TAB 1: LISTA DE SÚPER Y CARRITO EN VIVO    */}
      {/* ========================================== */}
      {tab === 'lista' && (
        <div className="space-y-5">
          {showPresets && (
            <section className="rounded-3xl border border-line bg-surface p-5 shadow-soft">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-ink">Agregar básicos con 1 toque</h3>
                  <p className="text-xs text-muted">
                    Si el producto ya existe en tu despensa, lo pasa directo a &quot;Falta&quot;.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPresets(false)}
                  className="text-xs font-semibold text-muted hover:text-ink"
                >
                  Cerrar
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {COMMON_GROCERY_PRESETS.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => handleQuickPreset(preset)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line bg-surface-2/70 px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-accent hover:bg-accent-soft/40"
                  >
                    <Icon name="plus" size={12} className="text-accent" />
                    <span>{preset.name}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {formOpen && (
            <form
              onSubmit={handleAddProduct}
              className="rounded-3xl border border-line bg-surface p-5 shadow-soft"
            >
              <h3 className="mb-4 text-sm font-bold text-ink">Nuevo producto para despensa / súper</h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[0.68rem] font-bold uppercase tracking-wider text-muted">
                    Producto *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ej: Aceite de oliva, Jabón líquido 3L, Pollo..."
                    className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-ink outline-none focus:border-accent"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[0.68rem] font-bold uppercase tracking-wider text-muted">
                    Pasillo / Rubro
                  </label>
                  <select
                    value={aisle}
                    onChange={(e) => handleAisleChange(e.target.value as GroceryAisle)}
                    className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-ink outline-none focus:border-accent"
                  >
                    {GROCERY_AISLES.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="mb-1 block text-[0.68rem] font-bold uppercase tracking-wider text-muted">
                      Cantidad
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={quantity}
                      onChange={(e) => setQuantity(e.target.value)}
                      className="w-full rounded-xl border border-line bg-surface-2 px-2.5 py-2 text-sm tabular-nums text-ink outline-none focus:border-accent"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[0.68rem] font-bold uppercase tracking-wider text-muted">
                      Mín. stock
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={minStockInput}
                      onChange={(e) => setMinStockInput(e.target.value)}
                      className="w-full rounded-xl border border-line bg-surface-2 px-2.5 py-2 text-sm tabular-nums text-ink outline-none focus:border-accent"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[0.68rem] font-bold uppercase tracking-wider text-muted">
                      Unidad
                    </label>
                    <select
                      value={unit}
                      onChange={(e) => setUnit(e.target.value as GroceryUnit)}
                      className="w-full rounded-xl border border-line bg-surface-2 px-2 py-2 text-sm text-ink outline-none focus:border-accent"
                    >
                      {GROCERY_UNITS.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[0.68rem] font-bold uppercase tracking-wider text-muted">
                    Perfil nutricional
                  </label>
                  <select
                    value={healthProfile}
                    onChange={(e) => setHealthProfile(e.target.value as HealthProfile)}
                    className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-ink outline-none focus:border-accent"
                  >
                    <option value="saludable">Saludable / Fresco</option>
                    <option value="basico">Básico / Despensa</option>
                    <option value="antojo">Antojo / Ultraprocesado</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[0.68rem] font-bold uppercase tracking-wider text-muted">
                    Tipo de compra
                  </label>
                  <select
                    value={dealType}
                    onChange={(e) => setDealType(e.target.value as PurchaseDealType)}
                    className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-ink outline-none focus:border-accent"
                  >
                    <option value="normal">Precio regular</option>
                    <option value="oferta">Oferta / Promo</option>
                    <option value="mayorista">Cantidad / Mayorista</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[0.68rem] font-bold uppercase tracking-wider text-muted">
                    Precio lista (opcional)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={regularPrice}
                    onChange={(e) => setRegularPrice(e.target.value)}
                    placeholder="$ 0"
                    className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm tabular-nums text-ink outline-none focus:border-accent"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[0.68rem] font-bold uppercase tracking-wider text-muted">
                    Precio pagado / oferta
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={unitPrice}
                    onChange={(e) => setUnitPrice(e.target.value)}
                    placeholder="$ 0"
                    className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm tabular-nums text-ink outline-none focus:border-accent"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[0.68rem] font-bold uppercase tracking-wider text-muted">
                    Cont. neto (ej. 500 para 500g)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={netContent}
                    onChange={(e) => setNetContent(e.target.value)}
                    placeholder="Opcional (calcula $/kg o $/L)"
                    className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm tabular-nums text-ink outline-none focus:border-accent"
                  />
                </div>

                <div className="sm:col-span-2">
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <label className="block text-[0.68rem] font-bold uppercase tracking-wider text-muted">
                      Comercio habitual (opcional)
                    </label>
                    <button
                      type="button"
                      onClick={() => setManagingStores((v) => !v)}
                      className="cursor-pointer text-[0.68rem] font-semibold text-accent-ink hover:underline"
                    >
                      {managingStores ? 'Listo' : 'Gestionar comercios'}
                    </button>
                  </div>

                  <select
                    value={preferredStore}
                    onChange={(e) => setPreferredStore(e.target.value)}
                    className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-ink outline-none focus:border-accent"
                  >
                    <option value="">Seleccionar comercio...</option>
                    {preferredStore && !stores.includes(preferredStore) && (
                      <option value={preferredStore}>{preferredStore}</option>
                    )}
                    {stores.map((store) => (
                      <option key={store} value={store}>
                        {store}
                      </option>
                    ))}
                  </select>

                  {managingStores && (
                    <div className="mt-2.5 space-y-2 rounded-2xl border border-line bg-surface-2/70 p-3">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={newStoreName}
                          onChange={(e) => setNewStoreName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddStore();
                            }
                          }}
                          placeholder="Nueva tienda (ej: Jumbo, Disco, Tienda local)..."
                          className="flex-1 rounded-xl border border-line bg-surface px-3 py-1.5 text-xs text-ink outline-none focus:border-accent"
                        />
                        <button
                          type="button"
                          onClick={handleAddStore}
                          className="cursor-pointer rounded-xl bg-accent px-3 py-1.5 text-xs font-bold text-accent-on"
                        >
                          Agregar
                        </button>
                      </div>

                      <ul className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                        {stores.map((store, idx) => (
                          <li
                            key={`${store}-${idx}`}
                            className="flex items-center justify-between gap-2 rounded-xl bg-surface px-2.5 py-1.5 text-xs"
                          >
                            {editingStoreIdx === idx ? (
                              <input
                                type="text"
                                autoFocus
                                value={editingStoreText}
                                onChange={(e) => setEditingStoreText(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleSaveStoreEdit(idx);
                                  } else if (e.key === 'Escape') {
                                    setEditingStoreIdx(null);
                                  }
                                }}
                                className="flex-1 rounded-lg border border-accent bg-surface-2 px-2 py-0.5 text-xs text-ink outline-none"
                              />
                            ) : (
                              <button
                                type="button"
                                onClick={() => setPreferredStore(store)}
                                className="flex-1 cursor-pointer truncate text-left font-medium text-ink hover:text-accent-ink"
                              >
                                {store}
                              </button>
                            )}

                            <div className="flex shrink-0 items-center gap-1">
                              {editingStoreIdx === idx ? (
                                <button
                                  type="button"
                                  onClick={() => handleSaveStoreEdit(idx)}
                                  className="cursor-pointer rounded-lg bg-accent px-2 py-0.5 text-[0.65rem] font-bold text-accent-on"
                                >
                                  Guardar
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingStoreIdx(idx);
                                    setEditingStoreText(store);
                                  }}
                                  title="Editar comercio"
                                  className="grid h-6 w-6 cursor-pointer place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink"
                                >
                                  <Icon name="edit" size={12} />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleDeleteStore(idx)}
                                title="Eliminar comercio"
                                className="grid h-6 w-6 cursor-pointer place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-danger"
                              >
                                <Icon name="cancel" size={12} />
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                <div className="flex items-end">
                  <button
                    type="submit"
                    className="w-full cursor-pointer rounded-xl bg-accent px-4 py-2 text-sm font-bold text-accent-on shadow-sm transition-all hover:brightness-110"
                  >
                    Guardar en lista
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* BARRA EN VIVO DEL CHANGUITO */}
          {cartMetrics.cartCount > 0 && (
            <section className="rounded-3xl border border-accent/40 bg-accent-soft/40 p-5 shadow-soft">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-accent-ink">
                    En el changuito ({cartMetrics.cartCount} producto
                    {cartMetrics.cartCount === 1 ? '' : 's'})
                  </p>
                  <div className="mt-1 flex flex-wrap items-baseline gap-3">
                    <span className="text-2xl font-bold tabular-nums text-ink">
                      {money(cartMetrics.subtotalEffective)}
                    </span>
                    {cartMetrics.itemDealsSavings > 0 && (
                      <span className="rounded-full bg-low-soft px-2.5 py-0.5 text-xs font-bold text-low">
                        Ahorrando {money(cartMetrics.itemDealsSavings)} en ofertas
                      </span>
                    )}
                  </div>
                </div>

                <div className="min-w-[210px] max-w-xs flex-1">
                  <div className="mb-1 flex justify-between text-[0.68rem] font-semibold text-muted">
                    <span className="text-low">Saludable {cartMetrics.healthyPercent}%</span>
                    <span>Básico {cartMetrics.basicPercent}%</span>
                    <span className="text-medium">Antojo {cartMetrics.treatPercent}%</span>
                  </div>
                  <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-surface-3">
                    <div
                      style={{ width: `${cartMetrics.healthyPercent}%` }}
                      className="bg-low transition-all"
                    />
                    <div
                      style={{ width: `${cartMetrics.basicPercent}%` }}
                      className="bg-accent transition-all"
                    />
                    <div
                      style={{ width: `${cartMetrics.treatPercent}%` }}
                      className="bg-medium transition-all"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={openCheckoutModal}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-2xl bg-accent px-5 py-3 text-sm font-bold text-accent-on shadow-md transition-all hover:brightness-110"
                >
                  <Icon name="check" size={17} />
                  <span>Cerrar ticket y registrar gasto</span>
                </button>
              </div>
            </section>
          )}

          {/* FILTROS Y BÚSQUEDA */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'pendientes', label: 'Por comprar' },
                  { id: 'en_carrito', label: 'En carrito' },
                  { id: 'en_stock', label: 'En despensa' },
                  { id: 'todos', label: 'Todos' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${statusFilter === f.id
                    ? 'border-accent bg-accent-soft text-accent-ink'
                    : 'border-line bg-surface text-muted hover:text-ink'
                    }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={aisleFilter}
                onChange={(e) => setAisleFilter(e.target.value as GroceryAisle | 'todos')}
                className="rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink outline-none"
              >
                <option value="todos">Todos los pasillos</option>
                {GROCERY_AISLES.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}
                  </option>
                ))}
              </select>

              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar producto..."
                className="rounded-xl border border-line bg-surface px-3 py-1.5 text-xs text-ink outline-none focus:border-accent"
              />
            </div>
          </div>

          {/* LISTADO DE PRODUCTOS */}
          {filteredItems.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-line bg-surface/50 p-10 text-center">
              <p className="text-sm font-bold text-ink">No hay productos en esta vista</p>
              <p className="mt-1 text-xs text-muted">
                Agregá productos nuevos o cargá los básicos rápidos del hogar.
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {filteredItems.map((item) => {
                const aisleMeta = AISLE_MAP.get(item.aisle);
                const healthMeta = HEALTH_PROFILE_META[item.healthProfile];
                const dealMeta = DEAL_TYPE_META[item.dealType];
                const normUnit = getNormalizedUnitPrice(item);
                const lineTotal = roundMoney(item.unitPrice * item.quantity);
                const lineSaved = roundMoney(
                  Math.max(0, item.regularPrice - item.unitPrice) * item.quantity,
                );
                const minStock = item.minStock ?? 1;
                const isLowStock = item.status === 'en_stock' && item.quantity <= minStock;
                const isEditing = editingId === item.id;
                const isQuickPrice = quickPriceId === item.id;

                return (
                  <li
                    key={item.id}
                    className={`rounded-2xl border p-4 transition-all ${item.status === 'en_carrito'
                      ? 'border-accent/50 bg-accent-soft/20'
                      : isLowStock
                        ? 'border-medium/50 bg-medium-soft/20'
                        : 'border-line bg-surface'
                      }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            setPantryItemStatus(
                              item.id,
                              item.status === 'falta'
                                ? 'en_carrito'
                                : item.status === 'en_carrito'
                                  ? 'en_stock'
                                  : 'falta',
                            )
                          }
                          title="Cambiar estado: Falta → En carrito → En stock"
                          className={`mt-0.5 grid h-7 w-7 shrink-0 cursor-pointer place-items-center rounded-xl border transition-colors ${item.status === 'en_carrito'
                            ? 'border-accent bg-accent text-accent-on'
                            : item.status === 'en_stock'
                              ? 'border-low bg-low-soft text-low'
                              : 'border-line-strong bg-surface-2 text-muted hover:border-accent'
                            }`}
                        >
                          {item.status === 'en_carrito' && <Icon name="shopping-cart" size={14} />}
                          {item.status === 'en_stock' && <Icon name="check" size={14} />}
                        </button>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-ink">{item.name}</span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[0.65rem] font-semibold tabular-nums ${isLowStock
                                ? 'bg-medium-soft text-medium font-bold'
                                : 'bg-surface-2 text-muted'
                                }`}
                            >
                              {item.quantity} {item.unit}
                              {item.status === 'en_stock' ? ` · Mín: ${minStock} ${item.unit}` : ''}
                            </span>
                            <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[0.65rem] font-medium text-muted">
                              {aisleMeta?.label ?? 'Almacén'}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[0.65rem] font-bold ${healthMeta.badgeClass}`}
                            >
                              {healthMeta.shortLabel}
                            </span>
                            {item.dealType !== 'normal' && (
                              <span
                                className={`rounded-full px-2 py-0.5 text-[0.65rem] font-bold ${dealMeta.badgeClass}`}
                              >
                                {dealMeta.label}
                              </span>
                            )}
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                            {/* Edición rápida de precio en changuito o clic directo en precio */}
                            {isQuickPrice ? (
                              <span className="inline-flex items-center gap-1.5">
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  autoFocus
                                  value={quickPriceValue}
                                  onChange={(e) => setQuickPriceValue(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      commitQuickPrice(item);
                                    } else if (e.key === 'Escape') {
                                      setQuickPriceId(null);
                                    }
                                  }}
                                  placeholder="Precio unitario"
                                  className="w-28 rounded-lg border border-accent bg-surface-2 px-2 py-0.5 text-xs font-bold tabular-nums text-ink outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => commitQuickPrice(item)}
                                  className="cursor-pointer rounded-lg bg-accent px-2 py-0.5 text-[0.68rem] font-bold text-accent-on"
                                >
                                  OK
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setQuickPriceId(null)}
                                  className="cursor-pointer text-[0.68rem] text-muted hover:text-ink"
                                >
                                  Cancelar
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => openQuickPrice(item)}
                                title="Clic para editar precio rápido"
                                className="cursor-pointer text-left transition-colors hover:text-ink"
                              >
                                {item.unitPrice > 0 ? (
                                  <span className="font-semibold tabular-nums text-ink underline decoration-dotted underline-offset-2">
                                    {money(item.unitPrice)} c/u · Total: {money(lineTotal)}
                                  </span>
                                ) : (
                                  <span className="underline decoration-dotted underline-offset-2">
                                    Sin precio cargado (tocar para cargar)
                                  </span>
                                )}
                              </button>
                            )}

                            {lineSaved > 0 && (
                              <span className="font-bold tabular-nums text-low">
                                Ahorro: {money(lineSaved)}
                              </span>
                            )}

                            {normUnit && (
                              <span className="tabular-nums">
                                ({money(normUnit.price)}/{normUnit.unitLabel})
                              </span>
                            )}

                            {item.bestPrice !== null && (
                              <span className="tabular-nums">
                                Mejor hist.: {money(item.bestPrice)}
                                {item.bestPriceStore ? ` (${item.bestPriceStore})` : ''}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Acciones + Control de Stock (+ / -) en Despensa */}
                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        {item.status === 'en_stock' && (
                          <div
                            className="mr-1 inline-flex items-center gap-1 rounded-xl border border-line bg-surface-2/80 px-1.5 py-0.5"
                            title="Ajustar stock en despensa"
                          >
                            <button
                              type="button"
                              onClick={() => handleStepStock(item, -1)}
                              aria-label={`Restar stock de ${item.name}`}
                              className="grid h-6 w-6 cursor-pointer place-items-center rounded-lg font-bold text-ink hover:bg-surface"
                            >
                              −
                            </button>
                            <span className="min-w-[3.2rem] text-center text-[0.7rem] font-bold tabular-nums text-ink">
                              {item.quantity} {item.unit}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleStepStock(item, 1)}
                              aria-label={`Sumar stock de ${item.name}`}
                              className="grid h-6 w-6 cursor-pointer place-items-center rounded-lg font-bold text-ink hover:bg-surface"
                            >
                              +
                            </button>
                            <span className="mx-0.5 h-3.5 w-px bg-line" />
                            <button
                              type="button"
                              onClick={() => handleStepMinStock(item, -1)}
                              title="Bajar stock mínimo"
                              aria-label={`Bajar stock mínimo de ${item.name}`}
                              className="grid h-6 w-5 cursor-pointer place-items-center rounded text-[0.65rem] font-bold text-muted hover:text-ink"
                            >
                              −m
                            </button>
                            <span
                              className="px-0.5 text-[0.65rem] font-semibold tabular-nums text-muted"
                              title="Stock mínimo"
                            >
                              m:{minStock}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleStepMinStock(item, 1)}
                              title="Subir stock mínimo"
                              aria-label={`Subir stock mínimo de ${item.name}`}
                              className="grid h-6 w-5 cursor-pointer place-items-center rounded text-[0.65rem] font-bold text-muted hover:text-ink"
                            >
                              +m
                            </button>
                          </div>
                        )}

                        {item.status !== 'en_carrito' && (
                          <button
                            type="button"
                            onClick={() => setPantryItemStatus(item.id, 'en_carrito')}
                            className="cursor-pointer rounded-xl border border-accent/40 bg-accent-soft/50 px-2.5 py-1.5 text-xs font-bold text-accent-ink transition-colors hover:bg-accent hover:text-accent-on"
                          >
                            Al carrito
                          </button>
                        )}
                        {item.status === 'en_carrito' && (
                          <button
                            type="button"
                            onClick={() => setPantryItemStatus(item.id, 'falta')}
                            className="cursor-pointer rounded-xl border border-line bg-surface-2 px-2.5 py-1.5 text-xs font-semibold text-muted hover:text-ink"
                          >
                            Sacar
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => (isEditing ? setEditingId(null) : startEdit(item))}
                          title="Editar precio, cantidad, mínimo o promo"
                          className="grid h-8 w-8 cursor-pointer place-items-center rounded-xl border border-line bg-surface-2/60 text-muted hover:text-ink"
                        >
                          <Icon name="edit" size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => deletePantryItem(item.id)}
                          title="Eliminar producto"
                          className="grid h-8 w-8 cursor-pointer place-items-center rounded-xl border border-line bg-surface-2/60 text-muted hover:border-danger/40 hover:text-danger"
                        >
                          <Icon name="cancel" size={14} />
                        </button>
                      </div>
                    </div>

                    {/* EDITOR COMPLETO INLINE */}
                    {isEditing && (
                      <div className="mt-3 grid gap-2.5 border-t border-line pt-3 sm:grid-cols-7">
                        <div>
                          <label className="block text-[0.65rem] font-bold text-muted">Cant.</label>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={editQty}
                            onChange={(e) => setEditQty(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-xs tabular-nums text-ink"
                          />
                        </div>
                        <div>
                          <label className="block text-[0.65rem] font-bold text-muted">
                            Mín. stock
                          </label>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={editMinStock}
                            onChange={(e) => setEditMinStock(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-xs tabular-nums text-ink"
                          />
                        </div>
                        <div>
                          <label className="block text-[0.65rem] font-bold text-muted">
                            Precio lista
                          </label>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={editRegPrice}
                            onChange={(e) => setEditRegPrice(e.target.value)}
                            placeholder="$ 0"
                            className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-xs tabular-nums text-ink"
                          />
                        </div>
                        <div>
                          <label className="block text-[0.65rem] font-bold text-muted">
                            Precio oferta/final
                          </label>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={editUnitPrice}
                            onChange={(e) => setEditUnitPrice(e.target.value)}
                            placeholder="$ 0"
                            className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-xs tabular-nums text-ink"
                          />
                        </div>
                        <div>
                          <label className="block text-[0.65rem] font-bold text-muted">Promo</label>
                          <select
                            value={editDealType}
                            onChange={(e) => setEditDealType(e.target.value as PurchaseDealType)}
                            className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-2 py-1.5 text-xs text-ink"
                          >
                            <option value="normal">Regular</option>
                            <option value="oferta">Oferta</option>
                            <option value="mayorista">Mayorista</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[0.65rem] font-bold text-muted">Salud</label>
                          <select
                            value={editHealth}
                            onChange={(e) => setEditHealth(e.target.value as HealthProfile)}
                            className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-2 py-1.5 text-xs text-ink"
                          >
                            <option value="saludable">Saludable</option>
                            <option value="basico">Básico</option>
                            <option value="antojo">Antojo</option>
                          </select>
                        </div>
                        <div className="flex items-end">
                          <button
                            type="button"
                            onClick={() => saveEdit(item)}
                            className="w-full cursor-pointer rounded-lg bg-accent px-3 py-1.5 text-xs font-bold text-accent-on"
                          >
                            Aplicar
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {/* ========================================== */}
      {/* TAB 2: HISTORIAL DE TICKETS CERRADOS       */}
      {/* ========================================== */}
      {tab === 'tickets' && (
        <div className="space-y-3">
          {groceryReceipts.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-line bg-surface/50 p-10 text-center">
              <p className="text-sm font-bold text-ink">Todavía no cerraste ningún ticket</p>
              <p className="mt-1 text-xs text-muted">
                Cuando cargues productos en el carrito y cierres la compra, quedará registrada acá y
                en Mis Finanzas.
              </p>
            </div>
          ) : (
            groceryReceipts.map((receipt) => {
              const total = receipt.totalPaid > 0 ? receipt.totalPaid : 1;
              const hPct = Math.round((receipt.healthySpend / total) * 100);
              const tPct = Math.round((receipt.treatSpend / total) * 100);
              const bPct = Math.max(0, 100 - hPct - tPct);

              return (
                <article
                  key={receipt.id}
                  className="rounded-3xl border border-line bg-surface p-5 shadow-soft"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-ink">{receipt.store}</h3>
                        <span className="text-xs text-muted">
                          {dateFormatter.format(new Date(receipt.date))}
                        </span>
                        {receipt.transactionId && (
                          <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[0.65rem] font-bold text-accent-ink">
                            Registrado en Finanzas
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-muted">
                        {receipt.items.length} producto{receipt.items.length === 1 ? '' : 's'}
                        {receipt.notes ? ` · ${receipt.notes}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <p className="text-lg font-bold tabular-nums text-ink">
                          {money(receipt.totalPaid)}
                        </p>
                        {receipt.totalSaved > 0 && (
                          <p className="text-xs font-bold tabular-nums text-low">
                            Ahorro: {money(receipt.totalSaved)}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteGroceryReceipt(receipt.id)}
                        title="Eliminar ticket del historial"
                        className="grid h-8 w-8 cursor-pointer place-items-center rounded-xl border border-line text-muted hover:text-danger"
                      >
                        <Icon name="cancel" size={14} />
                      </button>
                    </div>
                  </div>

                  <div className="mt-3">
                    <div className="mb-1 flex justify-between text-[0.68rem] text-muted">
                      <span>
                        Saludable {hPct}% ({money(receipt.healthySpend)})
                      </span>
                      <span>Básico {bPct}%</span>
                      <span>
                        Antojo {tPct}% ({money(receipt.treatSpend)})
                      </span>
                    </div>
                    <div className="flex h-2 w-full overflow-hidden rounded-full bg-surface-3">
                      <div style={{ width: `${hPct}%` }} className="bg-low" />
                      <div style={{ width: `${bPct}%` }} className="bg-accent" />
                      <div style={{ width: `${tPct}%` }} className="bg-medium" />
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}

      {/* ========================================== */}
      {/* TAB 3: ANALÍTICA DE SALUD Y AHORRO         */}
      {/* ========================================== */}
      {tab === 'analitica' && (
        <div className="grid gap-5 md:grid-cols-2">
          <section className="rounded-3xl border border-line bg-surface p-6 shadow-soft">
            <h3 className="text-base font-bold text-ink">Termómetro de Salud (Mes actual)</h3>
            <p className="mt-1 text-xs text-muted">
              Distribución de tu presupuesto de súper entre alimentos frescos, básicos y ultraprocesados.
            </p>

            <div className="mt-5 space-y-4">
              <div>
                <div className="mb-1 flex justify-between text-xs font-bold">
                  <span className="text-low">Saludable / Frescos</span>
                  <span className="tabular-nums text-ink">
                    {money(monthlyStats.healthySpend)} ({monthlyStats.healthyPct}%)
                  </span>
                </div>
                <div className="h-3 w-full overflow-hidden rounded-full bg-surface-3">
                  <div
                    style={{ width: `${monthlyStats.healthyPct}%` }}
                    className="h-full bg-low transition-all"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1 flex justify-between text-xs font-bold">
                  <span className="text-accent-ink">Básicos / Despensa y Limpieza</span>
                  <span className="tabular-nums text-ink">
                    {money(monthlyStats.basicSpend)} ({monthlyStats.basicPct}%)
                  </span>
                </div>
                <div className="h-3 w-full overflow-hidden rounded-full bg-surface-3">
                  <div
                    style={{ width: `${monthlyStats.basicPct}%` }}
                    className="h-full bg-accent transition-all"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1 flex justify-between text-xs font-bold">
                  <span className="text-medium">Antojos / Ultraprocesados</span>
                  <span className="tabular-nums text-ink">
                    {money(monthlyStats.treatSpend)} ({monthlyStats.treatPct}%)
                  </span>
                </div>
                <div className="h-3 w-full overflow-hidden rounded-full bg-surface-3">
                  <div
                    style={{ width: `${monthlyStats.treatPct}%` }}
                    className="h-full bg-medium transition-all"
                  />
                </div>
              </div>
            </div>
          </section>

          <section className="rounded-3xl border border-line bg-surface p-6 shadow-soft">
            <h3 className="text-base font-bold text-ink">Radar de Ahorro Inteligente</h3>
            <p className="mt-1 text-xs text-muted">
              Impacto de tus compras en oferta, bulto mayorista y reintegros de billeteras.
            </p>

            <dl className="mt-5 space-y-3 text-sm">
              <div className="flex items-center justify-between rounded-2xl bg-low-soft/50 px-4 py-3">
                <dt className="font-semibold text-ink">Ahorro total del mes</dt>
                <dd className="text-lg font-bold tabular-nums text-low">
                  {money(monthlyStats.totalSaved)}
                </dd>
              </div>
              <div className="flex items-center justify-between rounded-2xl bg-surface-2 px-4 py-3">
                <dt className="text-muted">Productos comprados en oferta</dt>
                <dd className="font-bold tabular-nums text-ink">{monthlyStats.offerCount}</dd>
              </div>
              <div className="flex items-center justify-between rounded-2xl bg-surface-2 px-4 py-3">
                <dt className="text-muted">Compras por cantidad / mayorista</dt>
                <dd className="font-bold tabular-nums text-ink">{monthlyStats.wholesaleCount}</dd>
              </div>
            </dl>
          </section>
        </div>
      )}

      {/* ========================================== */}
      {/* TAB 4: CASA, GARANTÍAS Y MANTENIMIENTO     */}
      {/* ========================================== */}
      {tab === 'cuidado' && <HomeCareSection />}

      {/* ========================================== */}
      {/* MODAL DE CIERRE DE TICKET -> FINANZAS      */}
      {/* ========================================== */}
      {checkoutOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
          onClick={() => setCheckoutOpen(false)}
        >
          <form
            onSubmit={handleConfirmCheckout}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-3xl border border-line bg-surface p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-ink">Cerrar ticket de compra</h3>
              <button
                type="button"
                onClick={() => setCheckoutOpen(false)}
                className="grid h-8 w-8 place-items-center rounded-full border border-line text-muted hover:text-ink"
              >
                <Icon name="cancel" size={16} />
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-muted">
                Supermercado / Comercio
              </label>
              <input
                type="text"
                required
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                placeholder="Ej: Coto, Carrefour, Día, Mayorista..."
                className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-ink outline-none focus:border-accent"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-muted">
                Descuento extra de caja / billetera (opcional)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={extraDiscountInput}
                onChange={(e) => setExtraDiscountInput(e.target.value)}
                placeholder="Ej: 5000 (reintegro Cuenta DNI / MP / banco)"
                className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm tabular-nums text-ink outline-none focus:border-accent"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-muted">
                Registrar gasto en cuenta de Mis Finanzas
              </label>
              <select
                value={selectedAccountId}
                onChange={(e) => setSelectedAccountId(e.target.value)}
                className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-ink outline-none focus:border-accent"
              >
                <option value="">No registrar movimiento en Finanzas</option>
                {sortAccountsByFavorite(accounts).map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({acc.currency ?? 'ARS'})
                  </option>
                ))}
              </select>
              {selectedAccount?.currency === 'USD' && finalTotalPreview > 0 && (
                <p className="mt-1 text-[0.7rem] text-muted">
                  Se debitará el equivalente en USD al dólar ref. (${usdRate}):{' '}
                  {moneyWithCurrency(roundMoney(finalTotalPreview / usdRate), 'USD')}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-muted">Notas (opcional)</label>
              <input
                type="text"
                value={receiptNotes}
                onChange={(e) => setReceiptNotes(e.target.value)}
                placeholder="Ej: Compra mensual de limpieza"
                className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-ink outline-none focus:border-accent"
              />
            </div>

            <div className="space-y-1.5 rounded-2xl bg-surface-2 p-4 text-xs">
              <div className="flex justify-between text-muted">
                <span>Subtotal productos ({cartMetrics.cartCount})</span>
                <span className="tabular-nums">{money(cartMetrics.subtotalEffective)}</span>
              </div>
              {totalSavingsPreview > 0 && (
                <div className="flex justify-between font-bold text-low">
                  <span>Ahorro total logrado</span>
                  <span className="tabular-nums">−{money(totalSavingsPreview)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-line pt-2 text-sm font-bold text-ink">
                <span>Total final abonado</span>
                <span className="tabular-nums">{money(finalTotalPreview)}</span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCheckoutOpen(false)}
                className="cursor-pointer rounded-xl border border-line px-4 py-2 text-xs font-semibold text-muted hover:text-ink"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="cursor-pointer rounded-xl bg-accent px-5 py-2 text-sm font-bold text-accent-on shadow-sm hover:brightness-110"
              >
                Confirmar y cerrar ticket
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}