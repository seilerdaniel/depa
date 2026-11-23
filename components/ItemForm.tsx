'use client';

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { useData, usePrefs, useToast, useUI } from '@/state/AppProvider';
import { DEFAULT_ITEM_FIELDS, MAX_UPLOAD_BYTES, PRIORITIES, SUBCATEGORY_MAX_LENGTH } from '@/lib/config';
import { persistImageToDisk, useResolvedImageSrc } from '@/lib/nativeImages';
import { moneyWithCurrency, normalizeLabel, parsePrice, sameText } from '@/lib/utils';
import type { Currency, Dimensions, Installments, Item, Priority } from '@/lib/types';
import { CURRENCY_OPTIONS } from '@/lib/config';
import { Icon } from './Icon';
import { QuickCategoryAdd } from './QuickCategoryAdd';

const NAME_MAX_LENGTH = 100;
const NOTES_MAX_LENGTH = 1000;

async function compressImage(file: File): Promise<string> {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No se pudo procesar la imagen.');
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return canvas.toDataURL('image/jpeg', 0.82);
}

type FormTab = 'basic' | 'details' | 'extra';

interface FormState {
  name: string;
  category: string;
  subcategory: string;
  price: string;
  currency: Currency;
  priority: Priority;
  wishlist: boolean;
  purchaseMonth: string;
  hasInstallments: boolean;
  installmentsCount: string;
  installmentsAmount: string;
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

const inputCls = (hasError: boolean) =>
  `w-full rounded-xl border bg-surface px-3 py-2 text-sm text-ink outline-none transition-colors ${hasError ? 'border-danger focus:border-danger' : 'border-line focus:border-accent'
  }`;

function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-bold text-ink-soft">{label}</span>
        {hint && <span className="text-[0.68rem] text-muted">{hint}</span>}
      </div>
      {children}
      {error && <p className="text-xs font-medium text-danger">{error}</p>}
    </label>
  );
}

function buildInitialState(editingItem: Item | null, categories: string[], defaultWishlist: boolean): FormState {
  if (!editingItem) {
    return {
      name: '', category: categories[0] ?? 'Otros', subcategory: '', price: '', currency: 'ARS',
      priority: 'media', wishlist: defaultWishlist, purchaseMonth: '', hasInstallments: false,
      installmentsCount: '3', installmentsAmount: '', purchaseUrl: '', storeName: '', storeLocation: '',
      brand: '', model: '', color: '', width: '', height: '', depth: '', warranty: '', orderNumber: '',
      notes: '', imageUrl: '', imageData: null,
    };
  }
  return {
    name: editingItem.name,
    category: editingItem.category,
    subcategory: editingItem.subcategory ?? '',
    price: editingItem.price > 0 ? String(editingItem.price) : '',
    currency: editingItem.currency ?? 'ARS',
    priority: editingItem.priority,
    wishlist: editingItem.wishlist,
    purchaseMonth: editingItem.purchaseMonth ?? '',
    hasInstallments: Boolean(editingItem.installments),
    installmentsCount: editingItem.installments ? String(editingItem.installments.count) : '3',
    installmentsAmount: editingItem.installments ? String(editingItem.installments.amount) : '',
    purchaseUrl: editingItem.purchaseUrl ?? '',
    storeName: editingItem.storeName ?? '',
    storeLocation: editingItem.storeLocation ?? '',
    brand: editingItem.brand ?? '',
    model: editingItem.model ?? '',
    color: editingItem.color ?? '',
    width: editingItem.dimensions?.width ? String(editingItem.dimensions.width) : '',
    height: editingItem.dimensions?.height ? String(editingItem.dimensions.height) : '',
    depth: editingItem.dimensions?.depth ? String(editingItem.dimensions.depth) : '',
    warranty: editingItem.warranty ? String(editingItem.warranty) : '',
    orderNumber: editingItem.orderNumber ?? '',
    notes: editingItem.notes ?? '',
    imageUrl: editingItem.imageUrl ?? '',
    imageData: editingItem.imageData ?? null,
  };
}

