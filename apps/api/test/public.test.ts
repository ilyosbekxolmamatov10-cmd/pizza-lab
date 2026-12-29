import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { migrate, seedSample } from '../src/db';
import { parseEnv } from '../src/env';
import { BOT_TOKEN, KEY, signInit, testDb } from './helpers';

/** Ochiq internetga chiqqan server: production sozlamasi, tunnel yoki proksi ortida */
const CODE = '48291573', SITE = 'https://pizza.trycloudflare.com';
let app: Awaited<ReturnType<typeof buildApp>>, db: Awaited<ReturnType<typeof testDb>>;
beforeAll(async () => {
  db = await testDb(); await migrate(db); await seedSample(db);
  app = await buildApp(db, parseEnv({ NODE_ENV: 'production', DATABASE_URL: 'pglite:x', BOT_TOKEN, INTERNAL_API_KEY: KEY, WEBAPP_URL: SITE, TRUST_PROXY: 'true', ADMIN_CODE: CODE }), { staticDirs: { mini: '/yoq', admin: '/yoq' } });
});
afterAll(async () => { await app.close(); await db.close(); });
const claim = (id: number, code = CODE, headers = {}) => app.inject({ method: 'POST', url: '/internal/first-admin', payload: { code, user: { id, first_name: 'Egasi' } }, headers: { 'x-internal-key': KEY, ...headers } });

describe('ochiq server', () => {
  it('sinov foydalanuvchilari yo‘q, X-Dev-User ishlamaydi', async () => {
    expect(await db.query('SELECT 1 FROM users')).toHaveLength(0);
    expect((await app.inject({ url: '/api/me', headers: { 'x-dev-user': '9001' } })).statusCode).toBe(401);
    expect((await db.query('SELECT 1 FROM news_posts')).length).toBeGreaterThan(0);
  });
  it('ichki yo‘llar tunnel orqali yopiq, kalit to‘g‘ri bo‘lsa ham', async () => {
    for (const h of [{ 'cf-connecting-ip': '1.1.1.1' }, { 'x-forwarded-for': '1.1.1.1' }, { 'x-real-ip': '1.1.1.1' }, { 'x-forwarded-proto': 'https' }, { 'x-railway-edge': 'ams' }]) {
      expect((await app.inject({ url: '/internal/has-admin', headers: { 'x-internal-key': KEY, ...h } })).statusCode).toBe(404);
      expect((await claim(7, CODE, h)).statusCode).toBe(404);
    }
    expect((await app.inject({ url: '/internal/has-admin', headers: { 'x-internal-key': 'x' } })).statusCode).toBe(401);
  });
  it('birinchi admin: faqat to‘g‘ri kod va faqat bir kishi', async () => {
    const has = async () => (await app.inject({ url: '/internal/has-admin', headers: { 'x-internal-key': KEY } })).json().admin;
    expect((await claim(7, '00000000')).statusCode).toBe(403);
    expect(await has()).toBe(false);
    const both = await Promise.all([claim(7), claim(8)]);
    expect(both.map((r) => r.statusCode).sort()).toEqual([200, 409]);
    expect(await has()).toBe(true);
    const [a] = await db.query<{ tg_id: number }>("SELECT tg_id FROM users WHERE role='admin'");
    expect((await claim(a!.tg_id)).statusCode).toBe(200); // kodni qayta yozsa xato chiqmaydi
    const stats = (id: number) => app.inject({ url: '/api/admin/stats', headers: { authorization: `tma ${signInit({ id, first_name: 'Egasi' })}` } });
    expect([(await stats(a!.tg_id)).statusCode, (await stats(99)).statusCode]).toEqual([200, 403]);
  });
  it('kodni terib topib bo‘lmaydi; kod berilmagan serverda bu yo‘l yopiq', async () => {
    const fresh = await testDb(); await migrate(fresh);
    const start = (ADMIN_CODE?: string) => buildApp(fresh, parseEnv({ NODE_ENV: 'production', DATABASE_URL: 'x', BOT_TOKEN, INTERNAL_API_KEY: KEY, WEBAPP_URL: SITE, ADMIN_CODE }), { staticDirs: { mini: '/yoq', admin: '/yoq' } });
    const send = async (a: typeof app, code: string) => (await a.inject({ method: 'POST', url: '/internal/first-admin', payload: { code, user: { id: 5, first_name: 'X' } }, headers: { 'x-internal-key': KEY } })).statusCode;
    const a = await start(CODE), b = await start();
    for (let i = 0; i < 5; i++) expect(await send(a, `0000000${i}`)).toBe(403);
    expect(await send(a, CODE)).toBe(403); // 5 xatodan keyin to'g'ri kod ham ishlamaydi
    expect(await send(b, '')).toBe(403);
    await a.close(); await b.close(); await fresh.close();
  });
  it('Railway’da mijoz IP’si X-Real-IP dan olinadi: bitta mijoz boshqalarni to‘sib qo‘ymaydi', async () => {
    const a = await buildApp(db, parseEnv({ NODE_ENV: 'production', DATABASE_URL: 'x', BOT_TOKEN, INTERNAL_API_KEY: KEY, WEBAPP_URL: SITE, CLIENT_IP_HEADER: 'X-Real-IP' }), { staticDirs: { mini: '/yoq', admin: '/yoq' } });
    const send = async (ip: string) => (await a.inject({ method: 'POST', url: '/api/orders', payload: {}, remoteAddress: '100.64.0.2', headers: { 'x-real-ip': ip, authorization: `tma ${signInit({ id: 51, first_name: 'A' })}` } })).statusCode;
    const codes: number[] = []; for (let i = 0; i < 11; i++) codes.push(await send('84.54.2.1'));
    expect(codes).toEqual([...Array(10).fill(400), 429]);
    expect(await send('84.54.2.2')).toBe(400);
    await a.close();
  });
  it('tokensiz server ochiladi, lekin hech kim kira olmaydi', async () => {
    const a = await buildApp(db, parseEnv({ NODE_ENV: 'production', DATABASE_URL: 'x', INTERNAL_API_KEY: KEY, WEBAPP_URL: SITE }), { staticDirs: { mini: '/yoq', admin: '/yoq' } });
    expect((await a.inject({ url: '/api/bootstrap' })).statusCode).toBe(200);
    for (const t of ['', BOT_TOKEN]) expect((await a.inject({ url: '/api/me', headers: { authorization: `tma ${signInit({ id: 7, first_name: 'X' }, undefined, t)}` } })).statusCode).toBe(401);
    await a.close();
  });
  it('soxta X-Forwarded-For chegarani aylanib o‘ta olmaydi, suratlar esa chegaraga kirmaydi', async () => {
    const order = (i: number, real: string) => app.inject({ method: 'POST', url: '/api/orders', payload: {}, remoteAddress: '127.0.0.1', headers: { 'x-forwarded-for': `9.9.9.${i}, ${real}`, authorization: `tma ${signInit({ id: 50, first_name: 'A' })}` } });
    const codes: number[] = []; for (let i = 0; i < 11; i++) codes.push((await order(i, '84.54.1.1')).statusCode);
    expect(codes).toEqual([...Array(10).fill(400), 429]);
    expect((await order(1, '84.54.1.2')).statusCode).toBe(400); // boshqa mijozga ta'sir qilmaydi
    const pics = await Promise.all(Array.from({ length: 320 }, () => app.inject({ url: '/media/x.webp', remoteAddress: '127.0.0.1', headers: { 'x-forwarded-for': '84.54.1.9' } })));
    expect(new Set(pics.map((r) => r.statusCode))).toEqual(new Set([404]));
  });
});
