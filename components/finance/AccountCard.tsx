'use client';

import type { Account, CreditCardStatement } from '@/lib/types';
import { moneyWithCurrency, toArs } from '@/lib/utils';
import { Icon } from '../Icon';
import { shortDayFormatter } from './financeUi';

interface AccountCardProps {
  account: Account;
  statement?: CreditCardStatement;
  usdRate?: number | null;
  isConfirmingDelete: boolean;
  onToggleFavorite: () => void;
  onEdit: () => void;
  onRequestDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
  onOpenMovement: () => void;
  onOpenTransfer: () => void;
  onPayStatement: () => void;
}

export function AccountCard({
  account,
  statement,
  usdRate,
  isConfirmingDelete,
  onToggleFavorite,
  onEdit,
  onRequestDelete,
  onCancelDelete,
  onConfirmDelete,
  onOpenMovement,
  onOpenTransfer,
  onPayStatement,
}: AccountCardProps) {
  return (
    <div className="relative flex flex-col justify-between overflow-hidden rounded-2xl border border-line bg-surface-2 p-4 shadow-sm">
      <div
        className="absolute inset-y-0 left-0 w-1.5"
        style={{ backgroundColor: account.color }}
      />

      <div className="flex items-start justify-between gap-2 pl-2">
        <div className="flex items-center gap-2">
          <div className="grid h-8 w-8 place-items-center rounded-full bg-surface text-ink">
            <Icon
              name={
                account.type === 'banco'
                  ? 'bank'
                  : account.type === 'efectivo'
                    ? 'wallet'
                    : 'finance'
              }
              size={14}
            />
          </div>
          <div>
            <p className="truncate text-sm font-bold text-ink">{account.name}</p>
            <p className="text-[0.65rem] uppercase tracking-wider text-muted">{account.type}</p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleFavorite}
            aria-pressed={account.favorite === true}
            aria-label={
              account.favorite
                ? `Quitar ${account.name} de favoritos`
                : `Marcar ${account.name} como favorita`
            }
            title={account.favorite ? 'Quitar de favoritos' : 'Marcar como favorita'}
            className={`rounded-lg p-1.5 transition-colors ${
              account.favorite
                ? 'text-medium hover:bg-medium-soft/60'
                : 'text-muted hover:bg-surface hover:text-ink'
            }`}
          >
            <Icon name="star" size={14} />
          </button>

          <button
            type="button"
            onClick={onEdit}
            className="rounded-lg p-1.5 text-muted transition-colors hover:bg-surface hover:text-ink"
            title="Editar cuenta"
          >
            <Icon name="edit" size={14} />
          </button>

          {isConfirmingDelete ? (
            <button
              type="button"
              onClick={onConfirmDelete}
              onBlur={onCancelDelete}
              className="rounded-lg bg-danger px-2 py-1 text-[11px] font-bold text-white transition-opacity hover:opacity-90"
              title="Confirmar eliminación"
            >
              Confirmar
            </button>
          ) : (
            <button
              type="button"
              onClick={onRequestDelete}
              className="rounded-lg p-1.5 text-muted transition-colors hover:bg-danger-soft hover:text-danger"
              title="Eliminar cuenta"
            >
              <Icon name="delete" size={14} />
            </button>
          )}
        </div>
      </div>

      <div className="mt-4 pl-2">
        <p className="text-[0.65rem] font-bold uppercase tracking-wider text-muted">
          Saldo actual
        </p>
        <p
          className={`text-xl font-bold tabular-nums tracking-tight ${
            account.balance < 0 ? 'text-danger' : 'text-ink'
          }`}
        >
          {moneyWithCurrency(account.balance, account.currency ?? 'ARS')}
        </p>
        {account.currency === 'USD' && (
          <p className="mt-0.5 text-[0.65rem] text-muted">
            ≈ {moneyWithCurrency(toArs(account.balance, 'USD', usdRate ?? undefined), 'ARS')}
          </p>
        )}

        {account.type === 'tarjeta' && statement && (
          <div className="mt-3 space-y-1 border-t border-line/60 pt-2.5">
            <p className="text-[0.7rem] text-muted">
              Resumen:{' '}
              <strong className="tabular-nums text-ink">
                {moneyWithCurrency(statement.statementToPay, account.currency ?? 'ARS')}
              </strong>
            </p>
            <p className="text-[0.65rem] text-muted">
              {statement.nextDueDate
                ? `Vence ${shortDayFormatter.format(statement.nextDueDate)}`
                : 'Configurá el día de vencimiento'}
              {statement.currentCycleSpend > 0 &&
                ` · Ciclo: ${moneyWithCurrency(
                  statement.currentCycleSpend,
                  account.currency ?? 'ARS',
                )}`}
            </p>
            {statement.statementToPay > 0 && (
              <button
                type="button"
                onClick={onPayStatement}
                className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-lg bg-accent-soft px-2.5 text-[0.7rem] font-bold text-accent-ink transition-colors hover:bg-accent hover:text-accent-on"
              >
                <Icon name="check" size={12} /> Pagar resumen
              </button>
            )}
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5 pl-2">
        <button
          type="button"
          onClick={onOpenMovement}
          className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-lg border border-line bg-surface px-2.5 text-[0.7rem] font-semibold text-muted transition-colors hover:border-line-strong hover:text-ink"
          title="Registrar un movimiento en esta cuenta"
        >
          <Icon name="arrow-down" size={12} /> Movimiento
        </button>
        <button
          type="button"
          onClick={onOpenTransfer}
          className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-lg border border-line bg-surface px-2.5 text-[0.7rem] font-semibold text-muted transition-colors hover:border-line-strong hover:text-ink"
          title="Transferir desde esta cuenta"
        >
          <Icon name="arrow-up" size={12} /> Transferir
        </button>
      </div>
    </div>
  );
}