export function ItemForm() {
  const { items, categories, addItem, updateItem } = useData();
  const { prefs } = usePrefs();
  const { view, editingItem, setEditingItem } = useUI();
  const { showToast } = useToast();

  const fields = useMemo(() => ({ ...DEFAULT_ITEM_FIELDS, ...(prefs.itemFields ?? {}) }), [prefs.itemFields]);

  const [activeTab, setActiveTab] = useState<FormTab>('basic');
  const [form, setForm] = useState<FormState>(() => buildInitialState(editingItem, categories, view === 'wishlist'));
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});
  const [isCompressing, setIsCompressing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setForm(buildInitialState(editingItem, categories, view === 'wishlist'));
    setErrors({});
    setActiveTab('basic');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingItem, view]);

  useEffect(() => {
    setForm((prev) => categories.some((category) => sameText(category, prev.category)) ? prev : { ...prev, category: categories[0] ?? 'Otros' });
  }, [categories]);

  const hasDetailsTab = fields.store || fields.specs || fields.warranty || fields.orderNumber;
  const hasExtraTab = fields.notes || fields.photo;

  const visibleTabs = useMemo(() => {
    const tabs: { id: FormTab; label: string }[] = [{ id: 'basic', label: 'Básico' }];
    if (hasDetailsTab) tabs.push({ id: 'details', label: 'Detalles' });
    if (hasExtraTab) tabs.push({ id: 'extra', label: 'Notas y foto' });
    return tabs;
  }, [hasDetailsTab, hasExtraTab]);

  useEffect(() => {
    if (!visibleTabs.some((t) => t.id === activeTab)) setActiveTab('basic');
  }, [visibleTabs, activeTab]);

  const subcategoriesForCategory = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      if (item.category === form.category && item.subcategory) set.add(item.subcategory);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [items, form.category]);

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const handlePriceChange = (rawPrice: string) => {
    update('price', rawPrice);
    if (form.hasInstallments) {
      const parsedPrice = parsePrice(rawPrice);
      const count = parseInt(form.installmentsCount, 10);
      if (!Number.isNaN(parsedPrice) && parsedPrice > 0 && count > 0) {
        update('installmentsAmount', String(Math.round((parsedPrice / count) * 100) / 100));
      }
    }
  };

  const handleInstallmentsCountChange = (rawCount: string) => {
    update('installmentsCount', rawCount);
    const parsedPrice = parsePrice(form.price);
    const count = parseInt(rawCount, 10);
    if (!Number.isNaN(parsedPrice) && parsedPrice > 0 && count > 0) {
      update('installmentsAmount', String(Math.round((parsedPrice / count) * 100) / 100));
    }
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      showToast('La imagen supera el tamaño máximo permitido.');
      return;
    }
    setIsCompressing(true);
    try {
      const dataUrl = await compressImage(file);
      const targetId = editingItem?.id ?? `draft-${Date.now()}`;
      const storedRef = await persistImageToDisk(dataUrl, targetId);
      update('imageData', storedRef);
      update('imageUrl', '');
    } catch {
      showToast('No se pudo procesar la imagen seleccionada.');
    } finally {
      setIsCompressing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const cleanName = normalizeLabel(form.name, NAME_MAX_LENGTH);
    const parsedPrice = form.price.trim() ? parsePrice(form.price) : 0;
    const nextErrors: Partial<Record<keyof FormState, string>> = {};

    if (!cleanName) nextErrors.name = 'Ingresá un nombre para el artículo.';
    if (Number.isNaN(parsedPrice) || parsedPrice < 0) nextErrors.price = 'Ingresá un monto válido (0 o mayor).';

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      setActiveTab('basic');
      return;
    }

    const payload = {
      name: cleanName,
      category: form.category || 'Otros',
      subcategory: fields.subcategory ? normalizeLabel(form.subcategory, SUBCATEGORY_MAX_LENGTH) : (editingItem?.subcategory ?? ''),
      price: Math.round(parsedPrice * 100) / 100,
      currency: form.currency,
      priority: fields.priority ? form.priority : (editingItem?.priority ?? 'media'),
      wishlist: form.wishlist,
      purchaseMonth: fields.purchaseMonth ? (form.purchaseMonth.trim() || null) : (editingItem?.purchaseMonth ?? null),
      installments: fields.installments
        ? (form.hasInstallments
          ? {
            count: Math.max(1, parseInt(form.installmentsCount, 10) || 1),
            amount: parsePrice(form.installmentsAmount) > 0 ? parsePrice(form.installmentsAmount) : Math.round((parsedPrice / Math.max(1, parseInt(form.installmentsCount, 10))) * 100) / 100,
          }
          : null)
        : (editingItem?.installments ?? null),
      purchaseUrl: fields.purchaseUrl ? form.purchaseUrl.trim() : (editingItem?.purchaseUrl ?? ''),
      storeName: fields.store ? normalizeLabel(form.storeName, 80) : (editingItem?.storeName ?? ''),
      storeLocation: fields.store ? normalizeLabel(form.storeLocation, 80) : (editingItem?.storeLocation ?? ''),
      brand: fields.specs ? normalizeLabel(form.brand, 60) : (editingItem?.brand ?? ''),
      model: fields.specs ? normalizeLabel(form.model, 60) : (editingItem?.model ?? ''),
      color: fields.specs ? normalizeLabel(form.color, 40) : (editingItem?.color ?? ''),
      dimensions: fields.specs
        ? (parseFloat(form.width) > 0 || parseFloat(form.height) > 0 || parseFloat(form.depth) > 0
          ? { width: parseFloat(form.width) > 0 ? parseFloat(form.width) : null, height: parseFloat(form.height) > 0 ? parseFloat(form.height) : null, depth: parseFloat(form.depth) > 0 ? parseFloat(form.depth) : null }
          : null)
        : (editingItem?.dimensions ?? null),
      warranty: fields.warranty ? (parseInt(form.warranty, 10) > 0 ? parseInt(form.warranty, 10) : null) : (editingItem?.warranty ?? null),
      orderNumber: fields.orderNumber ? normalizeLabel(form.orderNumber, 60) : (editingItem?.orderNumber ?? ''),
      notes: fields.notes ? normalizeLabel(form.notes, NOTES_MAX_LENGTH) : (editingItem?.notes ?? ''),
      imageUrl: fields.photo ? form.imageUrl.trim() : (editingItem?.imageUrl ?? ''),
      imageData: fields.photo ? (form.imageData ?? '') : (editingItem?.imageData ?? ''),
    };

    if (editingItem) {
      updateItem({ ...editingItem, ...payload, bought: payload.wishlist ? false : editingItem.bought });
    } else {
      addItem(payload);
      setForm(buildInitialState(null, categories, view === 'wishlist'));
      setActiveTab('basic');
    }
  };

  const previewImage = useResolvedImageSrc(form.imageData ?? '', form.imageUrl.trim());

  return (
    <form onSubmit={handleSubmit} className="rounded-3xl border border-line bg-surface p-4 shadow-soft sm:p-5">

      {/* CABECERA */}
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-bold text-ink">
          <Icon name={editingItem ? 'edit' : 'plus'} size={18} className="text-accent" />
          {editingItem ? 'Editar artículo' : 'Nuevo artículo'}
        </h2>
        {editingItem && (
          <button type="button" onClick={() => setEditingItem(null)} className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-line bg-surface-2 px-2.5 py-1 text-xs font-semibold text-muted transition-colors hover:border-line-strong hover:text-ink">
            <Icon name="cancel" size={14} /> Cancelar
          </button>
        )}
      </div>

      {/* PESTAÑAS */}
      {visibleTabs.length > 1 && (
        <div role="tablist" className="mb-4 flex gap-1.5 border-b border-line pb-2.5">
          {visibleTabs.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={activeTab === t.id} onClick={() => setActiveTab(t.id)} className={`cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${activeTab === t.id ? 'bg-accent text-accent-on shadow-sm' : 'bg-surface-2/60 text-muted hover:text-ink'}`}>
              {t.label}
            </button>
          ))}
        </div>
      )}

      {/* BÁSICO */}
      {activeTab === 'basic' && (
        <div className="space-y-4">
          <Field label="Nombre del artículo *" error={errors.name}>
            <input type="text" placeholder="Ej. Heladera No Frost Samsung" maxLength={NAME_MAX_LENGTH} value={form.name} onChange={(e) => update('name', e.target.value)} className={inputCls(Boolean(errors.name))} />
          </Field>

          <div className={`grid gap-3 ${fields.subcategory ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
            <div className="grid gap-1.5">
              <span className="text-xs font-bold text-ink-soft">Categoría</span>
              <div className="flex items-stretch gap-2">
                <div className="relative flex-1">
                  <select value={form.category} onChange={(e) => update('category', e.target.value)} className={`${inputCls(false)} cursor-pointer appearance-none pr-9`}>
                    {categories.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
                  </select>
                  <Icon name="chevron" size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted" />
                </div>
                <QuickCategoryAdd variant="icon" onCreated={(name) => update('category', name)} />
              </div>
            </div>
            {fields.subcategory && (
              <Field label="Subcategoría">
                <input type="text" list="depa-subcategories" placeholder="Ej. Electrodomésticos" maxLength={SUBCATEGORY_MAX_LENGTH} value={form.subcategory} onChange={(e) => update('subcategory', e.target.value)} className={inputCls(false)} />
                <datalist id="depa-subcategories">{subcategoriesForCategory.map((sub) => <option key={sub} value={sub} />)}</datalist>
              </Field>
            )}
          </div>

          <div className={`grid gap-3 ${fields.priority ? 'grid-cols-2' : 'grid-cols-1'}`}>
            <Field label="Precio total" error={errors.price}>
              {/* INPUT DE PRECIO UNIFICADO */}
              <div className={`flex items-center rounded-xl border bg-surface overflow-hidden focus-within:border-accent focus-within:ring-1 focus-within:ring-accent transition-all ${errors.price ? 'border-danger' : 'border-line'}`}>
                <span className="pl-3 text-muted font-bold text-sm select-none">$</span>
                <input type="text" inputMode="decimal" placeholder="0" value={form.price} onChange={(e) => handlePriceChange(e.target.value)} className="flex-1 bg-transparent px-2 py-2 text-sm font-bold tabular-nums text-ink outline-none min-w-0" />
                <select aria-label="Moneda" value={form.currency} onChange={(e) => update('currency', e.target.value as Currency)} className="bg-surface-2 border-l border-line px-2 py-2 text-xs font-bold text-ink outline-none cursor-pointer h-full">
                  {CURRENCY_OPTIONS.map((opt) => <option key={opt.id} value={opt.id}>{opt.id}</option>)}
                </select>
              </div>
            </Field>

            {fields.priority && (
              <Field label="Prioridad">
                <div className="relative">
                  <select value={form.priority} onChange={(e) => update('priority', e.target.value as Priority)} className={`${inputCls(false)} cursor-pointer appearance-none pr-9`}>
                    {PRIORITIES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                  </select>
                  <Icon name="chevron" size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted" />
                </div>
              </Field>
            )}
          </div>

          {fields.purchaseMonth && (
            <Field label="Mes estimado de compra">
              <input
                type="month"
                value={form.purchaseMonth}
                onChange={(e) => update('purchaseMonth', e.target.value)}
                // Forzamos que se vea bien en Windows
                className={`${inputCls(false)} text-ink h-10 px-3 py-2 w-full appearance-none`}
              />
            </Field>
          )}

          {/* CHECKBOX DE WISHLIST MEJORADO */}
          <label className="flex items-start gap-3 p-3 rounded-xl border border-line bg-surface-2 cursor-pointer hover:bg-surface-3 transition-colors">
            <input type="checkbox" checked={form.wishlist} onChange={(e) => update('wishlist', e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-line text-accent focus:ring-accent cursor-pointer" />
            <div className="flex flex-col">
              <span className="text-xs font-bold text-ink">Guardar en Wishlist</span>
              <span className="text-[0.65rem] text-muted leading-tight">Es una idea a futuro, no suma al presupuesto.</span>
            </div>
          </label>
        </div>
      )}

      {/* DETALLES */}
      {activeTab === 'details' && hasDetailsTab && (
        <div className="space-y-4">
          {fields.store && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Tienda / Local"><input type="text" placeholder="Ej. Mercado Libre" value={form.storeName} onChange={(e) => update('storeName', e.target.value)} className={inputCls(false)} /></Field>
              <Field label="Ubicación / Sucursal"><input type="text" placeholder="Ej. Online" value={form.storeLocation} onChange={(e) => update('storeLocation', e.target.value)} className={inputCls(false)} /></Field>
            </div>
          )}
          {fields.specs && (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Field label="Marca"><input type="text" placeholder="Ej. Samsung" value={form.brand} onChange={(e) => update('brand', e.target.value)} className={inputCls(false)} /></Field>
                <Field label="Modelo"><input type="text" placeholder="Ej. RT38" value={form.model} onChange={(e) => update('model', e.target.value)} className={inputCls(false)} /></Field>
                <Field label="Color"><input type="text" placeholder="Ej. Inox" value={form.color} onChange={(e) => update('color', e.target.value)} className={inputCls(false)} /></Field>
              </div>
              <div>
                <span className="mb-1.5 block text-xs font-bold text-ink-soft">Medidas en cm (Ancho × Alto × Prof.)</span>
                <div className="grid grid-cols-3 gap-2">
                  <input type="number" min={0} step="0.1" placeholder="Ancho" value={form.width} onChange={(e) => update('width', e.target.value)} className={`${inputCls(false)} tabular-nums`} />
                  <input type="number" min={0} step="0.1" placeholder="Alto" value={form.height} onChange={(e) => update('height', e.target.value)} className={`${inputCls(false)} tabular-nums`} />
                  <input type="number" min={0} step="0.1" placeholder="Prof." value={form.depth} onChange={(e) => update('depth', e.target.value)} className={`${inputCls(false)} tabular-nums`} />
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* NOTAS Y FOTO */}
      {activeTab === 'extra' && hasExtraTab && (
        <div className="space-y-4">
          {fields.notes && (
            <Field label="Notas" hint={`${form.notes.length}/${NOTES_MAX_LENGTH}`}>
              <textarea rows={3} maxLength={NOTES_MAX_LENGTH} placeholder="Detalles de entrega, descuentos..." value={form.notes} onChange={(e) => update('notes', e.target.value)} className={`${inputCls(false)} resize-none`} />
            </Field>
          )}
          {fields.photo && (
            <div className="space-y-2.5">
              <span className="block text-xs font-bold text-ink-soft">Foto del artículo</span>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" disabled={isCompressing} onClick={() => fileInputRef.current?.click()} className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-surface-2 px-3 py-2 text-xs font-bold text-ink transition-colors hover:border-line-strong disabled:opacity-50">
                  <Icon name="upload" size={14} /> {isCompressing ? 'Procesando...' : 'Subir imagen'}
                </button>
                {(previewImage || form.imageData || form.imageUrl) && (
                  <button type="button" onClick={() => { update('imageData', null); update('imageUrl', ''); }} className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-danger/30 bg-danger-soft px-2.5 py-2 text-xs font-semibold text-danger">
                    <Icon name="trash" size={14} /> Quitar
                  </button>
                )}
                <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
              </div>
              <Field label="O pegar URL de imagen"><input type="url" placeholder="https://..." value={form.imageUrl} onChange={(e) => { update('imageUrl', e.target.value); if (e.target.value.trim()) update('imageData', null); }} className={inputCls(false)} /></Field>
              {previewImage && (
                <div className="overflow-hidden rounded-2xl border border-line bg-surface-2 p-2">
                  <img src={previewImage} alt="Vista previa" className="mx-auto max-h-40 rounded-xl object-contain" />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* BOTÓN GUARDAR (Full Width) */}
      <div className="mt-5 flex flex-col gap-3 border-t border-line pt-4">
        {parsePrice(form.price) > 0 && (
          <div className="text-xs font-semibold text-muted tabular-nums text-right">
            Total: {moneyWithCurrency(parsePrice(form.price), form.currency)}
          </div>
        )}
        <button type="submit" className="w-full inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-accent px-5 py-3 text-sm font-bold text-accent-on shadow-sm transition-all hover:brightness-110 active:scale-[0.99]">
          <Icon name="check" size={16} />
          {editingItem ? 'Guardar cambios' : 'Agregar artículo'}
        </button>
      </div>
    </form>
  );
}