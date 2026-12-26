'use client';

import { useMemo, useState, type SubmitEvent } from 'react';
import { useFinance, usePrefs, useToast } from '@/state/AppProvider';
import {
  analyzeCreditCardStatement,
  moneyWithCurrency,
  parsePrice,
  toArs,
  normalizeLabel,
  sortAccountsByFavorite,
} from '@/lib/utils';
import { ACCOUNT_SORT_OPTIONS } from '@/lib/config';
import type { Account, AccountSortMode, AccountType, Currency } from '@/lib/types';
import { Icon } from './Icon';
import { SubscriptionsSection } from './SubscriptionsSection';
import { RecurringExpensesSection } from './RecurringExpensesSection';
import { DebtsSection } from './DebtsSection';
import { SavingsGoalsSection } from './finance/SavingsGoalsSection';
import { StatementImporterModal } from './finance/StatementImporterModal';
import { AccountCard } from './finance/AccountCard';
import { AccountForm } from './finance/AccountForm';
import { MovementForm } from './finance/MovementForm';
import { MovementList } from './finance/MovementList';
import { StatementPaymentModal } from './finance/StatementPaymentModal';
import { useMovementForm } from './finance/useMovementForm';
import { TYPE_FILTER_OPTIONS, type BalanceFilter } from './finance/financeUi';

