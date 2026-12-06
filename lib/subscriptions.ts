import type { Currency, RecurringExpense, RecurringFrequency } from './types';
import { roundMoney, toArs } from './utils';

export const SUBSCRIPTION_CATEGORY = 'Suscripciones';

export interface SubscriptionPreset {
  id: string;
  name: string;
  defaultCurrency: Currency;
  defaultTaxPercent: number;
  defaultFrequency: RecurringFrequency;
  color: string;
  hint: string;
}

export const SUBSCRIPTION_PRESETS: SubscriptionPreset[] = [
  { id: 'netflix', name: 'Netflix', defaultCurrency: 'ARS', defaultTaxPercent: 51, defaultFrequency: 'mensual', color: '#E50914', hint: 'Streaming · +51% imp.' },
  { id: 'crunchyroll', name: 'Crunchyroll', defaultCurrency: 'ARS', defaultTaxPercent: 51, defaultFrequency: 'mensual', color: '#F47521', hint: 'Anime · +51% imp.' },
  { id: 'spotify', name: 'Spotify', defaultCurrency: 'ARS', defaultTaxPercent: 51, defaultFrequency: 'mensual', color: '#1DB954', hint: 'Música · +51% imp.' },
  { id: 'youtube', name: 'YouTube Premium', defaultCurrency: 'USD', defaultTaxPercent: 51, defaultFrequency: 'mensual', color: '#FF0000', hint: 'Video/Música · USD' },
  { id: 'disney', name: 'Disney+', defaultCurrency: 'ARS', defaultTaxPercent: 0, defaultFrequency: 'mensual', color: '#113CCF', hint: 'Streaming · Final ARS' },
  { id: 'max', name: 'Max', defaultCurrency: 'ARS', defaultTaxPercent: 0, defaultFrequency: 'mensual', color: '#002BE7', hint: 'Streaming · Final ARS' },
  { id: 'prime', name: 'Prime Video', defaultCurrency: 'ARS', defaultTaxPercent: 51, defaultFrequency: 'mensual', color: '#00A8E1', hint: 'Streaming · +51% imp.' },
  { id: 'icloud', name: 'iCloud+', defaultCurrency: 'USD', defaultTaxPercent: 51, defaultFrequency: 'mensual', color: '#3B82F6', hint: 'Nube Apple · USD' },
  { id: 'google-one', name: 'Google One', defaultCurrency: 'USD', defaultTaxPercent: 51, defaultFrequency: 'mensual', color: '#4285F4', hint: 'Nube Google · USD' },
  { id: 'chatgpt', name: 'ChatGPT Plus', defaultCurrency: 'USD', defaultTaxPercent: 51, defaultFrequency: 'mensual', color: '#10A37F', hint: 'IA · USD 20' },
  { id: 'claude', name: 'Claude Pro', defaultCurrency: 'USD', defaultTaxPercent: 51, defaultFrequency: 'mensual', color: '#D97757', hint: 'IA · USD 20' },
  { id: 'gamepass', name: 'Xbox Game Pass', defaultCurrency: 'ARS', defaultTaxPercent: 51, defaultFrequency: 'mensual', color: '#107C10', hint: 'Gaming · +51% imp.' },
  { id: 'psplus', name: 'PlayStation Plus', defaultCurrency: 'USD', defaultTaxPercent: 51, defaultFrequency: 'anual', color: '#00439C', hint: 'Gaming · USD' },
  { id: 'adobe', name: 'Adobe Creative Cloud', defaultCurrency: 'USD', defaultTaxPercent: 51, defaultFrequency: 'mensual', color: '#FF0000', hint: 'Diseño · USD' },
];

export const TAX_PRESETS: { label: string; value: number; desc: string }[] = [
  { label: 'Final (0%)', value: 0, desc: 'Ya incluye impuestos' },
  { label: '+21% IVA', value: 21, desc: 'IVA servicios digitales' },
  { label: '+51% Digital', value: 51, desc: 'IVA 21% + Perc. 30%' },
  { label: '+60% Tarjeta', value: 60, desc: 'IVA + Perc. + IIBB' },
];

export function isSubscriptionExpense(expense: Pick<RecurringExpense, 'category'>): boolean {
  return expense.category.trim().toLowerCase() === 'suscripciones';
}

export function getFinalSubscriptionPrice(
  expense: Pick<RecurringExpense, 'amount' | 'taxPercent'>,
): number {
  const tax = expense.taxPercent ?? 0;
  if (tax <= 0) return roundMoney(expense.amount);
  return roundMoney(expense.amount * (1 + tax / 100));
}

export function getMonthlyProratedArs(
  expense: Pick<RecurringExpense, 'amount' | 'currency' | 'taxPercent' | 'frequency'>,
  usdRate?: number,
): number {
  const finalNative = getFinalSubscriptionPrice(expense);
  const inArs = toArs(finalNative, expense.currency ?? 'ARS', usdRate);
  if (expense.frequency === 'anual') return roundMoney(inArs / 12);
  if (expense.frequency === 'bimestral') return roundMoney(inArs / 2);
  return roundMoney(inArs);
}

export function getPresetColorForName(name: string): string | null {
  const lower = name.trim().toLowerCase();
  const match = SUBSCRIPTION_PRESETS.find((p) => lower.includes(p.name.toLowerCase()));
  return match ? match.color : null;
}