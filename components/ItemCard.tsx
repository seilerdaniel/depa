'use client';

import { memo, useMemo, useState } from 'react';
import { useData, usePurchasePayment, useUI } from '@/state/AppProvider';
import {
  moneyWithCurrency,
  formatDimensions,
  formatInstallments,
  formatMonth,
  getInstallmentStatus,
  formatInstallmentProgress,
  currentMonthKey,
} from '@/lib/utils';
import { useResolvedImageSrc } from '@/lib/nativeImages';
import { PRIORITY } from '@/lib/config';
import type { Item } from '@/lib/types';
import { Icon } from './Icon';

const CATEGORY_ICONS: Record<string, string> = {
  'Electrodomésticos grandes': 'finance',
  'Pequeños electrodomésticos': 'finance',
  'Muebles de cocina': 'store',
  'Muebles de baño': 'store',
  'Muebles de dormitorio': 'brand',
  'Otros': 'list',
};

const PRIO_TONES: Record<Item['priority'], { border: string; badge: string }> = {
  urgente: {
    border: 'border-t-urgent',
    badge: 'bg-urgent-soft text-urgent border border-urgent/20',
  },
  alta: {
    border: 'border-t-high',
    badge: 'bg-high-soft text-high border border-high/20',
  },
  media: {
    border: 'border-t-medium',
    badge: 'bg-medium-soft text-medium border border-medium/20',
  },
  baja: {
    border: 'border-t-low',
    badge: 'bg-low-soft text-low border border-low/20',
  },
};

interface ItemCardProps {
  item: Item;
  wishlistMode: boolean;
}