// ==========================================
// COMPONENTE PRINCIPAL
// ==========================================
export function FinanceSection() {
  const {
    accounts,
    transactions,
    addAccount,
    updateAccount,
    toggleAccountFavorite,
    deleteAccount,
    addTransaction,
    deleteTransaction,
  } = useFinance();
  const { prefs, setPrefs } = usePrefs();
  const { showToast } = useToast();

  // --- FILTROS Y ORDEN DE CUENTAS ---
  const [accountSearch, setAccountSearch] = useState('');
  const [currencyFilter, setCurrencyFilter] = useState<'all' | Currency>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | AccountType>('all');
  const [balanceFilter, setBalanceFilter] = useState<BalanceFilter>('all');

  const hasActiveAccountFilters =
    accountSearch.trim() !== '' ||
    currencyFilter !== 'all' ||
    typeFilter !== 'all' ||
    balanceFilter !== 'all';

  const clearAccountFilters = () => {
    setAccountSearch('');
    setCurrencyFilter('all');
    setTypeFilter('all');
    setBalanceFilter('all');
  };

  const filteredAndSortedAccounts = useMemo(() => {
    const query = normalizeLabel(accountSearch, 60).toLowerCase();

    const filtered = accounts.filter((acc) => {
      const currency = acc.currency ?? 'ARS';
      if (currencyFilter !== 'all' && currency !== currencyFilter) return false;
      if (typeFilter !== 'all' && acc.type !== typeFilter) return false;
      if (balanceFilter === 'positive' && acc.balance <= 0) return false;
      if (balanceFilter === 'negative' && acc.balance >= 0) return false;
      if (query && !acc.name.toLowerCase().includes(query)) return false;
      return true;
    });

    if (prefs.accountSort === 'balance-desc') filtered.sort((a, b) => b.balance - a.balance);
    else if (prefs.accountSort === 'balance-asc') filtered.sort((a, b) => a.balance - b.balance);
    else if (prefs.accountSort === 'name') filtered.sort((a, b) => a.name.localeCompare(b.name));
    else if (prefs.accountSort === 'type') filtered.sort((a, b) => a.type.localeCompare(b.type));

    return sortAccountsByFavorite(filtered);
  }, [accounts, prefs.accountSort, accountSearch, currencyFilter, typeFilter, balanceFilter]);

  const totalConsolidatedArs = useMemo(
    () =>
      accounts.reduce(
        (acc, curr) => acc + toArs(curr.balance, curr.currency ?? 'ARS', prefs.usdRate ?? undefined),
        0,
      ),
    [accounts, prefs.usdRate],
  );

  const filteredConsolidatedArs = useMemo(
    () =>
      filteredAndSortedAccounts.reduce(
        (acc, curr) => acc + toArs(curr.balance, curr.currency ?? 'ARS', prefs.usdRate ?? undefined),
        0,
      ),
    [filteredAndSortedAccounts, prefs.usdRate],
  );

  // --- ESTADO DEL FORMULARIO DE CUENTA ---
  const [isAccountFormOpen, setIsAccountFormOpen] = useState(false);
  const [editingAccountId, setEditingAccountId] = useState<string | null>(null);
  const [accountDraftName, setAccountDraftName] = useState('');
  const [accountType, setAccountType] = useState<AccountType>('billetera');
  const [accountBalance, setAccountBalance] = useState('');
  const [accountCurrency, setAccountCurrency] = useState<Currency>('ARS');
  const [accountColor, setAccountColor] = useState('var(--accent)');
  const [accountClosingDay, setAccountClosingDay] = useState('');
  const [accountDueDay, setAccountDueDay] = useState('');
  const [accountError, setAccountError] = useState('');
  const [confirmDeleteAccountId, setConfirmDeleteAccountId] = useState<string | null>(null);

  const editingAccountHasMovements = useMemo(() => {
    if (!editingAccountId) return false;
    return transactions.some(
      (t) => t.accountId === editingAccountId || t.destinationAccountId === editingAccountId,
    );
  }, [transactions, editingAccountId]);

  const openAccountForm = (account?: Account) => {
    if (account) {
      setEditingAccountId(account.id);
      setAccountDraftName(account.name);
      setAccountType(account.type);
      setAccountBalance(String(account.balance));
      setAccountCurrency(account.currency ?? 'ARS');
      setAccountColor(account.color ?? 'var(--accent)');
      setAccountClosingDay(account.closingDay ? String(account.closingDay) : '');
      setAccountDueDay(account.dueDay ? String(account.dueDay) : '');
    } else {
      setEditingAccountId(null);
      setAccountDraftName('');
      setAccountType('billetera');
      setAccountBalance('');
      setAccountCurrency('ARS');
      setAccountColor('var(--accent)');
      setAccountClosingDay('');
      setAccountDueDay('');
    }
    setAccountError('');
    setIsAccountFormOpen(true);
  };

  const closeAccountForm = () => {
    setIsAccountFormOpen(false);
    setEditingAccountId(null);
  };

  const resetAccountForm = () => {
    openAccountForm();
  };

  const handleAccountSubmit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAccountError('');

    const balance = parsePrice(accountBalance);

    const payload = {
      name: accountDraftName,
      type: accountType,
      balance: Number.isFinite(balance) ? balance : 0,
      currency: accountCurrency,
      color: accountColor,
      closingDay: accountType === 'tarjeta' ? parseInt(accountClosingDay, 10) || null : null,
      dueDay: accountType === 'tarjeta' ? parseInt(accountDueDay, 10) || null : null,
    };

    if (editingAccountId) {
      const current = accounts.find((a) => a.id === editingAccountId);
      if (!current) return;
      const success = updateAccount({ ...current, ...payload });
      if (success) closeAccountForm();
      else setAccountError('No se pudo actualizar la cuenta. Verificá los datos.');
    } else {
      const success = addAccount(payload);
      if (success) closeAccountForm();
      else setAccountError('No se pudo crear la cuenta. Verificá el nombre.');
    }
  };

  // --- FORMULARIO DE MOVIMIENTO ---
  const movement = useMovementForm({
    accounts,
    usdRate: prefs.usdRate,
    addTransaction,
    showToast,
  });
  const [isImporterOpen, setIsImporterOpen] = useState(false);

  // --- PAGO DE RESUMEN DE TARJETA ---
  const [statementCardId, setStatementCardId] = useState<string | null>(null);
  const [statementSourceId, setStatementSourceId] = useState('');
  const [statementAmount, setStatementAmount] = useState('');
  const [statementError, setStatementError] = useState('');

  const cardStatements = useMemo(
    () =>
      new Map(
        accounts
          .filter((account) => account.type === 'tarjeta')
          .map(
            (account) =>
              [account.id, analyzeCreditCardStatement(account, transactions)] as const,
          ),
      ),
    [accounts, transactions],
  );

  const statementCard = statementCardId
    ? accounts.find((account) => account.id === statementCardId) ?? null
    : null;
  const statementAnalysis = statementCard
    ? cardStatements.get(statementCard.id) ?? null
    : null;
  const statementSources = statementCard
    ? sortAccountsByFavorite(
        accounts.filter(
          (account) =>
            account.id !== statementCard.id &&
            (account.currency ?? 'ARS') === (statementCard.currency ?? 'ARS'),
        ),
      )
    : [];

  const openStatementPayment = (card: Account) => {
    const analysis = analyzeCreditCardStatement(card, transactions);
    const currency = card.currency ?? 'ARS';
    const source = accounts.find(
      (account) =>
        account.id !== card.id && (account.currency ?? 'ARS') === currency,
    );
    setStatementCardId(card.id);
    setStatementSourceId(source?.id ?? '');
    setStatementAmount(analysis.statementToPay > 0 ? String(analysis.statementToPay) : '');
    setStatementError('');
  };

  const handleStatementSubmit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!statementCard) return;

    const amount = parsePrice(statementAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setStatementError('Ingresá un monto mayor a 0.');
      return;
    }

    const source = accounts.find((account) => account.id === statementSourceId);
    if (!source) {
      setStatementError('Elegí la cuenta de origen.');
      return;
    }
    if ((source.currency ?? 'ARS') !== (statementCard.currency ?? 'ARS')) {
      setStatementError('La cuenta de origen debe tener la misma moneda que la tarjeta.');
      return;
    }

    // Una sola transacción de transferencia: el reducer mueve ambas cuentas
    // de forma atómica (origen resta, tarjeta suma y cancela el resumen).
    const success = addTransaction({
      accountId: source.id,
      destinationAccountId: statementCard.id,
      type: 'transferencia',
      amount,
      date: new Date().getTime(),
      category: 'Pago resumen tarjeta',
      notes: `Pago de resumen · ${statementCard.name}`,
      linkedItemId: null,
    });

    if (success) {
      setStatementCardId(null);
      setStatementSourceId('');
      setStatementAmount('');
      showToast('Resumen de tarjeta pagado');
    } else {
      setStatementError('No se pudo pagar el resumen. Verificá las cuentas y el monto.');
    }
  };

  return (
    <div className="space-y-6">
      {/* ================= CUENTAS Y BILLETERAS ================= */}
      <section className="rounded-3xl border border-line bg-surface shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4 sm:px-6">
          <div>
            <h2 className="text-base font-bold text-ink">Cuentas y billeteras</h2>
            <p className="mt-0.5 text-xs text-muted">
              Saldo consolidado: {moneyWithCurrency(totalConsolidatedArs, 'ARS')}
              {hasActiveAccountFilters && (
                <span className="ml-2 font-semibold text-ink">
                  · Filtrado: {moneyWithCurrency(filteredConsolidatedArs, 'ARS')} ({filteredAndSortedAccounts.length}/{accounts.length})
                </span>
              )}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={prefs.accountSort ?? 'manual'}
              onChange={(e) => setPrefs({ accountSort: e.target.value as AccountSortMode })}
              className="h-9 rounded-xl border border-line bg-surface-2 px-3 text-xs font-semibold text-ink outline-none focus:border-accent"
            >
              {ACCOUNT_SORT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => openAccountForm()}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-ink px-4 text-xs font-bold text-surface transition-colors hover:bg-ink/90"
            >
              <Icon name="plus" size={14} /> Nueva cuenta
            </button>
          </div>
        </div>

        {/* BARRA DE FILTROS DE CUENTAS */}
        {accounts.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-b border-line bg-surface-2/40 px-4 py-3 sm:px-6">
            <div className="relative min-w-[180px] flex-1 sm:max-w-[230px]">
              <Icon
                name="search"
                size={13}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
              />
              <input
                type="search"
                value={accountSearch}
                onChange={(e) => setAccountSearch(e.target.value)}
                placeholder="Buscar cuenta..."
                aria-label="Buscar cuenta o billetera"
                className="h-8 w-full rounded-xl border border-line bg-surface pl-8 pr-3 text-xs text-ink placeholder:text-muted outline-none transition-colors focus:border-accent"
              />
            </div>

            <div className="flex items-center rounded-xl border border-line bg-surface p-0.5 text-xs">
              {(['all', 'ARS', 'USD'] as const).map((curr) => {
                const active = currencyFilter === curr;
                return (
                  <button
                    key={curr}
                    type="button"
                    onClick={() => setCurrencyFilter(curr)}
                    className={`cursor-pointer rounded-lg px-2.5 py-1 font-semibold transition-colors ${active ? 'bg-ink text-surface' : 'text-muted hover:text-ink'
                      }`}
                  >
                    {curr === 'all' ? 'Todas' : curr}
                  </button>
                );
              })}
            </div>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'all' | AccountType)}
              aria-label="Filtrar por tipo de cuenta"
              className="h-8 cursor-pointer rounded-xl border border-line bg-surface px-2.5 text-xs font-semibold text-ink outline-none focus:border-accent"
            >
              {TYPE_FILTER_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>

            <select
              value={balanceFilter}
              onChange={(e) => setBalanceFilter(e.target.value as BalanceFilter)}
              aria-label="Filtrar por saldo"
              className="h-8 cursor-pointer rounded-xl border border-line bg-surface px-2.5 text-xs font-semibold text-ink outline-none focus:border-accent"
            >
              <option value="all">Cualquier saldo</option>
              <option value="positive">Con saldo (&gt; 0)</option>
              <option value="negative">En rojo (&lt; 0)</option>
            </select>

            {hasActiveAccountFilters && (
              <button
                type="button"
                onClick={clearAccountFilters}
                className="ml-auto inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl px-2.5 text-xs font-semibold text-muted transition-colors hover:bg-surface-3 hover:text-ink"
              >
                <Icon name="close" size={12} /> Limpiar filtros
              </button>
            )}
          </div>
        )}

        <div className="p-4 sm:p-6">
          {filteredAndSortedAccounts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line p-8 text-center">
              <p className="text-sm text-muted">
                {accounts.length === 0
                  ? 'Todavía no creaste ninguna cuenta o billetera.'
                  : 'Ninguna cuenta coincide con los filtros aplicados.'}
              </p>
              {hasActiveAccountFilters && (
                <button
                  type="button"
                  onClick={clearAccountFilters}
                  className="mt-2 text-xs font-bold text-accent underline-offset-2 hover:underline"
                >
                  Restablecer filtros
                </button>
              )}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {filteredAndSortedAccounts.map((account) => (
                <AccountCard
                  key={account.id}
                  account={account}
                  statement={cardStatements.get(account.id)}
                  usdRate={prefs.usdRate}
                  isConfirmingDelete={confirmDeleteAccountId === account.id}
                  onToggleFavorite={() => toggleAccountFavorite(account.id)}
                  onEdit={() => openAccountForm(account)}
                  onRequestDelete={() => setConfirmDeleteAccountId(account.id)}
                  onCancelDelete={() => setConfirmDeleteAccountId(null)}
                  onConfirmDelete={() => {
                    deleteAccount(account.id);
                    setConfirmDeleteAccountId(null);
                  }}
                  onOpenMovement={() => movement.openForAccount(account, 'gasto')}
                  onOpenTransfer={() => movement.openForAccount(account, 'transferencia')}
                  onPayStatement={() => openStatementPayment(account)}
                />
              ))}
            </div>
          )}

          {/* FORMULARIO INLINE DE CUENTA */}
          {isAccountFormOpen && (
            <AccountForm
              editing={!!editingAccountId}
              hasMovements={editingAccountHasMovements}
              name={accountDraftName}
              type={accountType}
              balance={accountBalance}
              currency={accountCurrency}
              color={accountColor}
              closingDay={accountClosingDay}
              dueDay={accountDueDay}
              error={accountError}
              onNameChange={setAccountDraftName}
              onTypeChange={setAccountType}
              onBalanceChange={setAccountBalance}
              onCurrencyChange={setAccountCurrency}
              onColorChange={setAccountColor}
              onClosingDayChange={setAccountClosingDay}
              onDueDayChange={setAccountDueDay}
              onErrorClear={() => setAccountError('')}
              onSubmit={handleAccountSubmit}
              onClose={closeAccountForm}
              onReset={resetAccountForm}
            />
          )}
        </div>
      </section>

      {/* ================= METAS DE AHORRO ================= */}
      <SavingsGoalsSection />

      {/* ================= SUSCRIPCIONES ================= */}
      <SubscriptionsSection />

      {/* ================= GASTOS RECURRENTES ================= */}
      <RecurringExpensesSection />

      {/* ================= DEUDAS Y COMPROMISOS ================= */}
      <DebtsSection />

      {/* ================= MOVIMIENTOS ================= */}
      <section className="rounded-3xl border border-line bg-surface shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4 sm:px-6">
          <div>
            <h2 className="text-base font-bold text-ink">Movimientos</h2>
            <p className="mt-0.5 text-xs text-muted">
              Ingresos, gastos y transferencias. Las transferencias mueven las dos cuentas.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsImporterOpen(true)}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-surface px-4 text-xs font-bold text-muted transition-colors hover:border-line-strong hover:text-ink"
            >
              <Icon name="upload" size={14} /> Importar extracto
            </button>
            <button
              type="button"
              onClick={movement.toggleOpen}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-4 text-xs font-bold text-accent-on transition-colors hover:bg-accent-ink"
            >
              <Icon name="plus" size={14} />{' '}
              {movement.isOpen ? 'Cerrar formulario' : 'Nuevo movimiento'}
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-6">
          {/* FORMULARIO INLINE DE MOVIMIENTO */}
          {movement.isOpen && (
            <MovementForm
              controller={movement}
              accounts={accounts}
              usdRate={prefs.usdRate}
            />
          )}

          {/* LISTA DE MOVIMIENTOS RECIENTES */}
          <MovementList
            transactions={transactions}
            accounts={accounts}
            onDelete={deleteTransaction}
          />
        </div>
      </section>

      {statementCard && statementAnalysis && (
        <StatementPaymentModal
          card={statementCard}
          analysis={statementAnalysis}
          sources={statementSources}
          sourceId={statementSourceId}
          amount={statementAmount}
          error={statementError}
          onSourceChange={(id) => {
            setStatementSourceId(id);
            setStatementError('');
          }}
          onAmountChange={(value) => {
            setStatementAmount(value);
            setStatementError('');
          }}
          onSubmit={handleStatementSubmit}
          onClose={() => setStatementCardId(null)}
        />
      )}

      <StatementImporterModal
        open={isImporterOpen}
        onClose={() => setIsImporterOpen(false)}
      />
    </div>
  );
}
