'use client';

import { useEffect, useMemo, useState, type SubmitEvent } from 'react';
import { useFinance, usePrefs, useToast } from '@/state/AppProvider';
import {
  analyzeCreditCardStatement,
  convertCurrency,
  money,
  moneyWithCurrency,
  parsePrice,
  toArs,
  normalizeLabel,
} from '@/lib/utils';
import { CURRENCY_OPTIONS, ACCOUNT_SORT_OPTIONS, DEFAULT_USD_RATE } from '@/lib/config';
import type { Account, AccountSortMode, AccountType, Currency, TransactionType } from '@/lib/types';
import { Icon } from './Icon';
import { SubscriptionsSection } from './SubscriptionsSection';
import { RecurringExpensesSection } from './RecurringExpensesSection';
import { DebtsSection } from './DebtsSection';
import { SavingsGoalsSection } from './finance/SavingsGoalsSection';
import { StatementImporterModal } from './StatementImporterModal';

// ==========================================
// CONSTANTES LOCALES
// ==========================================
const INPUT_CLASS =
  'w-full min-h-[44px] px-3 rounded-xl border border-line-strong bg-surface text-[0.95rem] text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/20 transition-colors';
const LABEL_CLASS = 'text-xs font-bold uppercase tracking-wider text-muted';

const TYPE_OPTIONS: { value: AccountType; label: string }[] = [
  { value: 'banco', label: 'Banco' },
  { value: 'billetera', label: 'Billetera Virtual' },
  { value: 'efectivo', label: 'Efectivo' },
  { value: 'tarjeta', label: 'Tarjeta de Crédito' },
];

const TYPE_FILTER_OPTIONS: { id: 'all' | AccountType; label: string }[] = [
  { id: 'all', label: 'Todos los tipos' },
  { id: 'billetera', label: 'Billeteras' },
  { id: 'banco', label: 'Bancos' },
  { id: 'efectivo', label: 'Efectivo' },
  { id: 'tarjeta', label: 'Tarjetas' },
];

