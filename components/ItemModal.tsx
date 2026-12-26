'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useData, useFinance, useUI } from '@/state/AppProvider';
import { PRIORITY_MAP } from '@/lib/config';
import {
  createId,
  formatMonth,
  moneyWithCurrency,
  normalizeProductUrl,
  parsePriceInput,
  roundMoney,
} from '@/lib/utils';
import { useResolvedImageSrc } from '@/lib/nativeImages';
import type { Item, ItemOption } from '@/lib/types';
import { Icon } from './Icon';

const dateFormatter = new Intl.DateTimeFormat('es-AR', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

interface ItemModalContentProps {
  item: Item;
  onClose: () => void;
}

function ItemModalContent({ item, onClose }: ItemModalContentProps) {
  const { updateItem, toggleBought, removeItem, setWishlist } = useData();
  const { accounts } = useFinance();
  const { setEditingItem, setBuyPromptItemId } = useUI();

  const dialogRef = useRef<HTMLDivElement>(null);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [newOptionLabel, setNewOptionLabel] = useState('');
  const [newOptionPrice, setNewOptionPrice] = useState('');
  const [newOptionUrl, setNewOptionUrl] = useState('');
  const [newOptionInstallments, setNewOptionInstallments] = useState('');

  const options = useMemo(() => item.options ?? [], [item.options]);
  const selectedOptionId = item.selectedOptionId ?? null;

  const selectedOption = useMemo(
    () => options.find((o) => o.id === selectedOptionId) ?? null,
    [options, selectedOptionId],
  );

  const effectivePrice = selectedOption ? selectedOption.price : item.price;
  const effectiveShipping = roundMoney(item.shippingCost ?? 0);
  const quantity = item.quantity && item.quantity > 1 ? item.quantity : 1;
  const lineTotal = roundMoney(effectivePrice * quantity + effectiveShipping);

  const resolvedImageSrc = useResolvedImageSrc(item.imageData, item.imageUrl);
  const resolvedUrl = normalizeProductUrl(selectedOption?.purchaseUrl || item.purchaseUrl);

  useEffect(() => {
    dialogRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleToggleBought = () => {
    const nextBought = !item.bought;
    if (nextBought && accounts.length > 0) {
      setBuyPromptItemId(item.id);
      onClose();
      return;
    }
    toggleBought(item.id, nextBought, null);
  };

  const handleEdit = () => {
    setEditingItem(item);
    onClose();
  };

  const handleDelete = () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    removeItem(item.id);
    onClose();
  };

  const handleSelectOption = (optionId: string | null) => {
    updateItem({
      ...item,
      selectedOptionId: optionId,
    });
  };

  const handleAddOption = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newOptionLabel.trim();
    if (!label) return;

    const price = parsePriceInput(newOptionPrice);
    const purchaseUrl = normalizeProductUrl(newOptionUrl.trim());
    const parsedInstallments = parseInt(newOptionInstallments, 10);
    const installments =
      Number.isFinite(parsedInstallments) && parsedInstallments >= 2
        ? {
            count: parsedInstallments,
            amount: price > 0 ? roundMoney(price / parsedInstallments) : 0,
          }
        : null;

    const created: ItemOption = {
      id: createId(),
      label,
      brand: '',
      model: '',
      storeName: '',
      storeLocation: '',
      price,
      installments,
      purchaseUrl,
      rating: 0,
      badge: '',
      pros: '',
      cons: '',
      createdAt: Date.now(),
    };

    const nextOptions = [...options, created];
    updateItem({
      ...item,
      options: nextOptions,
      selectedOptionId: selectedOptionId ?? created.id,
    });

    setNewOptionLabel('');
    setNewOptionPrice('');
    setNewOptionUrl('');
    setNewOptionInstallments('');
  };

  const handleRemoveOption = (optionId: string) => {
    const nextOptions = options.filter((o) => o.id !== optionId);
    const nextSelected = selectedOptionId === optionId ? null : selectedOptionId;
    updateItem({
      ...item,
      options: nextOptions,
      selectedOptionId: nextSelected,
    });
  };

  const priorityMeta = PRIORITY_MAP.get(item.priority);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="item-modal-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-2xl outline-none"
      >
        <header className="flex items-start justify-between gap-4 border-b border-line p-5 sm:px-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-[0.7rem] font-semibold text-muted">
                {item.category}
              </span>
              {item.subcategory && (
                <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-[0.7rem] font-medium text-muted">
                  {item.subcategory}
                </span>
              )}
              {priorityMeta && (
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[0.7rem] font-bold ${
                    item.priority === 'alta'
                      ? 'bg-danger-soft text-danger'
                      : item.priority === 'media'
                        ? 'bg-medium-soft text-medium'
                        : 'bg-low-soft text-low'
                  }`}
                >
                  {priorityMeta.label}
                </span>
              )}
              {item.bought && (
                <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-0.5 text-[0.7rem] font-bold text-accent-ink">
                  <Icon name="check" size={11} /> Comprado
                </span>
              )}
              {item.wishlist && (
                <span className="rounded-full bg-surface-3 px-2.5 py-0.5 text-[0.7rem] font-semibold text-muted">
                  Wishlist
                </span>
              )}
            </div>

            <h2 id="item-modal-title" className="mt-2 text-lg font-bold text-ink">
              {item.name}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar detalle"
            className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-full border border-line bg-surface-2 text-muted transition-colors hover:text-ink"
          >
            <Icon name="cancel" size={16} />
          </button>
        </header>

        <div className="flex-1 space-y-6 overflow-y-auto p-5 sm:px-6">
          {resolvedImageSrc && (
            <div className="aspect-[16/9] w-full overflow-hidden rounded-2xl border border-line bg-surface-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={resolvedImageSrc}
                alt={item.name}
                className="h-full w-full object-cover"
              />
            </div>
          )}

          {/* PRECIO Y RESUMEN */}
          <div className="grid grid-cols-2 gap-3 rounded-2xl border border-line bg-surface-2/40 p-4 sm:grid-cols-4">
            <div>
              <p className="text-[0.65rem] font-bold uppercase tracking-wider text-muted">
                Precio unitario
              </p>
              <p className="mt-1 text-base font-bold tabular-nums text-ink">
                {moneyWithCurrency(effectivePrice, item.currency ?? 'ARS')}
              </p>
              {selectedOption && (
                <p className="mt-0.5 truncate text-[0.68rem] text-accent-ink">
                  Opción: {selectedOption.label}
                </p>
              )}
            </div>

            <div>
              <p className="text-[0.65rem] font-bold uppercase tracking-wider text-muted">
                Cantidad
              </p>
              <p className="mt-1 text-base font-bold tabular-nums text-ink">{quantity}</p>
            </div>

            <div>
              <p className="text-[0.65rem] font-bold uppercase tracking-wider text-muted">
                Envío
              </p>
              <p className="mt-1 text-base font-bold tabular-nums text-ink">
                {effectiveShipping > 0
                  ? moneyWithCurrency(effectiveShipping, item.currency ?? 'ARS')
                  : 'Gratis / s/d'}
              </p>
            </div>

            <div>
              <p className="text-[0.65rem] font-bold uppercase tracking-wider text-muted">
                Total estimado
              </p>
              <p className="mt-1 text-base font-extrabold tabular-nums text-accent-ink">
                {moneyWithCurrency(lineTotal, item.currency ?? 'ARS')}
              </p>
            </div>
          </div>

          {/* CUOTAS Y MES */}
          {(item.installments || item.purchaseMonth || item.createdAt || resolvedUrl) && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface-2/25 px-4 py-3 text-xs">
              <div className="flex flex-wrap items-center gap-4 text-muted">
                {item.installments && (
                  <span>
                    <strong className="text-ink">{item.installments.count} cuotas</strong> de{' '}
                    <strong className="tabular-nums text-ink">
                      {moneyWithCurrency(item.installments.amount, item.currency ?? 'ARS')}
                    </strong>
                  </span>
                )}
                {item.purchaseMonth && (
                  <span>
                    Mes estimado:{' '}
                    <strong className="text-ink">{formatMonth(item.purchaseMonth)}</strong>
                  </span>
                )}
                {item.createdAt && (
                  <span>
                    Agregado:{' '}
                    <strong className="text-ink">
                      {dateFormatter.format(new Date(item.createdAt))}
                    </strong>
                  </span>
                )}
              </div>

              {resolvedUrl && (
                <a
                  href={resolvedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-1.5 font-semibold text-accent hover:bg-surface-2"
                >
                  <Icon name="globe" size={13} /> Ver publicación
                </a>
              )}
            </div>
          )}

          {/* ESPECIFICACIONES Y TIENDA */}
          {(item.storeName ||
            item.storeLocation ||
            item.brand ||
            item.model ||
            item.color ||
            item.dimensions ||
            item.warranty ||
            item.orderNumber ||
            item.person ||
            item.environment) && (
            <div className="grid grid-cols-2 gap-3 rounded-2xl border border-line bg-surface p-4 text-xs sm:grid-cols-3">
              {item.person && (
                <div>
                  <span className="block text-[0.65rem] font-bold uppercase text-muted">
                    Persona
                  </span>
                  <span className="font-semibold text-ink">{item.person}</span>
                </div>
              )}
              {item.environment && (
                <div>
                  <span className="block text-[0.65rem] font-bold uppercase text-muted">
                    Ambiente
                  </span>
                  <span className="font-semibold text-ink">{item.environment}</span>
                </div>
              )}
              {item.storeName && (
                <div>
                  <span className="block text-[0.65rem] font-bold uppercase text-muted">
                    Tienda
                  </span>
                  <span className="font-semibold text-ink">{item.storeName}</span>
                </div>
              )}
              {item.storeLocation && (
                <div>
                  <span className="block text-[0.65rem] font-bold uppercase text-muted">
                    Ubicación
                  </span>
                  <span className="font-semibold text-ink">{item.storeLocation}</span>
                </div>
              )}
              {item.brand && (
                <div>
                  <span className="block text-[0.65rem] font-bold uppercase text-muted">
                    Marca
                  </span>
                  <span className="font-semibold text-ink">{item.brand}</span>
                </div>
              )}
              {item.model && (
                <div>
                  <span className="block text-[0.65rem] font-bold uppercase text-muted">
                    Modelo
                  </span>
                  <span className="font-semibold text-ink">{item.model}</span>
                </div>
              )}
              {item.color && (
                <div>
                  <span className="block text-[0.65rem] font-bold uppercase text-muted">
                    Color
                  </span>
                  <span className="font-semibold text-ink">{item.color}</span>
                </div>
              )}
              {item.dimensions && (
                <div>
                  <span className="block text-[0.65rem] font-bold uppercase text-muted">
                    Medidas (cm)
                  </span>
                  <span className="font-semibold tabular-nums text-ink">
                    {[
                      item.dimensions.width ?? '—',
                      item.dimensions.height ?? '—',
                      item.dimensions.depth ?? '—',
                    ].join(' × ')}
                  </span>
                </div>
              )}
              {item.warranty && (
                <div>
                  <span className="block text-[0.65rem] font-bold uppercase text-muted">
                    Garantía
                  </span>
                  <span className="font-semibold text-ink">{item.warranty} meses</span>
                </div>
              )}
              {item.orderNumber && (
                <div>
                  <span className="block text-[0.65rem] font-bold uppercase text-muted">
                    N° de pedido
                  </span>
                  <span className="font-semibold text-ink">{item.orderNumber}</span>
                </div>
              )}
            </div>
          )}

          {item.notes && (
            <div className="rounded-2xl border border-line bg-surface-2/30 p-4">
              <p className="text-[0.65rem] font-bold uppercase tracking-wider text-muted">
                Notas
              </p>
              <p className="mt-1.5 whitespace-pre-line text-sm text-ink">{item.notes}</p>
            </div>
          )}

          {/* OPCIONES / ALTERNATIVAS DE COMPRA */}
          <div className="space-y-3 rounded-2xl border border-line bg-surface-2/25 p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
                Opciones / cotizaciones ({options.length})
              </h3>
              {selectedOptionId && (
                <button
                  type="button"
                  onClick={() => handleSelectOption(null)}
                  className="cursor-pointer text-[0.7rem] font-semibold text-muted hover:text-ink"
                >
                  Usar precio base del artículo
                </button>
              )}
            </div>

            {options.length > 0 && (
              <div className="space-y-2">
                {options.map((opt) => {
                  const isSelected = opt.id === selectedOptionId;
                  const optUrl = normalizeProductUrl(opt.purchaseUrl);
                  return (
                    <div
                      key={opt.id}
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-xs transition-colors ${
                        isSelected
                          ? 'border-accent bg-accent-soft/40'
                          : 'border-line bg-surface'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectOption(isSelected ? null : opt.id)}
                        className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
                      >
                        <span
                          className={`grid h-4 w-4 shrink-0 place-items-center rounded-full border ${
                            isSelected
                              ? 'border-accent bg-accent text-accent-on'
                              : 'border-line-strong'
                          }`}
                        >
                          {isSelected && <Icon name="check" size={10} />}
                        </span>
                        <span className="truncate font-bold text-ink">{opt.label}</span>
                        {opt.installments && (
                          <span className="rounded-md bg-surface-2 px-1.5 py-0.5 text-[0.65rem] font-semibold text-muted">
                            {opt.installments.count} cuotas
                          </span>
                        )}
                      </button>

                      <div className="flex items-center gap-2">
                        <span className="font-bold tabular-nums text-ink">
                          {moneyWithCurrency(opt.price, item.currency ?? 'ARS')}
                        </span>
                        {optUrl && (
                          <a
                            href={optUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-lg border border-line bg-surface-2 p-1.5 text-muted hover:text-ink"
                            title="Abrir enlace"
                          >
                            <Icon name="globe" size={12} />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveOption(opt.id)}
                          aria-label={`Eliminar opción ${opt.label}`}
                          className="cursor-pointer rounded-lg p-1.5 text-muted hover:bg-danger-soft hover:text-danger"
                        >
                          <Icon name="delete" size={12} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <form
              onSubmit={handleAddOption}
              className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-6"
            >
              <input
                type="text"
                value={newOptionLabel}
                onChange={(e) => setNewOptionLabel(e.target.value)}
                placeholder="Tienda / variante"
                className="rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink sm:col-span-2"
              />
              <input
                type="text"
                inputMode="decimal"
                value={newOptionPrice}
                onChange={(e) => setNewOptionPrice(e.target.value)}
                placeholder="Precio"
                className="rounded-xl border border-line bg-surface px-3 py-2 text-xs tabular-nums text-ink"
              />
              <input
                type="number"
                min={2}
                max={60}
                value={newOptionInstallments}
                onChange={(e) => setNewOptionInstallments(e.target.value)}
                placeholder="Cuotas"
                className="rounded-xl border border-line bg-surface px-3 py-2 text-xs tabular-nums text-ink"
              />
              <button
                type="submit"
                className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-xl bg-surface-3 px-3 py-2 text-xs font-bold text-ink hover:bg-accent hover:text-accent-on transition-colors sm:col-span-2"
              >
                <Icon name="plus" size={13} /> Agregar
              </button>
              <input
                type="url"
                value={newOptionUrl}
                onChange={(e) => setNewOptionUrl(e.target.value)}
                placeholder="URL opcional (https://...)"
                className="rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink sm:col-span-6"
              />
            </form>
          </div>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-surface-2/40 p-4 sm:px-6">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDelete}
              onBlur={() => setConfirmDelete(false)}
              className={`inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition-colors ${
                confirmDelete
                  ? 'bg-danger text-white'
                  : 'border border-line bg-surface text-danger hover:bg-danger-soft'
              }`}
            >
              <Icon name="delete" size={14} />
              <span>{confirmDelete ? 'Confirmar eliminar' : 'Eliminar'}</span>
            </button>

            <button
              type="button"
              onClick={handleEdit}
              className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-xs font-bold text-ink transition-colors hover:bg-surface-2"
            >
              <Icon name="edit" size={14} />
              <span>Editar</span>
            </button>

            <button
              type="button"
              onClick={() => setWishlist(item.id, !item.wishlist)}
              aria-pressed={item.wishlist}
              className={`inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition-colors ${
                item.wishlist
                  ? 'border-accent/40 bg-accent-soft text-accent-ink'
                  : 'border-line bg-surface text-muted hover:text-ink'
              }`}
            >
              <Icon name="wishlist" size={14} />
              <span>{item.wishlist ? 'Quitar de favoritos' : 'Guardar en favoritos'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleToggleBought}
            className={`inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-bold transition-colors ${
              item.bought
                ? 'border border-line bg-surface text-muted hover:text-ink'
                : 'bg-accent text-accent-on hover:brightness-105'
            }`}
          >
            <Icon name="check" size={14} />
            <span>{item.bought ? 'Marcar como pendiente' : 'Marcar como comprado'}</span>
          </button>
        </footer>
      </div>
    </div>
  );
}

export function ItemModal() {
  const { items } = useData();
  const { selectedItem, setSelectedItem } = useUI();

  const closeModal = useCallback(() => {
    setSelectedItem(null);
  }, [setSelectedItem]);

  const item = useMemo(
    () => (selectedItem ? items.find((entry) => entry.id === selectedItem.id) ?? null : null),
    [items, selectedItem],
  );

  if (!selectedItem || !item) return null;

  return <ItemModalContent key={item.id} item={item} onClose={closeModal} />;
}