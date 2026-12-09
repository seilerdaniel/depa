'use client';

import { useMemo, useRef, useState, type ChangeEvent, type SubmitEvent } from 'react';
import { QuickCategoryAdd } from './QuickCategoryAdd';
import { useData, usePrefs, useUI, useToast } from '@/state/AppProvider';
import {
  CURRENCY_OPTIONS,
  DEFAULT_ITEM_FIELDS,
  NOTES_MAX_LENGTH,
  PRIORITY_LIST,
} from '@/lib/config';
import {
  convertCurrency,
  createId,
  moneyWithCurrency,
  normalizeLabel,
  normalizeProductUrl,
  optimizePhoto,
  parsePriceInput,
  roundMoney,
} from '@/lib/utils';
import { persistImageToDisk, useResolvedImageSrc } from '@/lib/nativeImages';
import type { Currency, Dimensions, Installments, Item, Priority } from '@/lib/types';
import { Icon } from './Icon';

type FormTab = 'basic' | 'details' | 'extra';

interface FormState {
  name: string;
  category: string;
  subcategory: string;
  person: string;
  environment: string;
  currency: Currency;
  price: string;
  quantity: string;
  shippingCost: string;
  priority: Priority;
  purchaseMonth: string;
  wishlist: boolean;
  hasInstallments: boolean;
  installmentCount: string;
  installmentAmount: string;
  installmentStartMonth: string;
  purchaseUrl: string;
  storeName: string;
  storeLocation: string;
  brand: string;
  model: string;
  color: string;
  width: string;
  height: string;
  depth: string;
  warranty: string;
  orderNumber: string;
  notes: string;
  imageUrl: string;
  imageData: string | null;
}

function buildInitialState(
  item: Item | null,
  categories: string[],
  defaultWishlist: boolean,
  defaultCurrency: Currency,
): FormState {
  if (item) {
    return {
      name: item.name,
      category: item.category || categories[0] || 'Otros',
      subcategory: item.subcategory || '',
      person: item.person ?? '',
      environment: item.environment ?? '',
      // Los ítems legacy sin moneda se guardaron en pesos; no heredan el
      // default actual de preferencias para no reinterpretar su precio.
      currency: item.currency ?? 'ARS',
      price: item.price > 0 ? String(item.price) : '',
      quantity: item.quantity && item.quantity > 1 ? String(item.quantity) : '1',
      shippingCost: (item.shippingCost ?? 0) > 0 ? String(item.shippingCost) : '',
      priority: item.priority,
      purchaseMonth: item.purchaseMonth || '',
      wishlist: item.wishlist,
      hasInstallments: Boolean(item.installments),
      installmentCount: item.installments ? String(item.installments.count) : '3',
      installmentAmount: item.installments ? String(item.installments.amount) : '',
      installmentStartMonth: item.installments?.startMonth || item.purchaseMonth || '',
      purchaseUrl: item.purchaseUrl || '',
      storeName: item.storeName || '',
      storeLocation: item.storeLocation || '',
      brand: item.brand || '',
      model: item.model || '',
      color: item.color || '',
      width: item.dimensions?.width != null ? String(item.dimensions.width) : '',
      height: item.dimensions?.height != null ? String(item.dimensions.height) : '',
      depth: item.dimensions?.depth != null ? String(item.dimensions.depth) : '',
      warranty: item.warranty != null ? String(item.warranty) : '',
      orderNumber: item.orderNumber || '',
      notes: item.notes || '',
      imageUrl: item.imageUrl || '',
      imageData: item.imageData || null,
    };
  }

  return {
    name: '',
    category: categories[0] || 'Otros',
    subcategory: '',
    person: '',
    environment: '',
    currency: defaultCurrency,
    price: '',
    quantity: '1',
    shippingCost: '',
    priority: 'media',
    purchaseMonth: '',
    wishlist: defaultWishlist,
    hasInstallments: false,
    installmentCount: '3',
    installmentAmount: '',
    installmentStartMonth: '',
    purchaseUrl: '',
    storeName: '',
    storeLocation: '',
    brand: '',
    model: '',
    color: '',
    width: '',
    height: '',
    depth: '',
    warranty: '',
    orderNumber: '',
    notes: '',
    imageUrl: '',
    imageData: null,
  };
}