const COLOR_OPTIONS: { id: string; label: string; swatch: string }[] = [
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

const TX_LABEL: Record<TransactionType, string> = {
  ingreso: 'Ingreso',
  gasto: 'Gasto',
  transferencia: 'Transferencia',
};

const shortDayFormatter = new Intl.DateTimeFormat('es-AR', {
  day: '2-digit',
  month: 'short',
});

const todayInputValue = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

type BalanceFilter = 'all' | 'positive' | 'negative';

// ==========================================
// COMPONENTE PRINCIPAL
// ==========================================
export function FinanceSection() {
  const {
    accounts,
    transactions,
    addAccount,
    updateAccount,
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

    return filtered;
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

  const handleAccountSubmit = (e: SubmitEvent) => {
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

  // --- ESTADO DEL FORMULARIO DE MOVIMIENTO ---
  const [isTxFormOpen, setIsTxFormOpen] = useState(false);
  const [txType, setTxType] = useState<TransactionType>('gasto');
  const [txAmount, setTxAmount] = useState('');
  const [txAccountId, setTxAccountId] = useState('');
  const [txDestinationId, setTxDestinationId] = useState('');
  const [txExchangeRate, setTxExchangeRate] = useState(() =>
    String(prefs.usdRate ?? DEFAULT_USD_RATE),
  );
  const [txCategory, setTxCategory] = useState('');
  const [txDate, setTxDate] = useState(todayInputValue);
  const [txNotes, setTxNotes] = useState('');
  const [txError, setTxError] = useState('');
  const [isImporterOpen, setIsImporterOpen] = useState(false);

  // --- PAGO DE RESUMEN DE TARJETA ---
  const [statementCardId, setStatementCardId] = useState<string | null>(null);
  const [statementSourceId, setStatementSourceId] = useState('');
  const [statementAmount, setStatementAmount] = useState('');
  const [statementError, setStatementError] = useState('');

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

  const parsedTxRate = parsePrice(txExchangeRate);
  const txRateValue = Number.isFinite(parsedTxRate) && parsedTxRate > 0 ? parsedTxRate : null;
  const parsedTxAmount = parsePrice(txAmount);
  const convertedPreview =
    isCrossCurrencyTransfer &&
    txRateValue !== null &&
    Number.isFinite(parsedTxAmount) &&
    parsedTxAmount > 0
      ? convertCurrency(parsedTxAmount, txAccountCurrency, txDestinationCurrency, txRateValue)
      : null;
  const txConvertedPreview =
    convertedPreview !== null && Number.isFinite(convertedPreview) && convertedPreview > 0
      ? convertedPreview
      : null;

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

  // Abrir formulario al disparar "+ Nuevo movimiento" desde el header de Mis Finanzas
  useEffect(() => {
    const onOpenNewTx = () => {
      setTxExchangeRate(String(prefs.usdRate ?? DEFAULT_USD_RATE));
      setIsTxFormOpen(true);
    };
    window.addEventListener('depa:open-new-movement', onOpenNewTx);
    return () => window.removeEventListener('depa:open-new-movement', onOpenNewTx);
  }, [prefs.usdRate]);

  const openTxForAccount = (account: Account, type: TransactionType) => {
    setTxType(type);
    setTxAccountId(account.id);
    setTxDestinationId('');
    setTxAmount('');
    setTxExchangeRate(String(prefs.usdRate ?? DEFAULT_USD_RATE));
    setTxCategory('');
    setTxNotes('');
    setTxDate(todayInputValue());
    setTxError('');
    setIsTxFormOpen(true);
    window.setTimeout(() => {
      document
        .getElementById('finance-movement-form')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  };

  const statementCard = statementCardId
    ? accounts.find((account) => account.id === statementCardId) ?? null
    : null;
  const statementAnalysis = statementCard
    ? cardStatements.get(statementCard.id) ?? null
    : null;
  const statementSources = statementCard
    ? accounts.filter(
        (account) =>
          account.id !== statementCard.id &&
          (account.currency ?? 'ARS') === (statementCard.currency ?? 'ARS'),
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

  const handleTxSubmit = (e: SubmitEvent<HTMLFormElement>) => {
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
      setTxExchangeRate(String(prefs.usdRate ?? DEFAULT_USD_RATE));
      setIsTxFormOpen(false);
      showToast('Movimiento registrado');
    } else {
      setTxError('No se pudo registrar el movimiento.');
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
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filteredAndSortedAccounts.map((account) => (
                <div
                  key={account.id}
                  className="relative flex flex-col justify-between overflow-hidden rounded-2xl border border-line bg-surface-2 p-4 shadow-sm"
                >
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
                        <p className="text-[0.65rem] uppercase tracking-wider text-muted">
                          {account.type}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openAccountForm(account)}
                        className="rounded-lg p-1.5 text-muted transition-colors hover:bg-surface hover:text-ink"
                        title="Editar cuenta"
                      >
                        <Icon name="edit" size={14} />
                      </button>

                      {confirmDeleteAccountId === account.id ? (
                        <button
                          type="button"
                          onClick={() => {
                            deleteAccount(account.id);
                            setConfirmDeleteAccountId(null);
                          }}
                          onBlur={() => setConfirmDeleteAccountId(null)}
                          className="rounded-lg bg-danger px-2 py-1 text-[11px] font-bold text-white transition-opacity hover:opacity-90"
                          title="Confirmar eliminación"
                        >
                          Confirmar
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteAccountId(account.id)}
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
                      className={`text-xl font-bold tabular-nums tracking-tight ${account.balance < 0 ? 'text-danger' : 'text-ink'
                        }`}
                    >
                      {moneyWithCurrency(account.balance, account.currency ?? 'ARS')}
                    </p>
                    {account.currency === 'USD' && (
                      <p className="mt-0.5 text-[0.65rem] text-muted">
                        ≈ {moneyWithCurrency(toArs(account.balance, 'USD', prefs.usdRate ?? undefined), 'ARS')}
                      </p>
                    )}

                    {account.type === 'tarjeta' && (() => {
                      const statement = cardStatements.get(account.id);
                      if (!statement) return null;
                      return (
                        <div className="mt-3 space-y-1 border-t border-line/60 pt-2.5">
                          <p className="text-[0.7rem] text-muted">
                            Resumen:{' '}
                            <strong className="tabular-nums text-ink">
                              {moneyWithCurrency(
                                statement.statementToPay,
                                account.currency ?? 'ARS',
                              )}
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
                              onClick={() => openStatementPayment(account)}
                              className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-lg bg-accent-soft px-2.5 text-[0.7rem] font-bold text-accent-ink transition-colors hover:bg-accent hover:text-accent-on"
                            >
                              <Icon name="check" size={12} /> Pagar resumen
                            </button>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-1.5 pl-2">
                    <button
                      type="button"
                      onClick={() => openTxForAccount(account, 'gasto')}
                      className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-lg border border-line bg-surface px-2.5 text-[0.7rem] font-semibold text-muted transition-colors hover:border-line-strong hover:text-ink"
                      title="Registrar un movimiento en esta cuenta"
                    >
                      <Icon name="arrow-down" size={12} /> Movimiento
                    </button>
                    <button
                      type="button"
                      onClick={() => openTxForAccount(account, 'transferencia')}
                      className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-lg border border-line bg-surface px-2.5 text-[0.7rem] font-semibold text-muted transition-colors hover:border-line-strong hover:text-ink"
                      title="Transferir desde esta cuenta"
                    >
                      <Icon name="arrow-up" size={12} /> Transferir
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* FORMULARIO INLINE DE CUENTA */}
          {isAccountFormOpen && (
            <form
              onSubmit={handleAccountSubmit}
              className="mt-4 grid gap-4 rounded-2xl border border-line bg-surface-2/60 p-4 animate-in fade-in duration-200"
            >
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-bold text-ink">
                  {editingAccountId ? 'Editar cuenta' : 'Nueva cuenta'}
                </p>
                {editingAccountId && (
                  <button
                    type="button"
                    onClick={resetAccountForm}
                    className="text-xs font-semibold text-muted underline-offset-2 hover:text-ink hover:underline"
                  >
                    Crear una nueva en su lugar
                  </button>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-1.5">
                  <label htmlFor="account-name" className={LABEL_CLASS}>
                    Nombre
                  </label>
                  <input
                    id="account-name"
                    type="text"
                    value={accountDraftName}
                    onChange={(e) => {
                      setAccountDraftName(e.target.value);
                      setAccountError('');
                    }}
                    maxLength={60}
                    placeholder="Ej. Banco Nación"
                    required
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="grid gap-1.5">
                  <label htmlFor="account-type" className={LABEL_CLASS}>
                    Tipo
                  </label>
                  <select
                    id="account-type"
                    value={accountType}
                    onChange={(e) => setAccountType(e.target.value as AccountType)}
                    className={`${INPUT_CLASS} appearance-none cursor-pointer`}
                  >
                    {TYPE_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-1.5">
                  <label htmlFor="account-balance" className={LABEL_CLASS}>
                    {editingAccountId ? 'Saldo actual' : 'Saldo inicial'}
                  </label>
                  <input
                    id="account-balance"
                    type="text"
                    inputMode="decimal"
                    value={accountBalance}
                    onChange={(e) => {
                      setAccountBalance(e.target.value);
                      setAccountError('');
                    }}
                    placeholder="0"
                    className={INPUT_CLASS}
                  />
                  {editingAccountId && (
                    <p className="text-[0.7rem] text-muted">
                      Ajustar el saldo a mano desacopla la cuenta de su historial de movimientos.
                    </p>
                  )}
                </div>
                <div className="grid gap-1.5">
                  <label htmlFor="account-currency" className={LABEL_CLASS}>
                    Moneda
                  </label>
                  <select
                    id="account-currency"
                    value={accountCurrency}
                    onChange={(e) => {
                      setAccountCurrency(e.target.value as Currency);
                      setAccountError('');
                    }}
                    disabled={editingAccountHasMovements}
                    className={`${INPUT_CLASS} appearance-none cursor-pointer disabled:opacity-50`}
                  >
                    {CURRENCY_OPTIONS.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <fieldset className="grid gap-1.5">
                <legend className={LABEL_CLASS}>Color</legend>
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  {COLOR_OPTIONS.map((option) => {
                    const selected = accountColor === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => setAccountColor(option.id)}
                        aria-pressed={selected}
                        aria-label={`Color ${option.label}`}
                        title={option.label}
                        style={{ backgroundColor: option.swatch }}
                        className={`relative flex h-8 w-8 items-center justify-center rounded-full border-2 transition-transform ${selected
                            ? 'scale-110 border-ink ring-2 ring-ink/20 shadow-md'
                            : 'border-transparent hover:scale-105 hover:border-line-strong'
                          }`}
                      >
                        {selected && (
                          <Icon name="check" size={14} className="text-white drop-shadow-md" />
                        )}
                      </button>
                    );
                  })}

                  <label
                    title="Elegir color personalizado"
                    className={`relative flex h-8 w-8 cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 border-dashed border-line-strong bg-surface transition-transform hover:scale-105 ${!COLOR_OPTIONS.some((o) => o.id === accountColor)
                        ? 'scale-110 border-solid border-ink ring-2 ring-ink/20'
                        : ''
                      }`}
                    style={
                      !COLOR_OPTIONS.some((o) => o.id === accountColor)
                        ? { backgroundColor: accountColor }
                        : undefined
                    }
                  >
                    <input
                      type="color"
                      value={accountColor.startsWith('#') ? accountColor : '#10b981'}
                      onChange={(e) => setAccountColor(e.target.value)}
                      className="sr-only"
                      aria-label="Color personalizado"
                    />
                    <Icon
                      name="plus"
                      size={14}
                      className={
                        !COLOR_OPTIONS.some((o) => o.id === accountColor)
                          ? 'text-white drop-shadow-md'
                          : 'text-muted'
                      }
                    />
                  </label>
                </div>
              </fieldset>

              {accountType === 'tarjeta' && (
                <div className="grid gap-4 rounded-2xl border border-line bg-surface p-3 sm:grid-cols-2">
                  <div className="grid gap-1.5">
                    <label htmlFor="account-closing-day" className={LABEL_CLASS}>
                      Día de cierre
                    </label>
                    <input
                      id="account-closing-day"
                      type="number"
                      min={1}
                      max={31}
                      value={accountClosingDay}
                      onChange={(e) => setAccountClosingDay(e.target.value)}
                      placeholder="Opcional"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <label htmlFor="account-due-day" className={LABEL_CLASS}>
                      Día de vencimiento
                    </label>
                    <input
                      id="account-due-day"
                      type="number"
                      min={1}
                      max={31}
                      value={accountDueDay}
                      onChange={(e) => setAccountDueDay(e.target.value)}
                      placeholder="Opcional"
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>
              )}

              {accountError && (
                <p
                  role="alert"
                  className="rounded-xl bg-danger-soft px-3 py-2.5 text-sm font-medium text-danger"
                >
                  {accountError}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">
                <button
                  type="button"
                  onClick={closeAccountForm}
                  className="min-h-[42px] rounded-xl px-4 text-sm font-semibold text-muted transition-colors hover:bg-surface-3 hover:text-ink"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-accent px-5 text-sm font-bold text-accent-on shadow-sm transition-colors hover:bg-accent-ink"
                >
                  <Icon name="check" size={16} />{' '}
                  {editingAccountId ? 'Guardar cambios' : 'Crear cuenta'}
                </button>
              </div>
            </form>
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
              onClick={() => {
                if (!isTxFormOpen) {
                  setTxExchangeRate(String(prefs.usdRate ?? DEFAULT_USD_RATE));
                }
                setIsTxFormOpen(!isTxFormOpen);
              }}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-4 text-xs font-bold text-accent-on transition-colors hover:bg-accent-ink"
            >
              <Icon name="plus" size={14} />{' '}
              {isTxFormOpen ? 'Cerrar formulario' : 'Nuevo movimiento'}
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-6">
          {/* FORMULARIO INLINE DE MOVIMIENTO */}
          {isTxFormOpen && (
            <form
              id="finance-movement-form"
              onSubmit={handleTxSubmit}
              className="mb-6 grid gap-4 rounded-2xl border border-line bg-surface-2/60 p-4 animate-in fade-in duration-200"
            >
              <div className="grid grid-cols-3 gap-2 rounded-xl border border-line bg-surface p-1">
                {(['gasto', 'ingreso', 'transferencia'] as TransactionType[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setTxType(t);
                      if (t === 'transferencia') {
                        setTxExchangeRate(String(prefs.usdRate ?? DEFAULT_USD_RATE));
                      }
                      setTxError('');
                    }}
                    className={`min-h-[38px] rounded-lg text-xs font-bold transition-colors ${txType === t ? 'bg-surface-2 text-ink shadow-sm' : 'text-muted hover:text-ink'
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
                    onChange={(e) => {
                      const next = e.target.value;
                      setTxAccountId(next);
                      if (txDestinationId === next) setTxDestinationId('');
                      setTxExchangeRate(String(prefs.usdRate ?? DEFAULT_USD_RATE));
                      setTxError('');
                    }}
                    className={`${INPUT_CLASS} appearance-none cursor-pointer`}
                  >
                    {accounts.map((a) => (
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
                      onChange={(e) => {
                        setTxDestinationId(e.target.value);
                        setTxExchangeRate(String(prefs.usdRate ?? DEFAULT_USD_RATE));
                        setTxError('');
                      }}
                      className={`${INPUT_CLASS} appearance-none cursor-pointer`}
                    >
                      <option value="">Elegí una cuenta</option>
                      {accounts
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
                      placeholder={String(prefs.usdRate ?? DEFAULT_USD_RATE)}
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
                  onClick={() => setIsTxFormOpen(false)}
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
          )}

          {/* LISTA DE MOVIMIENTOS RECIENTES */}
          <div className="overflow-hidden rounded-2xl border border-line">
            {transactions.length === 0 ? (
              <p className="p-8 text-center text-sm text-muted">No hay movimientos registrados.</p>
            ) : (
              <div className="divide-y divide-line bg-surface">
                {transactions.slice(0, 10).map((t) => {
                  const account = accounts.find((a) => a.id === t.accountId);
                  const destAccount = accounts.find((a) => a.id === t.destinationAccountId);
                  const originCurrency = account?.currency ?? 'ARS';
                  const destCurrency = destAccount?.currency ?? 'ARS';
                  const crossCurrencyTransfer =
                    t.type === 'transferencia' &&
                    destAccount &&
                    destCurrency !== originCurrency &&
                    typeof t.destinationAmount === 'number' &&
                    t.destinationAmount > 0
                      ? {
                          credited: t.destinationAmount,
                          originCurrency,
                          destCurrency,
                        }
                      : null;

                  return (
                    <div
                      key={t.id}
                      className="flex items-center justify-between gap-4 p-4 transition-colors hover:bg-surface-2/50"
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${t.type === 'ingreso'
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
                            className={`text-sm font-bold tabular-nums ${t.type === 'ingreso'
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
                          onClick={() => deleteTransaction(t.id)}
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
        </div>
      </section>

      {statementCard && statementAnalysis && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-ink/50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="statement-pay-title"
          onClick={() => setStatementCardId(null)}
        >
          <form
            onSubmit={handleStatementSubmit}
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-md rounded-3xl border border-line bg-surface p-5 shadow-xl animate-in fade-in duration-200"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="statement-pay-title" className="text-base font-bold text-ink">
                  Pagar resumen
                </h3>
                <p className="mt-0.5 text-xs text-muted">
                  {statementCard.name} ·{' '}
                  {moneyWithCurrency(
                    statementAnalysis.statementToPay,
                    statementCard.currency ?? 'ARS',
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStatementCardId(null)}
                className="rounded-lg p-1.5 text-muted transition-colors hover:bg-surface-2 hover:text-ink"
                aria-label="Cerrar"
              >
                <Icon name="cancel" size={16} />
              </button>
            </div>

            <div className="mt-4 grid gap-3">
              <div className="grid gap-1.5">
                <label htmlFor="statement-source" className={LABEL_CLASS}>
                  Cuenta de origen
                </label>
                <select
                  id="statement-source"
                  value={statementSourceId}
                  onChange={(event) => {
                    setStatementSourceId(event.target.value);
                    setStatementError('');
                  }}
                  disabled={statementSources.length === 0}
                  className={`${INPUT_CLASS} appearance-none cursor-pointer disabled:opacity-60`}
                >
                  {statementSources.length === 0 ? (
                    <option value="">Sin cuentas disponibles</option>
                  ) : (
                    <>
                      <option value="">Elegí una cuenta</option>
                      {statementSources.map((account) => (
                        <option key={account.id} value={account.id}>
                          {account.name} —{' '}
                          {moneyWithCurrency(account.balance, account.currency ?? 'ARS')}
                        </option>
                      ))}
                    </>
                  )}
                </select>
              </div>

              <div className="grid gap-1.5">
                <label htmlFor="statement-amount" className={LABEL_CLASS}>
                  Monto a transferir
                </label>
                <input
                  id="statement-amount"
                  type="text"
                  inputMode="decimal"
                  value={statementAmount}
                  onChange={(event) => {
                    setStatementAmount(event.target.value);
                    setStatementError('');
                  }}
                  placeholder="0"
                  className={INPUT_CLASS}
                  required
                />
                <p className="text-[0.7rem] text-muted">
                  Se transfiere a la tarjeta y el resumen queda saldado.
                </p>
              </div>

              {statementAnalysis.nextDueDate && (
                <p className="text-[0.7rem] text-muted">
                  Vencimiento: {shortDayFormatter.format(statementAnalysis.nextDueDate)}
                </p>
              )}

              {statementSources.length === 0 && (
                <p className="rounded-xl bg-medium-soft px-3 py-2 text-xs font-semibold text-medium">
                  Necesitás una cuenta en {statementCard.currency ?? 'ARS'} para pagar este
                  resumen.
                </p>
              )}

              {statementError && (
                <p
                  role="alert"
                  className="rounded-xl bg-danger-soft px-3 py-2.5 text-sm font-medium text-danger"
                >
                  {statementError}
                </p>
              )}
            </div>

            <div className="mt-4 flex justify-end gap-2 border-t border-line pt-3">
              <button
                type="button"
                onClick={() => setStatementCardId(null)}
                className="min-h-[42px] rounded-xl px-4 text-sm font-semibold text-muted transition-colors hover:bg-surface-3 hover:text-ink"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={statementSources.length === 0}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-accent px-5 text-sm font-bold text-accent-on shadow-sm transition-colors hover:bg-accent-ink disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Icon name="check" size={16} /> Pagar resumen
              </button>
            </div>
          </form>
        </div>
      )}

      <StatementImporterModal
        open={isImporterOpen}
        onClose={() => setIsImporterOpen(false)}
      />
    </div>
  );
}