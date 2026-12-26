'use client';

import { DEFAULT_USD_RATE } from '@/lib/config';
import type { Account, TransactionType } from '@/lib/types';
import { money, moneyWithCurrency, sortAccountsByFavorite } from '@/lib/utils';
import { Icon } from '../Icon';
import { INPUT_CLASS, LABEL_CLASS, TX_LABEL } from './financeUi';
import type { MovementFormController } from './useMovementForm';

interface MovementFormProps {
  controller: MovementFormController;
  accounts: Account[];
  usdRate?: number | null;
}

export function MovementForm({ controller, accounts, usdRate }: MovementFormProps) {
  const {
    txType,
    txAmount,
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
    close,
    changeType,
    changeAccount,
    changeDestination,
    handleSubmit,
  } = controller;

  return (
    <form
      id="finance-movement-form"
      onSubmit={handleSubmit}
      className="mb-6 grid gap-4 rounded-2xl border border-line bg-surface-2/60 p-4 animate-in fade-in duration-200"
    >
      <div className="grid grid-cols-3 gap-2 rounded-xl border border-line bg-surface p-1">
        {(['gasto', 'ingreso', 'transferencia'] as TransactionType[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => changeType(t)}
            className={`min-h-[38px] rounded-lg text-xs font-bold transition-colors ${
              txType === t ? 'bg-surface-2 text-ink shadow-sm' : 'text-muted hover:text-ink'
            }`}
          >
            {TX_LABEL[t]}
          </button>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <label htmlFor="tx-amount" className={LABEL_CLASS}>
            {txType === 'transferencia' ? `Monto en ${txAccountCurrency}` : 'Monto'}
          </label>
          <input
            id="tx-amount"
            type="text"
            inputMode="decimal"
            value={txAmount}
            onChange={(e) => {
              setTxAmount(e.target.value);
              setTxError('');
            }}
            placeholder="0"
            className={INPUT_CLASS}
            required
          />
        </div>
        <div className="grid gap-1.5">
          <label htmlFor="tx-date" className={LABEL_CLASS}>
            Fecha
          </label>
          <input
            id="tx-date"
            type="date"
            value={txDate}
            onChange={(e) => setTxDate(e.target.value)}
            className={INPUT_CLASS}
            required
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <label htmlFor="tx-account" className={LABEL_CLASS}>
            {txType === 'transferencia' ? 'Cuenta origen' : 'Cuenta'}
          </label>
          <select
            id="tx-account"
            value={effectiveTxAccountId}
            onChange={(e) => changeAccount(e.target.value)}
            className={`${INPUT_CLASS} appearance-none cursor-pointer`}
          >
            {sortAccountsByFavorite(accounts).map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} · {moneyWithCurrency(a.balance, a.currency ?? 'ARS')}
              </option>
            ))}
          </select>
        </div>
        {txType === 'transferencia' ? (
          <div className="grid gap-1.5">
            <label htmlFor="tx-destination" className={LABEL_CLASS}>
              Cuenta destino
            </label>
            <select
              id="tx-destination"
              value={txDestination?.id ?? ''}
              onChange={(e) => changeDestination(e.target.value)}
              className={`${INPUT_CLASS} appearance-none cursor-pointer`}
            >
              <option value="">Elegí una cuenta</option>
              {sortAccountsByFavorite(accounts)
                .filter((a) => a.id !== effectiveTxAccountId)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} · {a.currency ?? 'ARS'}
                  </option>
                ))}
            </select>
          </div>
        ) : (
          <div className="grid gap-1.5">
            <label htmlFor="tx-category" className={LABEL_CLASS}>
              Categoría
            </label>
            <input
              id="tx-category"
              type="text"
              value={txCategory}
              onChange={(e) => setTxCategory(e.target.value)}
              placeholder="Ej. Supermercado"
              className={INPUT_CLASS}
            />
          </div>
        )}
      </div>

      {isCrossCurrencyTransfer && (
        <div className="grid gap-3 rounded-2xl border border-line bg-surface p-3 sm:grid-cols-2 sm:items-end">
          <div className="grid gap-1.5">
            <label htmlFor="tx-exchange-rate" className={LABEL_CLASS}>
              Tipo de cambio (1 USD = $ ARS)
            </label>
            <input
              id="tx-exchange-rate"
              type="text"
              inputMode="decimal"
              value={txExchangeRate}
              onChange={(e) => {
                setTxExchangeRate(e.target.value);
                setTxError('');
              }}
              placeholder={String(usdRate ?? DEFAULT_USD_RATE)}
              className={INPUT_CLASS}
              required
            />
          </div>
          <div className="rounded-xl bg-accent-soft px-3 py-2.5 text-xs text-accent-ink">
            {txConvertedPreview !== null && txDestination ? (
              <>
                <span className="block text-[0.65rem] font-bold uppercase tracking-wider text-muted">
                  Monto acreditado
                </span>
                <span className="mt-0.5 block text-sm font-bold tabular-nums">
                  {moneyWithCurrency(txConvertedPreview, txDestinationCurrency)}
                </span>
                <span className="mt-0.5 block text-[0.7rem] text-muted">
                  en {txDestination.name} · TC {money(txRateValue ?? 0)} por USD
                </span>
              </>
            ) : (
              <span className="text-muted">
                Ingresá monto y tipo de cambio para ver el monto acreditado en{' '}
                {txDestination?.name ?? 'la cuenta destino'}.
              </span>
            )}
          </div>
        </div>
      )}

      <div className="grid gap-1.5">
        <label htmlFor="tx-notes" className={LABEL_CLASS}>
          Notas (opcional)
        </label>
        <textarea
          id="tx-notes"
          value={txNotes}
          onChange={(e) => setTxNotes(e.target.value)}
          rows={2}
          className={`${INPUT_CLASS} resize-none`}
        />
      </div>

      {txError && (
        <p
          role="alert"
          className="rounded-xl bg-danger-soft px-3 py-2.5 text-sm font-medium text-danger"
        >
          {txError}
        </p>
      )}

      <div className="flex justify-end gap-2 border-t border-line pt-3">
        <button
          type="button"
          onClick={close}
          className="min-h-[42px] rounded-xl px-4 text-sm font-semibold text-muted transition-colors hover:bg-surface-3 hover:text-ink"
        >
          Cancelar
        </button>
        <button
          type="submit"
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-accent px-5 text-sm font-bold text-accent-on shadow-sm transition-colors hover:bg-accent-ink"
        >
          <Icon name="check" size={16} /> Registrar movimiento
        </button>
      </div>
    </form>
  );
}
