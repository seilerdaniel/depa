import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyToBalances,
  applyTransactionBatchToBalances,
  revertFromBalances,
} from '../state/financeLedger.ts';

function makeAccounts() {
  return [
    { id: 'acc-1', name: 'Banco ARS', type: 'banco', balance: 1000, currency: 'ARS', color: 'accent', createdAt: 1 },
    { id: 'acc-2', name: 'Billetera', type: 'efectivo', balance: 500, currency: 'ARS', color: 'accent', createdAt: 1 },
  ];
}

test('batch coincide con applyToBalances secuencial en ingresos, gastos y transferencias', () => {
  const initial = makeAccounts();
  const txs = [
    { id: 't1', accountId: 'acc-1', destinationAccountId: null, type: 'ingreso', amount: 250, date: 1, category: 'Sueldo', createdAt: 1 },
    { id: 't2', accountId: 'acc-2', destinationAccountId: null, type: 'gasto', amount: 120.5, date: 2, category: 'Súper', createdAt: 2 },
    { id: 't3', accountId: 'acc-1', destinationAccountId: 'acc-2', type: 'transferencia', amount: 300, destinationAmount: 300, date: 3, category: 'Transferencia', createdAt: 3 },
    { id: 't4', accountId: 'acc-1', destinationAccountId: null, type: 'transferencia', amount: 50, date: 4, category: 'Transferencia', createdAt: 4 },
  ];

  let sequential = makeAccounts();
  for (const tx of txs) {
    sequential = applyToBalances(sequential, tx);
  }

  const batch = applyTransactionBatchToBalances(initial, txs);
  assert.deepEqual(batch, sequential);
});

test('revertFromBalances anula exactamente applyToBalances incluyendo destinationAmount', () => {
  const initial = makeAccounts();
  const transfer = {
    id: 't-fx',
    accountId: 'acc-1',
    destinationAccountId: 'acc-2',
    type: 'transferencia',
    amount: 200,
    destinationAmount: 185.75,
    date: 10,
    category: 'Transferencia',
    createdAt: 10,
  };

  const applied = applyToBalances(initial, transfer);
  assert.deepEqual(
    applied.map((a) => [a.id, a.balance]),
    [
      ['acc-1', 800],
      ['acc-2', 685.75],
    ],
  );

  const reverted = revertFromBalances(applied, transfer);
  assert.deepEqual(reverted, initial);
});

test('applyTransactionBatchToBalances con arreglo vacío devuelve la misma referencia', () => {
  const initial = makeAccounts();
  const result = applyTransactionBatchToBalances(initial, []);
  assert.equal(result, initial);
});