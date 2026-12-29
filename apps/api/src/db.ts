import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import pg from 'pg';
import { ROOT } from './env';

/** So'rov bajaruvchi: baza yoki ochiq tranzaksiya. */
export interface Q { query<T = any>(sql: string, params?: unknown[]): Promise<T[]>; exec(sql: string): Promise<void> }
export interface Db extends Q { tx<T>(fn: (q: Q) => Promise<T>): Promise<T>; close(): Promise<void> }

pg.types.setTypeParser(pg.types.builtins.INT8, Number);

/** `postgres://…`, bo'sh (lokal PGlite) yoki `pglite:<papka>`: Telegram sinovi uchun alohida baza */
export async function openDb(url: string, dataDir = `${ROOT}.data/pglite`): Promise<Db> {
  if (url.startsWith('pglite:')) dataDir = resolve(ROOT, url.slice(7));
  else if (url) {
    // Vaqt chegaralari: baza qayta yonsa yoki tarmoq uzilsa, o'lik ulanish kutib turilmaydi, keyingi so'rov yangisini ochadi
    const pool = new pg.Pool({ connectionString: url, max: 10, connectionTimeoutMillis: 5000, idleTimeoutMillis: 10_000, keepAlive: true, keepAliveInitialDelayMillis: 10_000, query_timeout: 15_000, statement_timeout: 15_000, idle_in_transaction_session_timeout: 30_000 });
    pool.on('error', (e) => console.error('PostgreSQL ulanishi uzildi:', e.message));
    const wrap = (c: { query: pg.Pool['query'] }): Q => ({ query: async (sql, params) => (await c.query(sql, params as any[])).rows as any, exec: async (sql) => { await c.query(sql); } });
    return {
      ...wrap(pool),
      async tx(fn) {
        const c = await pool.connect();
        let healthy = true;
        try {
          await c.query('BEGIN');
          const r = await fn(wrap(c as any));
          await c.query('COMMIT');
          return r;
        } catch (e) {
          // Bekor qilishga ham javob bo'lmasa, ulanish o'lgan: hovuzga qaytarilmaydi
          healthy = await Promise.race([c.query('ROLLBACK').then(() => true, () => false), new Promise<boolean>((r) => { setTimeout(() => r(false), 2000).unref(); })]);
          throw e;
        } finally { c.release(!healthy); }
      },
      close: () => pool.end(),
    };
  }
  const { PGlite } = await import('@electric-sql/pglite');
  if (!dataDir.startsWith('memory://')) mkdirSync(dataDir, { recursive: true });
  const lite = await PGlite.create(dataDir);
  const wrap = (c: { query: (s: string, p?: any[]) => Promise<{ rows: any[] }>; exec: (s: string) => Promise<unknown> }): Q => ({ query: async (sql, params) => (await c.query(sql, params as any[])).rows as any, exec: async (sql) => { await c.exec(sql); } });
  return {
    ...wrap(lite), tx: (fn) => lite.transaction((t) => fn(wrap(t))) as any,
    close: () => lite.close(),
  };
}

export async function migrate(db: Db, log: (m: string) => void = () => {}): Promise<void> {
  await db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())');
  const dir = `${ROOT}infra/migrations/`;
  for (const name of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    const [done] = await db.query('SELECT 1 FROM schema_migrations WHERE name=$1', [name]);
    if (done) continue;
    // Yozuv va migratsiya bitta tranzaksiyada; parallel ishga tushishda PRIMARY KEY ikkinchisini to'xtatadi
    await db.tx(async (q) => {
      await q.query('INSERT INTO schema_migrations(name) VALUES ($1)', [name]);
      await q.exec(readFileSync(dir + name, 'utf8'));
    }).catch((e) => { throw new Error(`Migratsiya ${name}: ${e.message}`); });
    log(`Migratsiya bajarildi: ${name}`);
  }
}
/** Namunaviy ma'lumot bir marta yoziladi: admin panelda o'chirilgani qayta paydo bo'lmaydi. */
async function seedOnce(db: Db, mark: string, files: string[]): Promise<void> {
  const [done] = await db.query('SELECT 1 FROM schema_migrations WHERE name=$1', [mark]);
  if (done) return;
  await db.tx(async (q) => { for (const f of files) await q.exec(readFileSync(`${ROOT}infra/seeds/${f}`, 'utf8')); await q.query('INSERT INTO schema_migrations(name) VALUES ($1)', [mark]); });
}
/** Lokal ishlab chiqish: sinov foydalanuvchilari (9001 admin va boshqalar) ham yoziladi */
export const seedDev = (db: Db) => seedOnce(db, 'dev_seed_2', ['dev-users.sql', 'sample.sql']);
/** Faqat namuna bannerlar, promo va manzil. Foydalanuvchi yo'q: ochiq internetda begona ID admin bo'lib qolmasin. */
export const seedSample = (db: Db) => seedOnce(db, 'sample_seed_1', ['sample.sql']);
