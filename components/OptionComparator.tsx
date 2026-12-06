'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { useData, useToast, useUI } from '@/state/AppProvider';
import {
  analyzeItemOptions,
  createId,
  formatInstallments,
  money,
  normalizeLabel,
  normalizeUrl,
  parsePrice,
} from '@/lib/utils';
import type { Installments, Item, ItemOption } from '@/lib/types';
import { Icon } from './Icon';

const PRESET_BADGES = ['', 'Más recomendado', 'Más vendido', 'Mejor garantía', 'Envío gratis'];

interface OptionDraft {
  label: string;
  brand: string;
  model: string;
  storeName: string;
  storeLocation: string;
  price: string;
  hasInstallments: boolean;
  installmentsCount: string;
  installmentsAmount: string;
  purchaseUrl: string;
  rating: number;
  badge: string;
  pros: string;
  cons: string;
}

const emptyDraft = (item?: Item): OptionDraft => ({
  label: '',
  brand: item?.brand ?? '',
  model: '',
  storeName: '',
  storeLocation: '',
  price: '',
  hasInstallments: false,
  installmentsCount: '3',
  installmentsAmount: '',
  purchaseUrl: '',
  rating: 4,
  badge: '',
  pros: '',
  cons: '',
});

const draftFromOption = (opt: ItemOption): OptionDraft => ({
  label: opt.label,
  brand: opt.brand,
  model: opt.model,
  storeName: opt.storeName,
  storeLocation: opt.storeLocation,
  price: opt.price > 0 ? String(opt.price) : '',
  hasInstallments: Boolean(opt.installments),
  installmentsCount: opt.installments ? String(opt.installments.count) : '3',
  installmentsAmount: opt.installments ? String(opt.installments.amount) : '',
  purchaseUrl: opt.purchaseUrl,
  rating: opt.rating,
  badge: opt.badge,
  pros: opt.pros,
  cons: opt.cons,
});

