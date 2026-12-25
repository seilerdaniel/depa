'use client';

import { useEffect, useMemo, useState, type SubmitEvent } from 'react';
import { DEFAULT_USD_RATE } from '@/lib/config';
import type { FinanceValue } from '@/state/AppProvider';
import type { Account, Currency, TransactionType } from '@/lib/types';
import { parsePrice } from '@/lib/utils';
import { getTransferPreview } from './financeFx';
import { todayInputValue } from './financeUi';

interface UseMovementFormInput {
  accounts: Account[];
  usdRate?: number | null;
  addTransaction: FinanceValue['addTransaction'];
  showToast: (message: string) => void;
}

export function useMovementForm({
  accounts,
  usdRate,
  addTransaction,
  showToast,
}: UseMovementFormInput) {
  const [isOpen, setIsOpen] = useState(false);
  const [txType, setTxType] = useState<TransactionType>('gasto');
  const [txAmount, setTxAmount] = useState('');
  const [txAccountId, setTxAccountId] = useState('');
  const [txDestinationId, setTxDestinationId] = useState('');
  const [txExchangeRate, setTxExchangeRate] = useState(() =>
    String(usdRate ?? DEFAULT_USD_RATE),
  );
  const [txCategory, setTxCategory] = useState('');
  const [txDate, setTxDate] = useState(todayInputValue);
  const [txNotes, setTxNotes] = useState('');
  const [txError, setTxError] = useState('');

  const effectiveTxAccountId = useMemo(() => {
    if (txAccountId && accounts.some((a) => a.id === txAccountId)) return txAccountId;
    return accounts[0]?.id ?? '';
  }, [accounts, txAccountId]);

  const txAccountCurrency: Currency = useMemo(
    () => accounts.find((a) => a.id === effectiveTxAccountId)?.currency ?? 'ARS',
    [accounts, effectiveTxAccountId],
  );

  const txDestination = useMemo(
    () =>
      accounts.find(
        (account) => account.id === txDestinationId && account.id !== effectiveTxAccountId,
      ) ?? null,
    [accounts, txDestinationId, effectiveTxAccountId],
  );

  const txDestinationCurrency: Currency = txDestination?.currency ?? 'ARS';
  const isCrossCurrencyTransfer =
    txType === 'transferencia' &&
    !!txDestination &&
    txDestinationCurrency !== txAccountCurrency;

  const { rate: txRateValue, convertedAmount: txConvertedPreview } = getTransferPreview({
    amount: txAmount,
    rate: txExchangeRate,
    originCurrency: txAccountCurrency,
    destinationCurrency: txDestinationCurrency,
    isCrossCurrency: isCrossCurrencyTransfer,
  });

  useEffect(() => {
    const onOpenNewTx = () => {
      setTxExchangeRate(String(usdRate ?? DEFAULT_USD_RATE));
      setIsOpen(true);
    };
    window.addEventListener('depa:open-new-movement', onOpenNewTx);
    return () => window.removeEventListener('depa:open-new-movement', onOpenNewTx);
  }, [usdRate]);

  const openForAccount = (account: Account, type: TransactionType) => {
    setTxType(type);
    setTxAccountId(account.id);
    setTxDestinationId('');
    setTxAmount('');
    setTxExchangeRate(String(usdRate ?? DEFAULT_USD_RATE));
    setTxCategory('');
    setTxNotes('');
    setTxDate(todayInputValue());
    setTxError('');
    setIsOpen(true);
    window.setTimeout(() => {
      document
        .getElementById('finance-movement-form')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  };

  const toggleOpen = () => {
    if (!isOpen) {
      setTxExchangeRate(String(usdRate ?? DEFAULT_USD_RATE));
    }
    setIsOpen(!isOpen);
  };

  const close = () => setIsOpen(false);

  const changeType = (nextType: TransactionType) => {
    setTxType(nextType);
    if (nextType === 'transferencia') {
      setTxExchangeRate(String(usdRate ?? DEFAULT_USD_RATE));
    }
    setTxError('');
  };

  const changeAccount = (nextAccountId: string) => {
    setTxAccountId(nextAccountId);
    if (txDestinationId === nextAccountId) setTxDestinationId('');
    setTxExchangeRate(String(usdRate ?? DEFAULT_USD_RATE));
    setTxError('');
  };

  const changeDestination = (nextDestinationId: string) => {
    setTxDestinationId(nextDestinationId);
    setTxExchangeRate(String(usdRate ?? DEFAULT_USD_RATE));
    setTxError('');
  };

  const handleSubmit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setTxError('');
    const amount = parsePrice(txAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setTxError('Ingresá un monto mayor a 0.');
      return;
    }
    if (!effectiveTxAccountId) {
      setTxError('Seleccioná una cuenta.');
      return;
    }
    if (txType === 'transferencia') {
      if (!txDestination) return setTxError('Seleccioná la cuenta de destino.');
      if (txDestination.id === effectiveTxAccountId) {
        return setTxError('La cuenta de destino debe ser distinta a la de origen.');
      }
      if (isCrossCurrencyTransfer) {
        if (txRateValue === null) {
          return setTxError('Ingresá un tipo de cambio mayor a 0.');
        }
        if (txConvertedPreview === null) {
          return setTxError('El monto convertido debe ser mayor a 0.');
        }
      }
    }

    const success = addTransaction({
      accountId: effectiveTxAccountId,
      destinationAccountId: txType === 'transferencia' ? txDestination?.id ?? null : null,
      exchangeRate: isCrossCurrencyTransfer ? txRateValue : null,
      type: txType,
      amount,
      date: new Date(`${txDate}T12:00:00`).getTime(),
      category: txCategory.trim(),
      notes: txNotes.trim(),
      linkedItemId: null,
    });

    if (success) {
      setTxAmount('');
      setTxCategory('');
      setTxNotes('');
      setTxExchangeRate(String(usdRate ?? DEFAULT_USD_RATE));
      setIsOpen(false);
      showToast('Movimiento registrado');
    } else {
      setTxError('No se pudo registrar el movimiento.');
    }
  };

  return {
    isOpen,
    txType,
    txAmount,
    txAccountId,
    txDestinationId,
    txExchangeRate,
    txCategory,
    txDate,
    txNotes,
    txError,
    effectiveTxAccountId,
    txAccountCurrency,
    txDestination,
    txDestinationCurrency,
    isCrossCurrencyTransfer,
    txRateValue,
    txConvertedPreview,
    setTxAmount,
    setTxExchangeRate,
    setTxCategory,
    setTxDate,
    setTxNotes,
    setTxError,
    openForAccount,
    toggleOpen,
    close,
    changeType,
    changeAccount,
    changeDestination,
    handleSubmit,
  };
}

export type MovementFormController = ReturnType<typeof useMovementForm>;