function ItemFormInner({ wishlistMode = false }: { wishlistMode?: boolean }) {
  const { items, categories, addItem, updateItem } = useData();
  const { prefs } = usePrefs();
  const { editingItem, setEditingItem } = useUI();
  const { showToast } = useToast();

  const fields = prefs.itemFields ?? DEFAULT_ITEM_FIELDS;

  const [form, setForm] = useState<FormState>(() =>
    buildInitialState(editingItem, categories, wishlistMode, prefs.currency ?? 'ARS'),
  );
  const [activeTab, setActiveTab] = useState<FormTab>('basic');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [urlError, setUrlError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const subcategorySuggestions = useMemo(() => {
    const sameCategory = items
      .filter((it) => it.category === form.category && it.subcategory?.trim())
      .map((it) => it.subcategory!.trim());
    const source =
      sameCategory.length > 0
        ? sameCategory
        : items
            .map((it) => it.subcategory?.trim())
            .filter((s): s is string => Boolean(s));
    return Array.from(new Set(source)).sort((a, b) => a.localeCompare(b, 'es'));
  }, [items, form.category]);

  const personSuggestions = useMemo(
    () =>
      Array.from(
        new Set(
          items
            .map((it) => it.person?.trim())
            .filter((p): p is string => Boolean(p)),
        ),
      ).sort((a, b) => a.localeCompare(b, 'es')),
    [items],
  );

  const environmentSuggestions = useMemo(
    () =>
      Array.from(
        new Set(
          items
            .map((it) => it.environment?.trim())
            .filter((e): e is string => Boolean(e)),
        ),
      ).sort((a, b) => a.localeCompare(b, 'es')),
    [items],
  );

  const pricePreview = useMemo(() => {
    const value = parsePriceInput(form.price);
    if (!Number.isFinite(value) || value <= 0) return null;
    const other: Currency = form.currency === 'ARS' ? 'USD' : 'ARS';
    return {
      other,
      value: convertCurrency(
        value,
        form.currency,
        other,
        prefs.usdRate ?? undefined,
      ),
    };
  }, [form.price, form.currency, prefs.usdRate]);

  const hasDetailsTab =
    fields.purchaseUrl || fields.store || fields.specs || fields.warranty || fields.orderNumber;
  const hasExtraTab = fields.notes || fields.photo;

  const visibleTabs = useMemo(
    () => [
      { id: 'basic' as const, label: 'Básico', hasData: false },
      ...(hasDetailsTab
        ? [
            {
              id: 'details' as const,
              label: 'Detalles',
              hasData: Boolean(
                form.purchaseUrl.trim() ||
                form.storeName.trim() ||
                form.storeLocation.trim() ||
                form.brand.trim() ||
                form.model.trim() ||
                form.color.trim() ||
                form.width.trim() ||
                form.height.trim() ||
                form.depth.trim() ||
                form.warranty.trim() ||
                form.orderNumber.trim(),
              ),
            },
          ]
        : []),
      ...(hasExtraTab
        ? [
            {
              id: 'extra' as const,
              label: 'Notas y foto',
              hasData: Boolean(
                form.notes.trim() || form.imageUrl.trim() || Boolean(form.imageData),
              ),
            },
          ]
        : []),
    ],
    [form, hasDetailsTab, hasExtraTab],
  );

  const effectiveTab: FormTab = visibleTabs.some((t) => t.id === activeTab) ? activeTab : 'basic';

  const previewSrc = useResolvedImageSrc(form.imageData, form.imageUrl);

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  /** Cambia la moneda conservando el valor económico del precio cargado. */
  const changeCurrency = (next: Currency) => {
    if (next === form.currency) return;
    const numeric = parsePriceInput(form.price);
    if (Number.isFinite(numeric) && numeric > 0) {
      const converted = convertCurrency(
        numeric,
        form.currency,
        next,
        prefs.usdRate ?? undefined,
      );
      setForm((prev) => ({ ...prev, currency: next, price: String(converted) }));
    } else {
      setField('currency', next);
    }
  };

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingPhoto(true);
    setPhotoError(null);
    try {
      const dataUrl = await optimizePhoto(file);
      const targetId = editingItem?.id ?? createId();
      const storedRef = await persistImageToDisk(dataUrl, targetId);
      setField('imageData', storedRef);
      setField('imageUrl', '');
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'No se pudo procesar la imagen');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleUrlBlur = () => {
    const raw = form.purchaseUrl.trim();
    if (!raw) {
      setUrlError(null);
      return;
    }
    const normalized = normalizeProductUrl(raw);
    if (!normalized) {
      setUrlError('Ingresá un enlace válido (ej. https://articulo.mercadolibre.com.ar/...)');
    } else {
      setUrlError(null);
      setField('purchaseUrl', normalized);
    }
  };

  const handleSubmit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();

    const cleanName = normalizeLabel(form.name, 120);
    if (!cleanName) {
      showToast('Ingresá el nombre del artículo');
      setActiveTab('basic');
      return;
    }

    const rawTrimmedUrl = form.purchaseUrl.trim();
    const normalizedUrl = fields.purchaseUrl
      ? normalizeProductUrl(rawTrimmedUrl)
      : normalizeProductUrl(editingItem?.purchaseUrl ?? '');

    if (fields.purchaseUrl && rawTrimmedUrl && !normalizedUrl) {
      setUrlError('Enlace no válido. Verificá que sea una URL de sitio web.');
      setActiveTab('details');
      showToast('Revisá el enlace del artículo');
      return;
    }

    const price = parsePriceInput(form.price);
    const parsedQty = fields.quantity ? parseInt(form.quantity, 10) : (editingItem?.quantity ?? 1);
    const quantity = Number.isFinite(parsedQty) && parsedQty >= 1 ? parsedQty : 1;

    const shippingCost = fields.shippingCost
      ? parsePriceInput(form.shippingCost)
      : roundMoney(editingItem?.shippingCost ?? 0);

    const priority: Priority = fields.priority ? form.priority : (editingItem?.priority ?? 'media');

    const subcategory = fields.subcategory
      ? normalizeLabel(form.subcategory, 60)
      : (editingItem?.subcategory ?? '');

    const person = normalizeLabel(form.person, 80);
    const environment = normalizeLabel(form.environment, 80);

    const purchaseMonth = fields.purchaseMonth
      ? form.purchaseMonth.trim() || null
      : (editingItem?.purchaseMonth ?? null);

    let installments: Installments | null = editingItem?.installments ?? null;
    if (fields.installments) {
      if (form.hasInstallments) {
        const count = Math.max(2, parseInt(form.installmentCount, 10) || 3);
        const amount =
          parsePriceInput(form.installmentAmount) ||
          (price > 0 ? roundMoney(price / count) : 0);
        installments = {
          count,
          amount,
          startMonth: form.installmentStartMonth.trim() || purchaseMonth || undefined,
        };
      } else {
        installments = null;
      }
    }

    const storeName = fields.store
      ? normalizeLabel(form.storeName, 80)
      : (editingItem?.storeName ?? '');

    const storeLocation = fields.store
      ? normalizeLabel(form.storeLocation, 80)
      : (editingItem?.storeLocation ?? '');

    const brand = fields.specs ? normalizeLabel(form.brand, 60) : (editingItem?.brand ?? '');
    const model = fields.specs ? normalizeLabel(form.model, 60) : (editingItem?.model ?? '');
    const color = fields.specs ? normalizeLabel(form.color, 40) : (editingItem?.color ?? '');

    let dimensions: Dimensions | null = editingItem?.dimensions ?? null;
    if (fields.specs) {
      const w = parseFloat(form.width);
      const h = parseFloat(form.height);
      const d = parseFloat(form.depth);
      const hasAnyDim =
        (Number.isFinite(w) && w > 0) ||
        (Number.isFinite(h) && h > 0) ||
        (Number.isFinite(d) && d > 0);
      dimensions = hasAnyDim
        ? {
            width: Number.isFinite(w) && w > 0 ? w : null,
            height: Number.isFinite(h) && h > 0 ? h : null,
            depth: Number.isFinite(d) && d > 0 ? d : null,
          }
        : null;
    }

    const existingWarranty = Number(editingItem?.warranty);
    let warranty: number | null =
      Number.isFinite(existingWarranty) && existingWarranty > 0 ? existingWarranty : null;
    if (fields.warranty) {
      const parsedWarranty = parseInt(form.warranty, 10);
      warranty = Number.isFinite(parsedWarranty) && parsedWarranty > 0 ? parsedWarranty : null;
    }

    const orderNumber = fields.orderNumber
      ? normalizeLabel(form.orderNumber, 60)
      : (editingItem?.orderNumber ?? '');

    const notes = fields.notes
      ? normalizeLabel(form.notes, NOTES_MAX_LENGTH)
      : (editingItem?.notes ?? '');

    const imageUrl = fields.photo
      ? form.imageUrl.trim()
      : (editingItem?.imageUrl ?? '');

    const imageData = fields.photo
      ? form.imageData
      : (editingItem?.imageData ?? null);

    const payload = {
      name: cleanName,
      category: form.category || categories[0] || 'Otros',
      subcategory,
      person,
      environment,
      currency: form.currency,
      price,
      quantity,
      shippingCost,
      priority,
      purchaseMonth,
      wishlist: form.wishlist,
      installments,
      purchaseUrl: normalizedUrl,
      storeName,
      storeLocation,
      brand,
      model,
      color,
      dimensions,
      warranty,
      orderNumber,
      notes,
      imageUrl,
      imageData,
    };

    if (editingItem) {
      updateItem({
        ...editingItem,
        ...payload,
      });
      setEditingItem(null);
      showToast('Artículo actualizado');
    } else {
      addItem({
        ...payload,
        options: [],
        selectedOptionId: null,
      });
      setForm(buildInitialState(null, categories, wishlistMode, prefs.currency ?? 'ARS'));
      setActiveTab('basic');
      showToast(form.wishlist ? 'Guardado en Wishlist' : 'Artículo agregado');
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-line bg-surface p-5 shadow-soft"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-line">
        <div className="flex items-center gap-2">
          <Icon name={editingItem ? 'edit' : 'plus'} size={16} className="text-accent" />
          <h2 className="text-sm font-bold text-ink">
            {editingItem ? `Editando: ${editingItem.name}` : 'Nuevo artículo'}
          </h2>
        </div>

        <div className="flex items-center gap-1.5" role="tablist" aria-label="Secciones del artículo">
          {visibleTabs.map((t) => {
            const active = effectiveTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(t.id)}
                className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-accent text-accent-on'
                    : 'bg-surface-2 text-muted hover:text-ink'
                }`}
              >
                <span>{t.label}</span>
                {t.hasData && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      active ? 'bg-accent-on' : 'bg-accent'
                    }`}
                    title="Contiene datos cargados"
                  />
                )}
              </button>
            );
          })}

          {editingItem && (
            <button
              type="button"
              onClick={() => setEditingItem(null)}
              className="ml-1 px-2.5 py-1.5 rounded-full text-xs font-semibold text-muted hover:bg-surface-2 hover:text-ink cursor-pointer"
            >
              Cancelar
            </button>
          )}
        </div>
      </div>

      {/* PESTAÑA BÁSICO */}
      {effectiveTab === 'basic' && (
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-ink mb-1">
              Nombre del artículo *
            </label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setField('name', e.target.value)}
              placeholder="Ej. Heladera No Frost Samsung"
              className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="block text-xs font-semibold text-ink mb-1">Categoría</label>
            <div className="flex items-center gap-2">
              <select
                value={form.category}
                onChange={(e) => setField('category', e.target.value)}
                className="flex-1 w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2.5 text-sm text-ink focus:border-accent focus:outline-none"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <QuickCategoryAdd
                variant="icon"
                onCreated={(name) => setField('category', name)}
              />
            </div>
          </div>

          {fields.subcategory && (
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">Subcategoría</label>
              <input
                type="text"
                list="subcategory-suggestions"
                value={form.subcategory}
                onChange={(e) => setField('subcategory', e.target.value)}
                placeholder="Ej. Electrodomésticos"
                className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none"
              />
              <datalist id="subcategory-suggestions">
                {subcategorySuggestions.map((sub) => (
                  <option key={sub} value={sub} />
                ))}
              </datalist>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-ink mb-1">
              Persona (opcional)
            </label>
            <input
              type="text"
              list="person-suggestions"
              value={form.person}
              onChange={(e) => setField('person', e.target.value)}
              placeholder="Ej. Ana, Mateo..."
              className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none"
            />
            <datalist id="person-suggestions">
              {personSuggestions.map((person) => (
                <option key={person} value={person} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink mb-1">
              Ambiente (opcional)
            </label>
            <input
              type="text"
              list="environment-suggestions"
              value={form.environment}
              onChange={(e) => setField('environment', e.target.value)}
              placeholder="Ej. Cocina, Living..."
              className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none"
            />
            <datalist id="environment-suggestions">
              {environmentSuggestions.map((environment) => (
                <option key={environment} value={environment} />
              ))}
            </datalist>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="block text-xs font-semibold text-ink mb-1">Precio total</label>
            <div className="flex items-center rounded-xl border border-line bg-surface-2/50 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20 transition">
              <span className="pl-3.5 pr-1 text-sm font-bold text-muted select-none">
                {form.currency === 'USD' ? 'US$' : '$'}
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={form.price}
                onChange={(e) => setField('price', e.target.value)}
                placeholder="0"
                className="w-full min-w-0 bg-transparent px-2 py-2.5 text-sm font-semibold tabular-nums text-ink focus:outline-none"
              />
              <select
                value={form.currency}
                onChange={(e) => changeCurrency(e.target.value as Currency)}
                aria-label="Moneda del precio"
                title="Moneda del precio"
                className="mr-1.5 cursor-pointer rounded-lg border border-line bg-surface px-2 py-1 text-xs font-bold text-ink focus:border-accent focus:outline-none"
              >
                {CURRENCY_OPTIONS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.id}
                  </option>
                ))}
              </select>
            </div>
            {pricePreview && (
              <p className="text-[0.68rem] text-muted">
                ≈ {moneyWithCurrency(pricePreview.value, pricePreview.other)}
              </p>
            )}
          </div>

          {fields.priority && (
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">Prioridad</label>
              <select
                value={form.priority}
                onChange={(e) => setField('priority', e.target.value as Priority)}
                className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2.5 text-sm text-ink focus:border-accent focus:outline-none"
              >
                {PRIORITY_LIST.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {fields.quantity && (
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">Cantidad</label>
              <input
                type="number"
                min={1}
                step={1}
                value={form.quantity}
                onChange={(e) => setField('quantity', e.target.value)}
                className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2.5 text-sm tabular-nums text-ink focus:border-accent focus:outline-none"
              />
            </div>
          )}

          {fields.shippingCost && (
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">
                Costo de envío (opcional)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={form.shippingCost}
                onChange={(e) => setField('shippingCost', e.target.value)}
                placeholder="Ej. 15000 (vacío = gratis o incluido)"
                className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2.5 text-sm tabular-nums text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none"
              />
            </div>
          )}

          {fields.purchaseMonth && (
            <div className={fields.quantity || fields.shippingCost ? '' : 'sm:col-span-2'}>
              <label className="block text-xs font-semibold text-ink mb-1">
                Mes estimado de compra
              </label>
              <input
                type="month"
                value={form.purchaseMonth}
                onChange={(e) => setField('purchaseMonth', e.target.value)}
                className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2.5 text-sm text-ink focus:border-accent focus:outline-none"
              />
            </div>
          )}

          {fields.installments && (
            <div className="sm:col-span-2 rounded-xl border border-line bg-surface-2/30 p-3.5">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.hasInstallments}
                  onChange={(e) => setField('hasInstallments', e.target.checked)}
                  className="h-4 w-4 rounded border-line-strong accent-accent"
                />
                <span>Pagar en cuotas</span>
              </label>

              {form.hasInstallments && (
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-[0.7rem] font-semibold text-muted mb-1">
                      Cantidad de cuotas
                    </label>
                    <input
                      type="number"
                      min={2}
                      max={60}
                      value={form.installmentCount}
                      onChange={(e) => setField('installmentCount', e.target.value)}
                      className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink"
                    />
                  </div>
                  <div>
                    <label className="block text-[0.7rem] font-semibold text-muted mb-1">
                      Monto por cuota
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={form.installmentAmount}
                      onChange={(e) => setField('installmentAmount', e.target.value)}
                      placeholder="Auto si queda vacío"
                      className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink"
                    />
                  </div>
                  <div>
                    <label className="block text-[0.7rem] font-semibold text-muted mb-1">
                      Mes inicio
                    </label>
                    <input
                      type="month"
                      value={form.installmentStartMonth}
                      onChange={(e) => setField('installmentStartMonth', e.target.value)}
                      className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="sm:col-span-2 rounded-xl border border-line bg-surface-2/40 p-3.5">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={form.wishlist}
                onChange={(e) => setField('wishlist', e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-line-strong accent-accent"
              />
              <span>
                <span className="block text-xs font-bold text-ink">Guardar en Wishlist</span>
                <span className="block text-[0.7rem] text-muted">
                  Es una idea a futuro, no suma al presupuesto.
                </span>
              </span>
            </label>
          </div>
        </div>
      )}

      {/* PESTAÑA DETALLES */}
      {effectiveTab === 'details' && hasDetailsTab && (
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {fields.store && (
            <>
              <div>
                <label className="block text-xs font-semibold text-ink mb-1">Tienda / Local</label>
                <input
                  type="text"
                  value={form.storeName}
                  onChange={(e) => setField('storeName', e.target.value)}
                  placeholder="Ej. Mercado Libre"
                  className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink mb-1">
                  Ubicación / Sucursal
                </label>
                <input
                  type="text"
                  value={form.storeLocation}
                  onChange={(e) => setField('storeLocation', e.target.value)}
                  placeholder="Ej. Online"
                  className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none"
                />
              </div>
            </>
          )}

          {fields.purchaseUrl && (
            <div className="sm:col-span-2">
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-xs font-semibold text-ink">
                  Enlace del artículo / Sitio web
                </label>
                {normalizeProductUrl(form.purchaseUrl) && (
                  <a
                    href={normalizeProductUrl(form.purchaseUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[0.7rem] font-semibold text-accent hover:underline"
                  >
                    <Icon name="globe" size={11} /> Probar enlace
                  </a>
                )}
              </div>
              <input
                type="url"
                value={form.purchaseUrl}
                onChange={(e) => {
                  setField('purchaseUrl', e.target.value);
                  if (urlError) setUrlError(null);
                }}
                onBlur={handleUrlBlur}
                placeholder="https://articulo.mercadolibre.com.ar/..."
                className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none"
              />
              {urlError && <p className="mt-1 text-xs text-danger">{urlError}</p>}
            </div>
          )}

          {fields.specs && (
            <>
              <div>
                <label className="block text-xs font-semibold text-ink mb-1">Marca</label>
                <input
                  type="text"
                  value={form.brand}
                  onChange={(e) => setField('brand', e.target.value)}
                  placeholder="Ej. Samsung"
                  className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink mb-1">Modelo</label>
                <input
                  type="text"
                  value={form.model}
                  onChange={(e) => setField('model', e.target.value)}
                  placeholder="Ej. RT38"
                  className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-ink mb-1">Color</label>
                <input
                  type="text"
                  value={form.color}
                  onChange={(e) => setField('color', e.target.value)}
                  placeholder="Ej. Inox"
                  className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-ink mb-1">
                  Medidas en cm (Ancho × Alto × Prof.)
                </label>
                <div className="grid grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={form.width}
                    onChange={(e) => setField('width', e.target.value)}
                    placeholder="Ancho"
                    className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none"
                  />
                  <input
                    type="text"
                    inputMode="decimal"
                    value={form.height}
                    onChange={(e) => setField('height', e.target.value)}
                    placeholder="Alto"
                    className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none"
                  />
                  <input
                    type="text"
                    inputMode="decimal"
                    value={form.depth}
                    onChange={(e) => setField('depth', e.target.value)}
                    placeholder="Prof."
                    className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none"
                  />
                </div>
              </div>
            </>
          )}

          {fields.warranty && (
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">
                Garantía (meses)
              </label>
              <input
                type="number"
                min={0}
                value={form.warranty}
                onChange={(e) => setField('warranty', e.target.value)}
                placeholder="Ej. 12"
                className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none"
              />
            </div>
          )}

          {fields.orderNumber && (
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">Número de pedido</label>
              <input
                type="text"
                value={form.orderNumber}
                onChange={(e) => setField('orderNumber', e.target.value)}
                placeholder="Ej. #ML-123456"
                className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none"
              />
            </div>
          )}
        </div>
      )}

      {/* PESTAÑA NOTAS Y FOTO */}
      {effectiveTab === 'extra' && hasExtraTab && (
        <div className="mt-4 space-y-4">
          {fields.notes && (
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <label className="font-semibold text-ink">Notas</label>
                <span className="text-[0.7rem] tabular-nums text-muted">
                  {form.notes.length}/{NOTES_MAX_LENGTH}
                </span>
              </div>
              <textarea
                rows={3}
                maxLength={NOTES_MAX_LENGTH}
                value={form.notes}
                onChange={(e) => setField('notes', e.target.value)}
                placeholder="Detalles de entrega, descuentos, alternativas..."
                className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none"
              />
            </div>
          )}

          {fields.photo && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-ink mb-1.5">
                  Foto del artículo
                </label>
                <div className="flex flex-wrap items-center gap-2.5">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingPhoto}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 rounded-xl border border-line bg-surface-2 px-3.5 py-2 text-xs font-semibold text-ink hover:border-accent cursor-pointer disabled:opacity-60"
                  >
                    <Icon name="upload" size={14} />
                    <span>{uploadingPhoto ? 'Procesando...' : 'Subir imagen'}</span>
                  </button>

                  {(form.imageData || form.imageUrl) && (
                    <button
                      type="button"
                      onClick={() => {
                        setField('imageData', null);
                        setField('imageUrl', '');
                      }}
                      className="rounded-xl px-3 py-2 text-xs font-semibold text-danger hover:bg-danger-soft cursor-pointer"
                    >
                      Quitar foto
                    </button>
                  )}
                </div>
                {photoError && <p className="mt-1 text-xs text-danger">{photoError}</p>}
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink mb-1">
                  O pegar URL de imagen
                </label>
                <input
                  type="url"
                  value={form.imageUrl}
                  onChange={(e) => {
                    setField('imageUrl', e.target.value);
                    if (form.imageData) setField('imageData', null);
                  }}
                  placeholder="https://..."
                  className="w-full rounded-xl border border-line bg-surface-2/50 px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none"
                />
              </div>

              {previewSrc && (
                <div className="w-36 aspect-[16/10] rounded-xl overflow-hidden border border-line bg-surface-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewSrc}
                    alt="Vista previa del artículo"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <div className="mt-5 pt-4 border-t border-line">
        <button
          type="submit"
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-bold text-accent-on hover:brightness-105 transition cursor-pointer"
        >
          <Icon name="check" size={16} />
          <span>{editingItem ? 'Guardar cambios' : 'Agregar artículo'}</span>
        </button>
      </div>
    </form>
  );
}

export function ItemForm({ wishlistMode = false }: { wishlistMode?: boolean }) {
  const { editingItem } = useUI();
  const formKey = `${editingItem?.id ?? 'new'}-${wishlistMode ? 'wish' : 'buy'}`;

  return <ItemFormInner key={formKey} wishlistMode={wishlistMode} />;
}