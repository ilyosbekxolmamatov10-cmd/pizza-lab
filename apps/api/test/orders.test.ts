import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseEnv } from '../src/env';
import { KEY, order, pizza, setup, signInit } from './helpers';

let s: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => { s = await setup(); });
afterAll(async () => { await s.app.close(); await s.db.close(); });
const place = async (o: object = {}, tg = 1001) => { const r = await s.call(tg, 'POST', '/api/orders', order(o)); expect(r.status, JSON.stringify(r.body)).toBe(201); return r.body; };

describe('autentifikatsiya', () => {
  const me = (init: string) => s.call(null, 'GET', '/api/me', undefined, { authorization: `tma ${init}` });
  it('to‘g‘ri imzoni qabul qiladi', async () => expect((await me(signInit({ id: 5, first_name: 'Vali' }))).body.full_name).toBe('Vali'));
  it('buzilgan, begona token yoki eskirgan imzoni rad etadi', async () => {
    expect((await me(signInit({ id: 5, first_name: 'V' }).replace('%22id%22%3A5', '%22id%22%3A9001'))).status).toBe(401);
    expect((await me(signInit({ id: 5, first_name: 'V' }, undefined, '2:OTHER'))).status).toBe(401);
    expect((await me(signInit({ id: 5, first_name: 'V' }, Date.now() / 1000 - 90000))).status).toBe(401);
  });
  it('DEV_AUTH yoqilmagan bo‘lsa X-Dev-User ishlamaydi', async () => expect((await s.call(null, 'GET', '/api/me', undefined, { 'x-dev-user': '9001' })).status).toBe(401));
  it('production’da DEV_AUTH bilan ishga tushmaydi', () => expect(() => parseEnv({ DEV_AUTH: 'true', DATABASE_URL: 'x', BOT_TOKEN: 'x', WEBAPP_URL: 'x', INTERNAL_API_KEY: KEY })).toThrow(/DEV_AUTH/));
});

describe('narx serverda', () => {
  const quote = async (o: object) => (await s.call(null, 'POST', '/api/quote', { items: [pizza], fulfillment: 'pickup', ...o })).body;
  it('hajm koeffitsientini qo‘llaydi', async () => {
    expect((await quote({})).total_uzs).toBe(65000);
    expect((await quote({ items: [{ ...pizza, size_cm: 25 }] })).total_uzs).toBe(52000);
    expect((await quote({ items: [{ ...pizza, size_cm: 35 }] })).total_uzs).toBe(84500);
  });
  it('mijoz yuborgan narxga ishonmaydi', async () => {
    expect((await quote({ items: [{ ...pizza, unit_price_uzs: 1 }] })).total_uzs).toBe(65000);
    const r = await s.call(1001, 'POST', '/api/orders', order({ expected_total: 1 }));
    expect([r.status, r.body.code, r.body.details.quote.total_uzs]).toEqual([409, 'PRICE_CHANGED', 65000]);
  });
  it('maxCount va takroriy masalliqni tekshiradi', async () => {
    expect((await quote({ items: [{ ...pizza, toppings: [{ slug: 'onion', left: 4, right: 0 }] }] })).code).toBe('MAX_COUNT');
    expect((await quote({ items: [{ ...pizza, toppings: [{ slug: 'onion', left: 3, right: 3 }, { slug: 'onion', left: 3, right: 3 }] }] })).code).toBe('DUPLICATE_TOPPING');
  });
  it('mavjud bo‘lmagan masalliqni rad etadi', async () => {
    const [it] = await s.db.query("SELECT id FROM catalog_items WHERE slug='olive'");
    const url = `/api/admin/catalog/${it.id}/availability`;
    expect((await s.call(9003, 'PATCH', url, { is_available: false })).status).toBe(200);
    expect((await quote({ items: [{ ...pizza, toppings: [{ slug: 'olive', left: 1, right: 1 }] }] })).code).toBe('ITEM_UNAVAILABLE');
    await s.call(9003, 'PATCH', url, { is_available: true });
  });
  it('promo faqat mahsulotga; minimal summa va limit ishlaydi', async () => {
    const q = await quote({ promo_code: 'lab10', fulfillment: 'delivery', zone_id: 1 });
    expect([q.discount_uzs, q.delivery_fee_uzs, q.total_uzs]).toEqual([6500, 12000, 70500]);
    expect((await quote({ promo_code: 'LAB10', items: [{ ...pizza, size_cm: 25 }] })).promo.applied).toBe(false);
    await s.db.query("INSERT INTO promo_codes (code,discount_type,discount_value,usage_limit) VALUES ('ONCE','fixed',5000,1)");
    const o = await place({ promo_code: 'ONCE', expected_total: 60000 });
    expect((await quote({ promo_code: 'ONCE' })).promo.applied).toBe(false);
    await s.call(9002, 'POST', `/api/admin/orders/${o.id}/status`, { to: 'cancelled', reason: 'test' });
    expect((await quote({ promo_code: 'ONCE' })).promo.applied).toBe(true);
  });
  it('xaritadagi nuqta tanlangan arzon hududdan ustun', async () => {
    const sq = (a: number) => ({ type: 'Polygon', coordinates: [[[a, 0], [a + 1, 0], [a + 1, 1], [a, 1], [a, 0]]] });
    const set = (id: number, g: object | null) => s.db.query('UPDATE delivery_zones SET polygon_geojson=$2::jsonb WHERE id=$1', [id, g && JSON.stringify(g)]);
    await set(1, sq(0)); await set(2, sq(5));
    expect((await quote({ fulfillment: 'delivery', zone_id: 1, lat: 0.5, lng: 5.5 })).zone.id).toBe(2);
    expect((await quote({ fulfillment: 'delivery', zone_id: 1, lat: 50, lng: 50 })).blockers).toHaveLength(1);
    await set(1, null); await set(2, null);
  });
});