function ItemCardBase({ item, wishlistMode }: ItemCardProps) {
  const { removeItem, toggleBought, setWishlist } = useData();
  const { setView, setEditingItem, setSelectedItem } = useUI();
  const payment = usePurchasePayment(item);

  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const tone = PRIO_TONES[item.priority];
  const src = useResolvedImageSrc(item.imageData, item.imageUrl);
  const showImage = src.length > 0 && failedSrc !== src;
  const dims = formatDimensions(item.dimensions);
  const installments = formatInstallments(item.installments);
  const catIcon = CATEGORY_ICONS[item.category] || 'list';
  const identity = [item.brand, item.model, item.color].filter(Boolean).join(' · ');
  const optionsCount = item.options?.length ?? 0;

  const installmentStatus = useMemo(
    () => getInstallmentStatus(item.installments, currentMonthKey()),
    [item.installments],
  );
  const progress = formatInstallmentProgress(installmentStatus);

  const placeText = [item.storeName, item.storeLocation].filter(Boolean).join(' · ');
  const metaLine = [placeText, dims].filter(Boolean).join(' · ');

  const moveToList = () => {
    if (setWishlist(item.id, false)) setView('list');
  };

  const handleEdit = () => {
    setEditingItem(item);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <li
      className={`flex flex-col overflow-hidden border border-line ${tone.border} border-t-[3px] rounded-2xl bg-surface transition-all duration-200 group hover:border-accent/40 hover:shadow-soft min-w-0`}
    >
      {/* IMAGEN CON CLICK PARA ABRIR MODAL */}
      <div
        onClick={() => setSelectedItem(item)}
        className="relative cursor-pointer aspect-[16/9] overflow-hidden bg-surface-2 border-b border-line"
      >
        {showImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt={`Imagen de ${item.name}`}
            loading="lazy"
            className={`w-full h-full object-cover transition-transform duration-500 group-hover:scale-105 ${
              item.bought && !wishlistMode ? 'grayscale opacity-50' : ''
            }`}
            onError={() => setFailedSrc(src)}
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 px-3 text-center">
            <Icon name={catIcon} size={28} className="text-muted opacity-40" />
            <span
              className="max-w-full truncate text-[0.65rem] font-semibold uppercase tracking-wide text-muted"
              title={item.category}
            >
              {item.category}
            </span>
          </div>
        )}

        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            setSelectedItem(item);
          }}
          aria-label={`Ver detalles de ${item.name}`}
          className="absolute inset-0 flex cursor-pointer items-center justify-center bg-black/0 transition-colors group-hover:bg-black/10 focus-visible:bg-black/10 focus-visible:outline-none"
        >
          <span className="translate-y-1 rounded-full bg-surface/90 px-3 py-1.5 text-xs font-bold text-ink opacity-0 shadow-sm transition-all group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:translate-y-0 group-focus-within:opacity-100">
            Ver detalles
          </span>
        </button>

        {item.bought && !wishlistMode && (
          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-white/90 text-low text-[0.6rem] font-bold uppercase tracking-wider shadow-sm z-10">
            Comprado
          </span>
        )}
      </div>

      {/* CUERPO */}
      <div className="flex flex-1 flex-col gap-1.5 px-4 pt-3 pb-2 min-w-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[0.6rem] font-bold uppercase tracking-wide ${tone.badge}`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-current" />
            {PRIORITY[item.priority]?.label ?? 'Media'}
          </span>

          <span
            className="flex items-center gap-1 text-[0.65rem] text-muted truncate max-w-[110px]"
            title={item.category}
          >
            <Icon name={catIcon} size={10} />
            {item.category}
          </span>

          {item.purchaseMonth && (
            <span className="ml-auto text-[0.6rem] font-bold text-accent-ink bg-accent-soft px-1.5 py-0.5 rounded-full shrink-0 capitalize">
              {formatMonth(item.purchaseMonth)}
            </span>
          )}
        </div>

        <h3
          className={`text-sm font-semibold leading-tight line-clamp-2 mt-0.5 ${
            item.bought && !wishlistMode ? 'text-muted line-through' : 'text-ink'
          }`}
          title={item.name}
        >
          {item.name}
        </h3>

        {identity && (
          <p className="text-[0.65rem] text-muted truncate" title={identity}>
            {identity}
          </p>
        )}

        {item.subcategory && (
          <p className="text-[0.65rem] text-muted truncate" title={item.subcategory}>
            {item.subcategory}
          </p>
        )}

        {metaLine && (
          <p className="text-[0.65rem] text-muted truncate" title={metaLine}>
            {metaLine}
          </p>
        )}

        {item.notes && (
          <p className="text-[0.65rem] text-muted italic line-clamp-1">
            &ldquo;{item.notes}&rdquo;
          </p>
        )}

        <div className="flex items-end justify-between flex-wrap gap-1 mt-auto pt-2">
          <div className="flex flex-col gap-1 min-w-0">
            <span
              className={`text-base font-bold tabular-nums tracking-tight ${
                item.bought && !wishlistMode ? 'text-muted' : 'text-ink'
              }`}
            >
              {moneyWithCurrency(item.price, item.currency ?? 'ARS')}
            </span>

            <div className="flex flex-wrap items-center gap-1">
              {installments && (
                <span className="inline-flex w-fit items-center gap-1 px-1.5 py-0.5 rounded-full bg-medium-soft text-medium text-[0.6rem] font-bold">
                  {installments}
                </span>
              )}
              {progress && (
                <span
                  className={`inline-flex w-fit items-center gap-1 px-1.5 py-0.5 rounded-full text-[0.6rem] font-bold ${
                    installmentStatus?.finished ? 'bg-surface-2 text-muted' : 'bg-high-soft text-high'
                  }`}
                >
                  <Icon name="calendar" size={9} />
                  {progress}
                </span>
              )}
              {optionsCount > 0 && (
                <span className="inline-flex w-fit items-center gap-1 px-1.5 py-0.5 rounded-full bg-surface-2 border border-line text-ink-soft text-[0.6rem] font-bold">
                  {optionsCount} {optionsCount === 1 ? 'opción' : 'opciones'}
                </span>
              )}
            </div>

            {payment && (
              <span
                className={`inline-flex w-fit max-w-full items-center gap-1 rounded-full px-1.5 py-0.5 text-[0.6rem] font-semibold ${
                  payment === 'Pagado con cuenta eliminada' || payment === 'Sin cuenta vinculada'
                    ? 'bg-surface-2 text-muted'
                    : 'bg-accent-soft text-accent-ink'
                }`}
                title={payment}
              >
                <Icon name="wallet" size={9} className="shrink-0" />
                <span className="truncate">{payment}</span>
              </span>
            )}
          </div>

          {item.purchaseUrl && (
            <a
              href={item.purchaseUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-surface-2 border border-line-strong text-ink text-[0.65rem] font-semibold hover:bg-accent-soft hover:border-accent hover:text-accent transition-colors shrink-0"
            >
              <Icon name="globe" size={10} /> Ir
            </a>
          )}
        </div>
      </div>

      {/* FOOTER */}
      <div className="flex items-center justify-between gap-1 px-4 pb-3 pt-2 border-t border-line/50 min-w-0">
        {!wishlistMode ? (
          <label className="inline-flex items-center gap-1.5 text-[0.7rem] font-semibold text-muted cursor-pointer hover:text-ink group/check shrink-0 select-none">
            <input
              type="checkbox"
              checked={item.bought}
              onChange={(e) => toggleBought(item.id, e.target.checked)}
              className="sr-only peer"
            />
            <span className="grid place-items-center w-4 h-4 border-[1.5px] border-line-strong rounded bg-surface text-accent-on peer-checked:bg-accent peer-checked:border-accent group-hover/check:border-accent transition-colors">
              <Icon
                name="check"
                size={10}
                className={`transition-all ${item.bought ? 'opacity-100 scale-100' : 'opacity-0 scale-50'}`}
              />
            </span>
            <span>Comprado</span>
          </label>
        ) : (
          <button
            type="button"
            onClick={moveToList}
            className="text-[0.65rem] font-semibold text-accent hover:underline flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <Icon name="list" size={12} /> Mover
          </button>
        )}

        <div className="flex items-center gap-0.5 ml-auto opacity-60 group-hover:opacity-100 transition-opacity shrink-0">
          <button
            type="button"
            onClick={handleEdit}
            className="grid place-items-center w-7 h-7 rounded-md text-muted hover:bg-surface-2 hover:text-ink cursor-pointer"
            title="Editar"
            aria-label={`Editar ${item.name}`}
          >
            <Icon name="edit" size={13} />
          </button>

          {!wishlistMode && (
            <button
              type="button"
              onClick={() => setWishlist(item.id, true)}
              className="grid place-items-center w-7 h-7 rounded-md text-muted hover:bg-accent-soft hover:text-accent-ink cursor-pointer"
              title="Guardar en wishlist"
              aria-label={`Guardar ${item.name} en la wishlist`}
            >
              <Icon name="wishlist" size={13} />
            </button>
          )}

          <button
            type="button"
            onClick={() => removeItem(item.id)}
            className="grid place-items-center w-7 h-7 rounded-md text-muted hover:bg-danger-soft hover:text-danger cursor-pointer"
            title="Eliminar"
            aria-label={`Eliminar ${item.name}`}
          >
            <Icon name="delete" size={13} />
          </button>
        </div>
      </div>
    </li>
  );
}

export const ItemCard = memo(ItemCardBase);