// lib/sqlite.ts
import Database from '@tauri-apps/plugin-sql';
import { appLocalDataDir, join } from '@tauri-apps/api/path';

const isTauri = () =>
  typeof window !== 'undefined' &&
  ('__TAURI_INTERNALS__' in window || '__TAURI__' in window);

let dbPromise: Promise<Database> | null = null;

export async function getDb(): Promise<Database> {
  if (!isTauri()) {
    return {
      select: async <T>(_query: string, _bindValues?: unknown[]): Promise<T> => [] as unknown as T,
      execute: async (_query: string, _bindValues?: unknown[]) => ({ rowsAffected: 0, lastInsertId: 0 }),
    } as unknown as Database;
  }

  if (dbPromise) return dbPromise;

  dbPromise = (async () => {
    const rawPath = await join(await appLocalDataDir(), 'depa_data.db');
    const safePath = rawPath.replace(/\\/g, '/');
    const dbUrl = `sqlite:${safePath}`;

    const db = await Database.load(dbUrl);

    // Configuración de rendimiento y concurrencia
    await db.execute('PRAGMA journal_mode = WAL;');
    await db.execute('PRAGMA synchronous = NORMAL;');
    await db.execute('PRAGMA busy_timeout = 5000;');

    // 👇 CREACIÓN DE TABLAS (Restaurado y con la tabla de notas incluida)
    await db.execute(`
      CREATE TABLE IF NOT EXISTS items (
        id TEXT PRIMARY KEY, name TEXT, category TEXT, subcategory TEXT, price REAL, 
        priority TEXT, bought INTEGER, wishlist INTEGER, createdAt INTEGER, purchaseUrl TEXT, 
        imageUrl TEXT, imageData TEXT, storeName TEXT, storeLocation TEXT, dimensions TEXT, 
        installments TEXT, purchaseMonth TEXT, notes TEXT, brand TEXT, model TEXT, color TEXT, 
        warranty TEXT, orderNumber TEXT
      );
    `);
    
    await db.execute(`CREATE TABLE IF NOT EXISTS categories (name TEXT PRIMARY KEY);`);
    
    await db.execute(`
      CREATE TABLE IF NOT EXISTS accounts (
        id TEXT PRIMARY KEY, name TEXT, type TEXT, balance REAL, color TEXT, createdAt INTEGER
      );
    `);
    
    await db.execute(`
      CREATE TABLE IF NOT EXISTS transactions (
        id TEXT PRIMARY KEY, accountId TEXT, destinationAccountId TEXT, type TEXT, 
        amount REAL, date INTEGER, category TEXT, notes TEXT, linkedItemId TEXT
      );
    `);

    // 👇 Nueva tabla para que no falle "Mis Notas"
    await db.execute(`
      CREATE TABLE IF NOT EXISTS notes (
        id TEXT PRIMARY KEY, title TEXT, content TEXT, checklist TEXT, isChecklist INTEGER, 
        color TEXT, pinned INTEGER, archived INTEGER, tags TEXT, createdAt INTEGER, updatedAt INTEGER
      );
    `);

    return db;
  })().catch((error) => {
    dbPromise = null;
    console.error('❌ Error crítico al inicializar SQLite:', error);
    throw error;
  });

  return dbPromise;
}