describe('buyurtma', () => {
  it('bir xil kalit bilan ikki marta yuborilsa bitta buyurtma bo‘ladi', async () => {
    const body = order();
    const [a, b] = await Promise.all([s.call(1001, 'POST', '/api/orders', body), s.call(1001, 'POST', '/api/orders', body)]);
    expect(a.body.id).toBe(b.body.id);
  });
  it('begona buyurtma ko‘rinmaydi', async () => { const o = await place(); expect((await s.call(1002, 'GET', `/api/orders/${o.id}`)).status).toBe(404); });
  it('bitta manzildan daqiqasiga 10 tadan ortiq buyurtma o‘tmaydi', async () => {
    const send = () => s.app.inject({ method: 'POST', url: '/api/orders', payload: {}, remoteAddress: '10.9.9.9', headers: { authorization: `tma ${signInit({ id: 1001, first_name: 'A' })}` } });
    const codes: number[] = []; for (let i = 0; i < 11; i++) codes.push((await send()).statusCode);
    expect(codes).toEqual([...Array(10).fill(400), 429]);
  });
  it('ulanmagan to‘lov usulini rad etadi', async () => expect((await s.call(1001, 'POST', '/api/orders', order({ payment_method: 'payme' }))).body.code).toBe('PAYMENT_DISABLED'));
  it('5 bosqich, RBAC va har bosqichda xabarnoma', async () => {
    const o = await place({ fulfillment: 'delivery', zone_id: 1, address_text: 'Uy 1', expected_total: 77000 });
    const to = (tg: number, st: string) => s.call(tg, 'POST', `/api/admin/orders/${o.id}/status`, { to: st });
    expect((await to(1001, 'preparing')).status).toBe(403);
    expect((await to(9002, 'baking')).status).toBe(409);
    expect((await to(9002, 'preparing')).status).toBe(200);
    const k = (await s.call(9003, 'GET', '/api/admin/orders')).body.find((x: any) => x.id === o.id);
    expect([k.contact_phone, k.address_text, k.customer_name]).toEqual(['', null, '']);
    expect((await to(9003, 'baking')).status).toBe(200);
    expect((await to(9004, 'delivering')).status).toBe(200);
    expect((await to(9004, 'delivered')).status).toBe(200);
    expect((await to(9001, 'cancelled')).status).toBe(422);
    const mine = (await s.call(1001, 'GET', `/api/orders/${o.id}`)).body;
    expect(mine.logs.map((l: any) => l.to_status)).toEqual(['received', 'preparing', 'baking', 'delivering', 'delivered']);
    const [n] = await s.db.query('SELECT count(*)::int c FROM notifications n JOIN order_status_logs l ON l.id=n.status_log_id WHERE l.order_id=$1', [o.id]);
    expect(n.c).toBe(5);
  });
  it('navbat: claim → ack notified_tg ni belgilaydi, kalitsiz yopiq', async () => {
    const o = await place(), h = { 'x-internal-key': KEY };
    expect((await s.call(null, 'POST', '/internal/claim', {})).status).toBe(401);
    let all: any[] = [], batch: any[];
    do { batch = (await s.call(null, 'POST', '/internal/claim', {}, h)).body; all = all.concat(batch); } while (batch.length);
    expect(all.some((n) => n.chat_id === 9001 && n.text.includes(o.order_number) && n.text.includes('Naqd'))).toBe(true);
    const mine = all.find((n) => n.chat_id === 1001 && n.text.includes(o.order_number));
    expect((await s.call(null, 'POST', '/internal/ack', { id: mine.id, ok: true }, h)).status).toBe(200);
    expect((await s.db.query('SELECT notified_tg FROM order_status_logs WHERE order_id=$1', [o.id]))[0].notified_tg).toBe(true);
  });
});

