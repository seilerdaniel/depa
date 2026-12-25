import type { AccountType, TransactionType } from '@/lib/types';

export const INPUT_CLASS =
  'w-full min-h-[44px] px-3 rounded-xl border border-line-strong bg-surface text-[0.95rem] text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/20 transition-colors';
export const LABEL_CLASS = 'text-xs font-bold uppercase tracking-wider text-muted';

export const TYPE_OPTIONS: { value: AccountType; label: string }[] = [
  { value: 'banco', label: 'Banco' },
  { value: 'billetera', label: 'Billetera Virtual' },
  { value: 'efectivo', label: 'Efectivo' },
  { value: 'tarjeta', label: 'Tarjeta de Crédito' },
];

export const TYPE_FILTER_OPTIONS: { id: 'all' | AccountType; label: string }[] = [
  { id: 'all', label: 'Todos los tipos' },
  { id: 'billetera', label: 'Billeteras' },
  { id: 'banco', label: 'Bancos' },
  { id: 'efectivo', label: 'Efectivo' },
  { id: 'tarjeta', label: 'Tarjetas' },
];

export const COLOR_OPTIONS: { id: string; label: string; swatch: string }[] = [
  // Tokens base del tema
  { id: 'var(--accent)', label: 'Verde Depa', swatch: 'var(--accent)' },
  { id: 'var(--low)', label: 'Menta', swatch: 'var(--low)' },
  { id: 'var(--medium)', label: 'Ámbar', swatch: 'var(--medium)' },
  { id: 'var(--high)', label: 'Naranja', swatch: 'var(--high)' },
  { id: 'var(--danger)', label: 'Rojo', swatch: 'var(--danger)' },

  // Billeteras, bancos y tonos extra
  { id: '#009EE3', label: 'Celeste Mercado Pago', swatch: '#009EE3' },
  { id: '#0284C7', label: 'Azul Océano', swatch: '#0284C7' },
  { id: '#1D4ED8', label: 'Azul Cobalto', swatch: '#1D4ED8' },
  { id: '#004481', label: 'Azul Marino (BBVA)', swatch: '#004481' },
  { id: '#6366F1', label: 'Índigo (PayPal)', swatch: '#6366F1' },
  { id: '#6C4CE6', label: 'Violeta (Brubank)', swatch: '#6C4CE6' },
  { id: '#9333EA', label: 'Púrpura', swatch: '#9333EA' },
  { id: '#C026D3', label: 'Fucsia', swatch: '#C026D3' },
  { id: '#EC4899', label: 'Rosa Intenso', swatch: '#EC4899' },
  { id: '#FA7268', label: 'Coral (Ualá)', swatch: '#FA7268' },
  { id: '#E30613', label: 'Rojo Carmesí (Santander)', swatch: '#E30613' },
  { id: '#FF6B00', label: 'Naranja (Naranja X)', swatch: '#FF6B00' },
  { id: '#F59E0B', label: 'Dorado', swatch: '#F59E0B' },
  { id: '#84CC16', label: 'Lima (Lemon)', swatch: '#84CC16' },
  { id: '#10B981', label: 'Esmeralda (USD)', swatch: '#10B981' },
  { id: '#14B8A6', label: 'Turquesa', swatch: '#14B8A6' },
  { id: '#475569', label: 'Pizarra', swatch: '#475569' },
  { id: '#1E293B', label: 'Grafito', swatch: '#1E293B' },
  { id: '#78716C', label: 'Piedra', swatch: '#78716C' },
];

export const TX_LABEL: Record<TransactionType, string> = {
  ingreso: 'Ingreso',
  gasto: 'Gasto',
  transferencia: 'Transferencia',
};

export const shortDayFormatter = new Intl.DateTimeFormat('es-AR', {
  day: '2-digit',
  month: 'short',
});

export const todayInputValue = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export type BalanceFilter = 'all' | 'positive' | 'negative';
