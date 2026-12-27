import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidCalendarDate,
  normalizeIsoDateKey,
  normalizeMonth,
  toArs,
  clampDebtPayment,
} from '../lib/utils.ts';

test('isValidCalendarDate rechaza fechas inexistentes y bisiestos inválidos', () => {
  assert.equal(isValidCalendarDate(2026, 2, 28), true);
  assert.equal(isValidCalendarDate(2024, 2, 29), true); // año bisiesto
  assert.equal(isValidCalendarDate(2026, 2, 1), true); // default day = 1
  assert.equal(isValidCalendarDate(2026, 2, 29), false);
  assert.equal(isValidCalendarDate(2026, 4, 31), false);
  assert.equal(isValidCalendarDate(2026, 13, 1), false);
  assert.equal(isValidCalendarDate(2026, 2, 1.5), false);
});

test('normalizeIsoDateKey normaliza fechas ISO válidas y descarta inválidas', () => {
  assert.equal(normalizeIsoDateKey('2026-07-05'), '2026-07-05');
  assert.equal(normalizeIsoDateKey(' 2026-12-27 '), '2026-12-27');
  assert.equal(normalizeIsoDateKey('2026-02-30'), null);
  assert.equal(normalizeIsoDateKey(''), null);
});

test('normalizeMonth valida YYYY-MM real y descarta meses fuera de rango', () => {
  assert.equal(normalizeMonth('2026-01'), '2026-01');
  assert.equal(normalizeMonth('2026-12'), '2026-12');
  assert.equal(normalizeMonth('2026-00'), null);
  assert.equal(normalizeMonth('2026-13'), null);
  assert.equal(normalizeMonth('2026-2'), null);
});

test('toArs convierte USD con usdRate y mantiene ARS intacto', () => {
  assert.equal(toArs(100, 'ARS', 1200), 100);
  assert.equal(toArs(50, 'USD', 1200), 60000);
  assert.equal(toArs(0, 'USD', 1200), 0);
});

test('clampDebtPayment recorta excedentes, redondea y calcula remainingAmount', () => {
  const debt = { totalAmount: 1000, paidAmount: 650 };

  const partial = clampDebtPayment(debt, 200);
  assert.equal(partial.appliedAmount, 200);
  assert.equal(partial.remainingAmount, 150);

  const overpay = clampDebtPayment(debt, 900);
  assert.equal(overpay.appliedAmount, 350);
  assert.equal(overpay.remainingAmount, 0);

  const invalid = clampDebtPayment(debt, -50);
  assert.equal(invalid.appliedAmount, 0);
  assert.equal(invalid.remainingAmount, 350);
});