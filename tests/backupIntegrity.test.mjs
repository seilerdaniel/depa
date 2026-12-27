import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BACKUP_VERSION,
  BackupValidationError,
  normalizeBackupPayload,
  validateBackupVersion,
} from '../lib/backupValidation.ts';
import {
  assertStorageLoadSucceeded,
  captureStorageLoadFailures,
  clearStorageLoadFailure,
  recordStorageLoadFailure,
  resetStorageLoadFailures,
  restoreStorageLoadFailures,
} from '../lib/storageHealth.ts';

test('validateBackupVersion acepta v1..v9 y rechaza faltantes o futuras', () => {
  assert.equal(validateBackupVersion(BACKUP_VERSION), 9);
  assert.equal(validateBackupVersion(1), 1);

  assert.throws(
    () => validateBackupVersion(undefined),
    (err) => err instanceof BackupValidationError && err.code === 'MISSING_VERSION',
  );
  assert.throws(
    () => validateBackupVersion(10),
    (err) => err instanceof BackupValidationError && err.code === 'UNSUPPORTED_VERSION',
  );
});

test('normalizeBackupPayload rechaza items inválidos y conserva calendario v9', () => {
  assert.throws(
    () => normalizeBackupPayload({ version: 9, items: [{ roto: true }] }),
    (err) => err instanceof BackupValidationError && err.code === 'INVALID_ITEMS',
  );

  const normalized = normalizeBackupPayload({
    version: 9,
    items: [{ id: 'i1', name: 'Mesa', price: 100, category: 'Muebles' }],
    calendarEvents: [
      {
        id: 'e1',
        title: 'Control',
        date: '2026-12-28',
        category: 'salud',
        color: 'sky',
        recurrence: { freq: 'weekly', exceptions: ['2027-01-04'] },
      },
    ],
  });
  assert.equal(normalized.calendarEvents.length, 1);
  assert.deepEqual(normalized.calendarEvents[0].recurrence?.exceptions, ['2027-01-04']);
});

test('storageHealth bloquea escrituras tras fallo y permite rollback del registro', () => {
  resetStorageLoadFailures();
  recordStorageLoadFailure('items', new Error('SQLITE_IOERR'));
  assert.throws(() => assertStorageLoadSucceeded('items'), /STORAGE_LOAD_FAILED|items/i);

  const snap = captureStorageLoadFailures();
  clearStorageLoadFailure('items');
  assert.doesNotThrow(() => assertStorageLoadSucceeded('items'));

  restoreStorageLoadFailures(snap);
  assert.throws(() => assertStorageLoadSucceeded('items'));
  resetStorageLoadFailures();
});