export function OptionComparator({
  item,
  onMarkBought,
}: {
  item: Item;
  onMarkBought?: (updatedItem: Item) => void;
}) {
  const { updateItem } = useData();
  const { setSelectedItem } = useUI();
  const { showToast } = useToast();

  const options = item.options ?? [];
  const [isAdding, setIsAdding] = useState(false);
  const [editingOptionId, setEditingOptionId] = useState<string | null>(null);
  const [draft, setDraft] = useState<OptionDraft>(() => emptyDraft(item));

  const winners = useMemo(() => analyzeItemOptions(options), [options]);

  const persistOptions = (
    nextOptions: ItemOption[],
    nextSelectedId: string | null = item.selectedOptionId ?? null,
  ) => {
    const updated: Item = {
      ...item,
      options: nextOptions,
      selectedOptionId: nextSelectedId,
    };
    updateItem(updated);
    setSelectedItem(updated);
  };

  const openNew = () => {
    setEditingOptionId(null);
    setDraft(emptyDraft(item));
    setIsAdding(true);
  };

  const openEdit = (opt: ItemOption) => {
    setEditingOptionId(opt.id);
    setDraft(draftFromOption(opt));
    setIsAdding(true);
  };

  const closeForm = () => {
    setIsAdding(false);
    setEditingOptionId(null);
  };

  const handlePriceChange = (raw: string) => {
    const parsed = parsePrice(raw);
    const count = Math.max(1, parseInt(draft.installmentsCount, 10) || 3);
    setDraft((prev) => ({
      ...prev,
      price: raw,
      installmentsAmount:
        prev.hasInstallments && !Number.isNaN(parsed) && parsed > 0
          ? String(Math.round((parsed / count) * 100) / 100)
          : prev.installmentsAmount,
    }));
  };

  const handleCountChange = (rawCount: string) => {
    const parsed = parsePrice(draft.price);
    const count = Math.max(1, parseInt(rawCount, 10) || 1);
    setDraft((prev) => ({
      ...prev,
      installmentsCount: rawCount,
      installmentsAmount:
        prev.hasInstallments && !Number.isNaN(parsed) && parsed > 0
          ? String(Math.round((parsed / count) * 100) / 100)
          : prev.installmentsAmount,
    }));
  };

  const handleSaveOption = (e: FormEvent) => {
    e.preventDefault();

    const parsedPrice = draft.price.trim() ? parsePrice(draft.price) : 0;
    if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
      showToast('Ingresá un precio válido para la opción.');
      return;
    }

    const label = normalizeLabel(draft.label, 80);
    const brand = normalizeLabel(draft.brand, 40);
    const model = normalizeLabel(draft.model, 40);
    const storeName = normalizeLabel(draft.storeName, 80);

    if (!label && !brand && !model && !storeName) {
      showToast('Indicá al menos una tienda, marca, modelo o etiqueta.');
      return;
    }

    let installments: Installments | null = null;
    if (draft.hasInstallments) {
      const count = Math.min(72, Math.max(1, parseInt(draft.installmentsCount, 10) || 1));
      const rawAmt = parsePrice(draft.installmentsAmount);
      const amount =
        !Number.isNaN(rawAmt) && rawAmt > 0
          ? rawAmt
          : Math.round((parsedPrice / count) * 100) / 100;
      if (amount > 0) {
        installments = { count, amount: Math.round(amount * 100) / 100 };
      }
    }

    const cleanOption: ItemOption = {
      id: editingOptionId ?? createId(),
      label,
      brand,
      model,
      storeName,
      storeLocation: normalizeLabel(draft.storeLocation, 120),
      price: Math.round(parsedPrice * 100) / 100,
      installments,
      purchaseUrl: normalizeUrl(draft.purchaseUrl) || '',
      rating: Math.min(5, Math.max(0, Math.round(draft.rating))),
      badge: normalizeLabel(draft.badge, 32),
      pros: normalizeLabel(draft.pros, 200),
      cons: normalizeLabel(draft.cons, 200),
      createdAt: editingOptionId
        ? (options.find((o) => o.id === editingOptionId)?.createdAt ?? Date.now())
        : Date.now(),
    };

    const nextOptions = editingOptionId
      ? options.map((o) => (o.id === editingOptionId ? cleanOption : o))
      : [...options, cleanOption];

    persistOptions(nextOptions);
    closeForm();
    showToast(editingOptionId ? 'Opción actualizada' : 'Opción agregada al comparador');
  };

  const handleDeleteOption = (id: string) => {
    const nextOptions = options.filter((o) => o.id !== id);
    const nextSelectedId = item.selectedOptionId === id ? null : (item.selectedOptionId ?? null);
    persistOptions(nextOptions, nextSelectedId);
    showToast('Opción eliminada');
  };

  const buildAppliedItem = (opt: ItemOption): Item => ({
    ...item,
    price: opt.price > 0 ? opt.price : item.price,
    installments: opt.installments,
    storeName: opt.storeName || item.storeName,
    storeLocation: opt.storeLocation || item.storeLocation,
    purchaseUrl: opt.purchaseUrl || item.purchaseUrl,
    brand: opt.brand || item.brand,
    model: opt.model || item.model,
    selectedOptionId: opt.id,
  });

  const handleChooseOption = (opt: ItemOption) => {
    const updated = buildAppliedItem(opt);
    updateItem(updated);
    setSelectedItem(updated);
    showToast(`Opción "${opt.label || opt.storeName || opt.model || 'elegida'}" aplicada al artículo`);
  };

  const handleSnapshotCurrent = () => {
    const baseOption: ItemOption = {
      id: createId(),
      label: 'Opción base',
      brand: item.brand,
      model: item.model,
      storeName: item.storeName,
      storeLocation: item.storeLocation,
      price: item.price,
      installments: item.installments,
      purchaseUrl: item.purchaseUrl,
      rating: 3,
      badge: '',
      pros: '',
      cons: '',
      createdAt: Date.now(),
    };
    persistOptions([...options, baseOption], baseOption.id);
    showToast('Datos actuales guardados como opción base');
  };

  return (
    <div className="border-t border-line pt-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ink">
            <Icon name="finance" size={14} className="text-accent" />
            Comparador de opciones ({options.length})
          </h4>
          <p className="mt-0.5 text-[0.7rem] text-muted">
            Evaluá tiendas o modelos sin inflar el presupuesto hasta elegir uno.
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {options.length === 0 && (item.price > 0 || item.storeName || item.brand) && !isAdding && (
            <button
              type="button"
              onClick={handleSnapshotCurrent}
              className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-line bg-surface-2 px-2.5 py-1.5 text-[0.7rem] font-semibold text-ink transition-colors hover:border-line-strong"
              title="Guarda los datos actuales del artículo como primera opción"
            >
              Guardar actual como base
            </button>
          )}
          {!isAdding && (
            <button
              type="button"
              onClick={openNew}
              className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-accent px-3 py-1.5 text-xs font-bold text-accent-on shadow-sm transition-all hover:brightness-110"
            >
              <Icon name="plus" size={14} />
              Agregar opción
            </button>
          )}
        </div>
      </div>

      {isAdding && (
        <form
          onSubmit={handleSaveOption}
          className="mb-4 space-y-3 rounded-2xl border border-accent/40 bg-surface-2/60 p-4 animate-in fade-in duration-150"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-ink">
              {editingOptionId ? 'Editar alternativa' : 'Nueva alternativa'}
            </span>
            <button
              type="button"
              onClick={closeForm}
              className="cursor-pointer text-xs font-semibold text-muted hover:text-ink"
            >
              Cancelar
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <input
              type="text"
              placeholder="Etiqueta (Ej. Versión Inverter / Oferta)"
              value={draft.label}
              onChange={(e) => setDraft({ ...draft, label: e.target.value })}
              className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-accent"
            />
            <input
              type="text"
              placeholder="Tienda (Ej. Mercado Libre, Frávega)"
              value={draft.storeName}
              onChange={(e) => setDraft({ ...draft, storeName: e.target.value })}
              className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-accent"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <input
              type="text"
              placeholder="Marca"
              value={draft.brand}
              onChange={(e) => setDraft({ ...draft, brand: e.target.value })}
              className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-accent"
            />
            <input
              type="text"
              placeholder="Modelo"
              value={draft.model}
              onChange={(e) => setDraft({ ...draft, model: e.target.value })}
              className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-accent"
            />
            <input
              type="text"
              inputMode="decimal"
              placeholder="Precio contado *"
              value={draft.price}
              onChange={(e) => handlePriceChange(e.target.value)}
              className="col-span-2 w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs font-bold tabular-nums text-ink outline-none focus:border-accent sm:col-span-1"
            />
          </div>

          <div className="rounded-xl border border-line bg-surface p-2.5">
            <label className="flex cursor-pointer items-center justify-between gap-2">
              <span className="text-[0.7rem] font-bold text-ink">Financiación / Cuotas</span>
              <input
                type="checkbox"
                checked={draft.hasInstallments}
                onChange={(e) => {
                  const checked = e.target.checked;
                  const parsed = parsePrice(draft.price);
                  const count = Math.max(1, parseInt(draft.installmentsCount, 10) || 3);
                  setDraft({
                    ...draft,
                    hasInstallments: checked,
                    installmentsAmount:
                      checked && !Number.isNaN(parsed) && parsed > 0
                        ? String(Math.round((parsed / count) * 100) / 100)
                        : draft.installmentsAmount,
                  });
                }}
                className="h-3.5 w-3.5 cursor-pointer accent-accent"
              />
            </label>
            {draft.hasInstallments && (
              <div className="mt-2 grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={1}
                  max={72}
                  placeholder="Cuotas"
                  value={draft.installmentsCount}
                  onChange={(e) => handleCountChange(e.target.value)}
                  className="w-full rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-xs tabular-nums text-ink outline-none focus:border-accent"
                />
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="Monto por cuota"
                  value={draft.installmentsAmount}
                  onChange={(e) => setDraft({ ...draft, installmentsAmount: e.target.value })}
                  className="w-full rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-xs tabular-nums text-ink outline-none focus:border-accent"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <input
              type="url"
              placeholder="URL del producto (https://...)"
              value={draft.purchaseUrl}
              onChange={(e) => setDraft({ ...draft, purchaseUrl: e.target.value })}
              className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-accent"
            />
            <input
              type="text"
              placeholder="Sucursal / Ubicación (opcional)"
              value={draft.storeLocation}
              onChange={(e) => setDraft({ ...draft, storeLocation: e.target.value })}
              className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-accent"
            />
          </div>

          <div className="grid grid-cols-1 items-center gap-2.5 sm:grid-cols-2">
            <div className="flex items-center justify-between rounded-xl border border-line bg-surface px-3 py-1.5">
              <span className="text-[0.7rem] font-bold text-ink-soft">Calidad:</span>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setDraft({ ...draft, rating: draft.rating === star ? 0 : star })}
                    className={`cursor-pointer px-1 text-sm font-bold transition-transform hover:scale-110 ${
                      star <= draft.rating ? 'text-medium' : 'text-muted/40'
                    }`}
                    aria-label={`${star} estrellas`}
                  >
                    ★
                  </button>
                ))}
              </div>
            </div>

            <select
              value={draft.badge}
              onChange={(e) => setDraft({ ...draft, badge: e.target.value })}
              className="w-full cursor-pointer rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-accent"
            >
              <option value="">Sin etiqueta destacada</option>
              {PRESET_BADGES.filter(Boolean).map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <input
              type="text"
              placeholder="+ Pros (Ej. Envío en 24h, 2 años garantía)"
              value={draft.pros}
              onChange={(e) => setDraft({ ...draft, pros: e.target.value })}
              className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-accent"
            />
            <input
              type="text"
              placeholder="- Contras (Ej. Sin stock en color negro)"
              value={draft.cons}
              onChange={(e) => setDraft({ ...draft, cons: e.target.value })}
              className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-accent"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={closeForm}
              className="cursor-pointer rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-muted hover:text-ink"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-3.5 py-1.5 text-xs font-bold text-accent-on shadow-sm hover:brightness-110"
            >
              <Icon name="check" size={14} />
              {editingOptionId ? 'Guardar opción' : 'Añadir'}
            </button>
          </div>
        </form>
      )}

      {options.length > 0 ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {options.map((opt) => {
            const isChosen = item.selectedOptionId === opt.id;
            const isBestCash = winners.bestCashId === opt.id;
            const isLowestInst = winners.lowestInstallmentId === opt.id;
            const isBestValue = winners.bestValueId === opt.id;
            const title =
              opt.label ||
              [opt.brand, opt.model].filter(Boolean).join(' ') ||
              opt.storeName ||
              'Alternativa';
            const subtitle = [
              opt.storeName,
              opt.storeLocation,
              opt.label ? [opt.brand, opt.model].filter(Boolean).join(' ') : '',
            ]
              .filter(Boolean)
              .join(' · ');
            const instText = formatInstallments(opt.installments);

            return (
              <div
                key={opt.id}
                className={`flex flex-col justify-between rounded-2xl border p-3.5 transition-all ${
                  isChosen
                    ? 'border-accent bg-accent-soft/25 shadow-sm'
                    : 'border-line bg-surface-2/60 hover:border-line-strong'
                }`}
              >
                <div>
                  <div className="mb-2 flex flex-wrap items-center gap-1">
                    {isChosen && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-[0.6rem] font-bold uppercase tracking-wide text-accent-on">
                        <Icon name="check" size={10} /> Elegida
                      </span>
                    )}
                    {isBestCash && (
                      <span className="rounded-full border border-low/20 bg-low-soft px-2 py-0.5 text-[0.6rem] font-bold text-low">
                        Mejor contado
                      </span>
                    )}
                    {isLowestInst && (
                      <span className="rounded-full border border-medium/20 bg-medium-soft px-2 py-0.5 text-[0.6rem] font-bold text-medium">
                        Cuota más baja
                      </span>
                    )}
                    {isBestValue && !isBestCash && (
                      <span className="rounded-full border border-high/20 bg-high-soft px-2 py-0.5 text-[0.6rem] font-bold text-high">
                        Mejor precio/calidad
                      </span>
                    )}
                    {opt.badge && (
                      <span className="rounded-full border border-line bg-surface px-2 py-0.5 text-[0.6rem] font-bold text-ink-soft">
                        {opt.badge}
                      </span>
                    )}
                  </div>

                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h5 className="truncate text-sm font-bold text-ink" title={title}>
                        {title}
                      </h5>
                      {subtitle && (
                        <p className="truncate text-[0.68rem] text-muted" title={subtitle}>
                          {subtitle}
                        </p>
                      )}
                    </div>

                    {opt.rating > 0 && (
                      <span
                        className="shrink-0 text-xs font-bold tracking-tight text-medium"
                        title={`Calidad: ${opt.rating}/5`}
                      >
                        {'★'.repeat(opt.rating)}
                        <span className="text-muted/30">{'★'.repeat(5 - opt.rating)}</span>
                      </span>
                    )}
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-baseline gap-2">
                    <span className="text-base font-bold tabular-nums text-ink">
                      {money(opt.price)}
                    </span>
                    {instText && (
                      <span className="rounded-full bg-medium-soft px-2 py-0.5 text-[0.68rem] font-semibold text-medium">
                        {instText}
                      </span>
                    )}
                  </div>

                  {(opt.pros || opt.cons) && (
                    <div className="mt-2.5 space-y-1 text-[0.68rem]">
                      {opt.pros && (
                        <p className="line-clamp-1 font-medium text-low" title={opt.pros}>
                          + {opt.pros}
                        </p>
                      )}
                      {opt.cons && (
                        <p className="line-clamp-1 font-medium text-danger" title={opt.cons}>
                          − {opt.cons}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-1.5 border-t border-line/60 pt-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleChooseOption(opt)}
                      className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[0.7rem] font-bold transition-colors ${
                        isChosen
                          ? 'bg-accent/15 text-accent-ink'
                          : 'bg-accent text-accent-on hover:brightness-110'
                      }`}
                    >
                      <Icon name="check" size={12} />
                      {isChosen ? 'Aplicada' : 'Elegir esta opción'}
                    </button>

                    {onMarkBought && !item.bought && (
                      <button
                        type="button"
                        onClick={() => onMarkBought(buildAppliedItem(opt))}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-line bg-surface px-2 py-1 text-[0.68rem] font-bold text-ink transition-colors hover:bg-surface-2"
                        title="Aplicar esta opción y registrar la compra en Finanzas"
                      >
                        Comprar
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-0.5">
                    {opt.purchaseUrl && (
                      <a
                        href={opt.purchaseUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="grid h-7 w-7 place-items-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-accent"
                        title="Abrir enlace"
                        aria-label="Abrir enlace"
                      >
                        <Icon name="globe" size={13} />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => openEdit(opt)}
                      className="grid h-7 w-7 cursor-pointer place-items-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-ink"
                      title="Editar opción"
                      aria-label="Editar opción"
                    >
                      <Icon name="edit" size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteOption(opt.id)}
                      className="grid h-7 w-7 cursor-pointer place-items-center rounded-lg text-muted transition-colors hover:bg-danger-soft hover:text-danger"
                      title="Eliminar opción"
                      aria-label="Eliminar opción"
                    >
                      <Icon name="delete" size={13} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        !isAdding && (
          <p className="rounded-2xl border border-dashed border-line bg-surface-2/50 p-4 text-center text-xs italic text-muted">
            Todavía no cargaste alternativas para este artículo.
          </p>
        )
      )}
    </div>
  );
}