describe('admin', () => {
  it('operator narxni o‘zgartira olmaydi, admin o‘zgartiradi', async () => {
    const it = (await s.call(9002, 'GET', '/api/admin/catalog')).body.find((c: any) => c.slug === 'cola_05');
    const { id, ...v } = it;
    expect((await s.call(9002, 'PUT', `/api/admin/catalog/${id}`, v)).status).toBe(403);
    expect((await s.call(9001, 'PUT', `/api/admin/catalog/${id}`, { ...v, price_uzs: 9500 })).body.price_uzs).toBe(9500);
    const p = (await s.call(9001, 'GET', '/api/admin/catalog')).body.find((c: any) => c.slug === 'margarita');
    const { id: pid, ...pv } = p;
    expect((await s.call(9001, 'PUT', `/api/admin/catalog/${pid}`, pv)).body.recipe_json).toEqual(p.recipe_json);
  });
  it('promo, hudud, yangilik, sozlama, rol va statistika', async () => {
    const promo = { code: 'new5', discount_type: 'percent', discount_value: 5, min_subtotal_uzs: 0, expires_at: null, usage_limit: null, is_active: true };
    expect((await s.call(9001, 'POST', '/api/admin/promos', promo)).body.code).toBe('NEW5');
    expect((await s.call(9001, 'POST', '/api/admin/promos', promo)).status).toBe(409);
    expect((await s.call(9001, 'POST', '/api/admin/promos', { ...promo, code: 'BAD', discount_value: 150 })).status).toBe(400);
    expect((await s.call(9001, 'POST', '/api/admin/news', { title_uz: 'x', body_uz: '', image_url: 'javascript:alert(1)', is_banner: false, is_published: true })).status).toBe(400);
    expect((await s.call(9001, 'POST', '/api/admin/news', { title_uz: 'x', body_uz: '', image_url: '/media/../.env', is_banner: false, is_published: true })).status).toBe(400);
    expect((await s.call(9001, 'POST', '/api/admin/news', { title_uz: 'x', body_uz: '', image_url: '/media/banner-box.webp', is_banner: false, is_published: false })).status).toBe(201);
    const [u] = await s.db.query('SELECT id FROM users WHERE tg_id=1001');
    expect((await s.call(9002, 'PATCH', `/api/admin/users/${u.id}/role`, { role: 'admin' })).status).toBe(403);
    const stats = (await s.call(9001, 'GET', '/api/admin/stats')).body;
    expect(stats.days).toHaveLength(14);
    expect(stats.days[0].revenue_uzs).toBe(77000);
    expect(stats.toppings[0].name_uz).toBe('Pepperoni');
  });
  it('yopiq payt buyurtma olinmaydi', async () => {
    const cfg = (await s.call(9001, 'GET', '/api/admin/settings')).body;
    await s.call(9001, 'PUT', '/api/admin/settings', { ...cfg, accepting_orders: false });
    expect((await s.call(1001, 'POST', '/api/orders', order())).body.code).toBe('CLOSED');
    await s.call(9001, 'PUT', '/api/admin/settings', { ...cfg, accepting_orders: true });
  });
});

describe('statik sahifalar', () => {
  it('Mini App, admin, SPA yo‘llari va kesh', async () => {
    const get = (url: string) => s.app.inject({ method: 'GET', url });
    for (const [url, title] of [['/', 'mini'], ['/builder/custom', 'mini'], ['/admin/', 'admin'], ['/admin/x', 'admin']] as const) { const r = await get(url); expect([r.statusCode, r.body]).toEqual([200, `<title>${title}</title>`]); expect(r.headers['cache-control']).toBe('no-cache'); }
    expect((await get('/assets/a.js')).headers['cache-control']).toContain('immutable');
    const js = await s.app.inject({ method: 'GET', url: '/assets/a.js', headers: { 'accept-encoding': 'gzip' } });
    expect([js.statusCode, js.headers['content-encoding'], js.headers['content-type'], js.headers['cache-control']]).toEqual([200, 'gzip', expect.stringContaining('javascript'), expect.stringContaining('immutable')]);
    // iPhone videoni faqat server Range so'roviga 206 bilan javob bersa ijro etadi
    const part = await s.app.inject({ method: 'GET', url: '/media/v.mp4', headers: { range: 'bytes=2-4' } });
    expect([part.statusCode, part.body, part.headers['content-type'], part.headers['cache-control']]).toEqual([206, '234', 'video/mp4', 'public, max-age=86400']);
    for (const url of ['/assets/none.js', '/api/none', '/toppings/none.webp']) expect((await get(url)).statusCode).toBe(404);
  });
});
