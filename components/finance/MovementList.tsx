'use client';

import type { Account, Transaction } from '@/lib/types';
import { money, moneyWithCurrency } from '@/lib/utils';
import { Icon } from '../Icon';
import { getCrossCurrencyTransferMeta } from './financeFx';
import { TX_LABEL } from './financeUi';

interface MovementListProps {
  transactions: Transaction[];
  accounts: Account[];
  onDelete: (id: string) => void;
}

export function MovementList({ transactions, accounts, onDelete }: MovementListProps) {
  return (
    <div className="overflow-hidden rounded-2xl border border-line">
      {transactions.length === 0 ? (
        <p className="p-8 text-center text-sm text-muted">No hay movimientos registrados.</p>
      ) : (
        <div className="divide-y divide-line bg-surface">
          {transactions.slice(0, 10).map((t) => {
            const account = accounts.find((a) => a.id === t.accountId);
            const destAccount = accounts.find((a) => a.id === t.destinationAccountId);
            const crossCurrencyTransfer = getCrossCurrencyTransferMeta(
              t,
              account,
              destAccount,
            );

            return (
              <div
                key={t.id}
                className="flex items-center justify-between gap-4 p-4 transition-colors hover:bg-surface-2/50"
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${
                      t.type === 'ingreso'
                        ? 'bg-low-soft text-low'
                        : t.type === 'gasto'
                          ? 'bg-danger-soft text-danger'
                          : 'bg-surface-3 text-muted'
                    }`}
                  >
                    <Icon
                      name={
                        t.type === 'ingreso'
                          ? 'arrow-up'
                          : t.type === 'gasto'
                            ? 'arrow-down'
                            : 'finance'
                      }
                      size={16}
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-ink">
                      {t.category || TX_LABEL[t.type]}
                    </p>
                    <p className="truncate text-xs text-muted">
                      {account?.name || 'Cuenta'} {destAccount && `→ ${destAccount.name}`} ·{' '}
                      {new Date(t.date).toLocaleDateString('es-AR')}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  {crossCurrencyTransfer ? (
                    <span className="text-right text-sm font-bold tabular-nums text-ink">
                      {moneyWithCurrency(t.amount, crossCurrencyTransfer.originCurrency)}
                      <span className="block text-[0.65rem] font-semibold text-muted">
                        →{' '}
                        {moneyWithCurrency(
                          crossCurrencyTransfer.credited,
                          crossCurrencyTransfer.destCurrency,
                        )}
                      </span>
                    </span>
                  ) : (
                    <span
                      className={`text-sm font-bold tabular-nums ${
                        t.type === 'ingreso'
                          ? 'text-low'
                          : t.type === 'gasto'
                            ? 'text-danger'
                            : 'text-ink'
                      }`}
                    >
                      {t.type === 'ingreso' ? '+' : t.type === 'gasto' ? '-' : ''}
                      {money(t.amount)}
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => onDelete(t.id)}
                    className="rounded-lg p-1.5 text-muted transition-colors hover:bg-danger-soft hover:text-danger"
                    title="Eliminar movimiento"
                  >
                    <Icon name="delete" size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
