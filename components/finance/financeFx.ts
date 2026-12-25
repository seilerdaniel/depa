import { convertCurrency, parsePrice } from '@/lib/utils';
import type { Account, Currency, Transaction } from '@/lib/types';

export const parsePositiveRate = (raw: string): number | null => {
  const parsed = parsePrice(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

export interface TransferPreviewInput {
  amount: string;
  rate: string;
  originCurrency: Currency;
  destinationCurrency: Currency;
  isCrossCurrency: boolean;
}

export function getTransferPreview({
  amount,
  rate,
  originCurrency,
  destinationCurrency,
  isCrossCurrency,
}: TransferPreviewInput): { rate: number | null; convertedAmount: number | null } {
  const rateValue = parsePositiveRate(rate);
  const parsedAmount = parsePrice(amount);
  const converted =
    isCrossCurrency &&
    rateValue !== null &&
    Number.isFinite(parsedAmount) &&
    parsedAmount > 0
      ? convertCurrency(parsedAmount, originCurrency, destinationCurrency, rateValue)
      : null;

  return {
    rate: rateValue,
    convertedAmount:
      converted !== null && Number.isFinite(converted) && converted > 0
        ? converted
        : null,
  };
}

export interface CrossCurrencyTransferMeta {
  credited: number;
  originCurrency: Currency;
  destCurrency: Currency;
}

export function getCrossCurrencyTransferMeta(
  transaction: Transaction,
  originAccount: Account | undefined,
  destinationAccount: Account | undefined,
): CrossCurrencyTransferMeta | null {
  if (transaction.type !== 'transferencia' || !destinationAccount) return null;

  const originCurrency = originAccount?.currency ?? 'ARS';
  const destCurrency = destinationAccount.currency ?? 'ARS';
  if (destCurrency === originCurrency) return null;
  if (
    typeof transaction.destinationAmount !== 'number' ||
    !Number.isFinite(transaction.destinationAmount) ||
    transaction.destinationAmount <= 0
  ) {
    return null;
  }

  return {
    credited: transaction.destinationAmount,
    originCurrency,
    destCurrency,
  };
}
