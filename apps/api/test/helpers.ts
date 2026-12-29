import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { createHmac, randomBytes } from 'node:crypto';
import { buildApp } from '../src/app';
import { migrate, openDb, seedDev } from '../src/db';
import { parseEnv } from '../src/env';

function fixtures() {
  const dir = mkdtempSync(join(tmpdir(), 'pizza-'));
  for (const d of ['mini', 'admin']) { mkdirSync(join(dir, d, 'assets'), { recursive: true }); writeFileSync(join(dir, d, 'index.html'), `<title>${d}</title>`); writeFileSync(join(dir, d, 'assets/a.js'), '1'); }
  writeFileSync(join(dir, 'mini/assets/a.js.gz'), gzipSync('1'));
  mkdirSync(join(dir, 'mini/media')); writeFileSync(join(dir, 'mini/media/v.mp4'), '0123456789');
  return { mini: join(dir, 'mini'), admin: join(dir, 'admin') };
}
export const BOT_TOKEN = '1:TEST';
export const KEY = 'k'.repeat(32);
export function signInit(user: object, authDate = Math.floor(Date.now() / 1000), token = BOT_TOKEN) {
  const p = new URLSearchParams({ auth_date: String(authDate), query_id: 'q', signature: 'x', user: JSON.stringify(user) });
  const check = [...p].map(([k, v]) => `${k}=${v}`).sort().join('\n');
  p.set('hash', createHmac('sha256', createHmac('sha256', 'WebAppData').update(token).digest()).update(check).digest('hex'));
  return p.toString();
}
/** Odatda xotiradagi PGlite. TEST_DATABASE_URL berilsa, haqiqiy PostgreSQL'da har safar yangi bo'sh baza. */
export async function testDb() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) return openDb('', 'memory://');
  const name = `sinov_${randomBytes(6).toString('hex')}`, admin = await openDb(url);
  await admin.query(`CREATE DATABASE ${name}`); await admin.close();
  return openDb(url.replace(/\/[^/]*$/, `/${name}`));
}
export async function setup(extra: Record<string, string> = {}) {
  const db = await testDb();
  await migrate(db); await seedDev(db);
  const env = parseEnv({ NODE_ENV: 'development', BOT_TOKEN, INTERNAL_API_KEY: KEY, WEBAPP_URL: 'https://t.example', ...extra });
  const app = await buildApp(db, env, { staticDirs: fixtures() });
  let n = 0; // har so'rov boshqa manzildan: testlar buyurtma chegarasiga (daqiqasiga 10 ta) urilmasin
  const call = async (tg: number | null, method: string, url: string, body?: object, headers: Record<string, string> = {}) => {
    const r = await app.inject({ method: method as 'GET', url, payload: body, remoteAddress: `10.0.${n >> 8}.${n++ & 255}`, headers: { ...(tg ? { authorization: `tma ${signInit({ id: tg, first_name: 'Ali' })}` } : {}), ...headers } });
    return { status: r.statusCode, body: r.json() as any };
  };
  return { db, app, call };
}
export const pizza = { type: 'pizza', base: 'pepperoni_pizza', size_cm: 30, dough: 'classic', sauce: 'tomato', toppings: [{ slug: 'mozzarella', left: 1, right: 1 }, { slug: 'pepperoni', left: 2, right: 2 }], qty: 1 };
export const order = (o: object = {}) => ({ items: [pizza], fulfillment: 'pickup', phone: '+998 90 123 45 67', payment_method: 'cash', idempotency_key: crypto.randomUUID(), expected_total: 65000, ...o });
