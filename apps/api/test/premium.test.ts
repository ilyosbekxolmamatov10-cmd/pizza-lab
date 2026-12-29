import { mkdirSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { itemDetails, type OrderItemView } from '@pizza-lab/shared';
import { KEY, order, pizza, setup } from './helpers';

let s: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => { s = await setup(); });
afterAll(async () => { await s.app.close(); await s.db.close(); });
const internal = { 'x-internal-key': KEY };
const place = async (o: object = {}) => { const r = await s.call(1001, 'POST', '/api/orders', order(o)); expect(r.status, JSON.stringify(r.body)).toBe(201); return r.body; };
const quote = async (line: object) => (await s.call(null, 'POST', '/api/quote', { items: [line], fulfillment: 'pickup' })).body;
const to = (id: number, st: string) => s.call(9001, 'POST', `/api/admin/orders/${id}/status`, { to: st });
const deliver = async (id: number) => { for (const st of ['preparing', 'baking', 'delivering', 'delivered']) expect((await to(id, st)).status).toBe(200); };
/** Chapda pepperoni va tomat, o'ngda tovuq va BBQ */
const half = { ...pizza, half: { base: 'bbq_chicken', sauce: 'bbq' }, toppings: [{ slug: 'mozzarella', left: 1, right: 1 }, { slug: 'pepperoni', left: 2, right: 0 }, { slug: 'chicken', left: 0, right: 2 }] };

describe('yarim-yarim pizza', () => {
  it('yarim porsiya yarim narx, sous va asos o‘rtacha', async () => {
    // 35000 + (0+3000)/2 + 8000 + 11000 + 10000 = 65500
    expect((await quote(half)).total_uzs).toBe(65500);
    // 4 pishloq asosi 48000: (35000+48000)/2 = 41500, sous (0+3000)/2
    expect((await quote({ ...pizza, toppings: [], half: { base: 'four_cheese', sauce: 'creamy' } })).total_uzs).toBe(43000);
    expect((await quote({ ...pizza, toppings: [{ slug: 'onion', left: 1, right: 0 }] })).total_uzs).toBe(37000);
  });
  it('har bir yarmida limit alohida, bo‘sh masalliq qabul qilinmaydi', async () => {
    expect((await quote({ ...pizza, toppings: [{ slug: 'onion', left: 3, right: 1 }] })).total_uzs).toBe(43000);
    expect((await quote({ ...pizza, toppings: [{ slug: 'onion', left: 1, right: 4 }] })).code).toBe('MAX_COUNT');
    expect((await quote({ ...pizza, toppings: [{ slug: 'onion', left: 0, right: 0 }] })).code).toBe('VALIDATION');
    expect((await quote({ ...half, half: { base: 'cola_05', sauce: 'bbq' } })).code).toBe('ITEM_UNKNOWN');
  });
  it('oshxona chap va o‘ngni aniq ko‘radi', async () => {
    const o = await place({ items: [half], expected_total: 65500 }), i: OrderItemView = o.items[0];
    expect([i.title_uz, i.half_slug, i.half_sauce_key]).toEqual(['Pepperoni / BBQ Chicken', 'bbq_chicken', 'bbq']);
    expect(itemDetails(i)).toBe('30 sm, Klassik, Mozzarella\nChap yarmi: Tomat sous, Pepperoni ×2\nO‘ng yarmi: BBQ sous, Tovuq go‘shti ×2');
    const [n] = await s.db.query('SELECT text,photo_order_id FROM notifications WHERE chat_id=9001 ORDER BY id DESC LIMIT 1');
    expect(n.text).toContain('O‘ng yarmi: BBQ sous, Tovuq go‘shti ×2');
    expect(n.photo_order_id).toBe(o.id);
  });
  it('eski buyurtmalar (count) ham to‘g‘ri o‘qiladi', () => {
    const old = { size_cm: 30, dough_name: 'Klassik', sauce_name: 'Tomat', half_sauce_name: null, toppings_json: [{ slug: 'olive', name_uz: 'Zaytun', count: 2 }] } as OrderItemView;
    expect(itemDetails(old)).toBe('30 sm, Klassik, Tomat sous, Zaytun ×2');
  });
});

describe('pizza surati', () => {
  const photo = async (url: string) => { const r = await s.app.inject({ method: 'GET', url, headers: internal }); return { status: r.statusCode, type: r.headers['content-type'], buf: r.rawPayload }; };
  const mean = async (buf: Buffer, left: number) => { const { channels } = await sharp(await sharp(buf).extract({ left, top: 340, width: 260, height: 400 }).png().toBuffer()).stats(); return channels.map((c) => c.mean); };
  it('yarim-yarim buyurtmaning ikki yarmi har xil chiqadi', async () => {
    const line = { ...pizza, toppings: [{ slug: 'mozzarella', left: 1, right: 0 }] }; // chap: pishloq, o'ng: faqat tomat sous
    const o = await place({ items: [line], expected_total: 39000 }), p = await photo(`/internal/orders/${o.id}/photo`);
    expect([p.status, p.type]).toEqual([200, 'image/jpeg']);
    const m = await sharp(p.buf).metadata();
    expect([m.width, m.height]).toEqual([1080, 1080]);
    const [l, r] = [await mean(p.buf, 220), await mean(p.buf, 600)];
    expect(l[1]! - r[1]!).toBeGreaterThan(40); // pishloqda yashil kanal ancha yuqori
    if (process.env.PHOTO_DIR) {
      mkdirSync(process.env.PHOTO_DIR, { recursive: true });
      const full = await place({ items: [{ ...half, size_cm: 35, dough: 'cheese_crust' }], expected_total: 101000 });
      writeFileSync(`${process.env.PHOTO_DIR}/half.jpg`, (await photo(`/internal/orders/${full.id}/photo`)).buf);
    }
  });
  it('botdagi “Buyurtmalarim” ro‘yxati va surat manzili bir-biriga xalaqit bermaydi', async () => {
    const o = await place(), list = await s.call(null, 'GET', '/internal/orders/1001', undefined, internal);
    expect([list.status, list.body[0].id, list.body[0].status]).toEqual([200, o.id, 'Buyurtma qabul qilindi']);
    expect(list.body.length).toBeLessThanOrEqual(5);
    const { code } = (await s.call(1001, 'POST', '/api/shares', { name: 'Surat', line: half })).body;
    expect(await photo(`/internal/shares/${code}/photo`)).toMatchObject({ status: 200, type: 'image/jpeg' });
  });
  it('pizzasiz buyurtmada surat yo‘q, kalitsiz yopiq', async () => {
    const o = await place({ items: [{ type: 'product', slug: 'cola_05', qty: 1 }], expected_total: 9000 });
    expect((await photo(`/internal/orders/${o.id}/photo`)).status).toBe(404);
    expect((await s.app.inject({ method: 'GET', url: `/internal/orders/${o.id}/photo` })).statusCode).toBe(401);
    const [n] = await s.db.query('SELECT photo_order_id FROM notifications ORDER BY id DESC LIMIT 1');
    expect(n.photo_order_id).toBeNull();
  });
});

describe('kutish vaqti', () => {
  const left = (o: any) => Math.round((new Date(o.eta_at).getTime() - Date.now()) / 60000);
  it('tayyorlash va yo‘l vaqti, har bosqichda yangilanadi', async () => {
    const q = (await s.call(null, 'POST', '/api/quote', { items: [pizza], fulfillment: 'delivery', zone_id: 1 })).body;
    expect(q.eta_minutes).toBe(45);
    const o = await place({ fulfillment: 'delivery', zone_id: 1, address_text: 'Uy', expected_total: 77000 }), get = async () => (await s.call(1001, 'GET', `/api/orders/${o.id}`)).body;
    expect(left(o)).toBe(45);
    await to(o.id, 'preparing'); await to(o.id, 'baking');
    expect(left(await get())).toBe(30);
    expect((await s.call(1001, 'POST', `/api/admin/orders/${o.id}/delay`, { minutes: 10 })).status).toBe(403);
    expect((await s.call(9002, 'POST', `/api/admin/orders/${o.id}/delay`, { minutes: 10 })).status).toBe(200);
    expect(left(await get())).toBe(40);
    const [n] = await s.db.query('SELECT text FROM notifications WHERE chat_id=1001 ORDER BY id DESC LIMIT 1');
    expect(n.text).toMatch(/kechikyapmiz.*\n.*\d\d:\d\d/);
    await to(o.id, 'delivering'); expect(left(await get())).toBe(20);
    await to(o.id, 'delivered'); expect((await get()).eta_at).toBeNull();
    expect((await s.call(9002, 'POST', `/api/admin/orders/${o.id}/delay`, { minutes: 10 })).status).toBe(409);
  });
  it('qabul qilishdan oldin qo‘shilgan daqiqalar yo‘qolmaydi', async () => {
    const o = await place({ fulfillment: 'delivery', zone_id: 1, address_text: 'Uy', expected_total: 77000 }), now = async () => left((await s.call(1001, 'GET', `/api/orders/${o.id}`)).body);
    await s.call(9002, 'POST', `/api/admin/orders/${o.id}/delay`, { minutes: 10 });
    await to(o.id, 'preparing');
    expect(await now()).toBe(55);
    // Qabul qilish cho'zilib, va'da qilingan vaqt o'tib ketgan bo'lsa: hozirdan qayta sanaladi
    await s.db.query("UPDATE orders SET eta_at=now()-interval '5 minutes', status='received' WHERE id=$1", [o.id]);
    await to(o.id, 'preparing');
    expect(await now()).toBe(45);
  });
});

describe('baho', () => {
  it('faqat topshirilgan o‘z buyurtmasiga, bir marta; past baho xodimga boradi', async () => {
    const o = await place(), rate = (tg: number, stars: number) => s.call(tg, 'POST', `/api/orders/${o.id}/review`, { stars, comment: '<b>sovuq</b>' });
    expect((await rate(1001, 5)).status).toBe(409);
    await deliver(o.id);
    expect((await rate(1002, 5)).status).toBe(404);
    expect((await rate(1001, 6)).status).toBe(400);
    expect((await rate(1001, 2)).body.stars).toBe(2);
    expect((await rate(1001, 5)).body.code).toBe('ALREADY_RATED');
    expect((await s.call(1001, 'GET', `/api/orders/${o.id}`)).body.review.stars).toBe(2);
    const [n] = await s.db.query("SELECT text FROM notifications WHERE chat_id=9002 AND text LIKE '%2 yulduz%'");
    expect(n.text).toContain('&lt;b&gt;sovuq');
    const st = (await s.call(9002, 'GET', '/api/admin/stats')).body;
    expect([st.rating, st.reviews[0].order_number]).toEqual([{ average: 2, count: 1 }, o.order_number]);
    expect(st.toppings.find((t: any) => t.name_uz === 'Mozzarella').servings % 1).toBe(0.5); // yarim porsiya
  });
  it('umumiy baho kamida 5 ta bahodan keyin ko‘rinadi', async () => {
    const rating = async () => (await s.call(null, 'GET', '/api/bootstrap')).body.rating;
    expect(await rating()).toBeNull();
    for (let i = 0; i < 4; i++) { const o = await place(); await deliver(o.id); await s.call(1001, 'POST', `/api/orders/${o.id}/review`, { stars: 5 }); }
    expect(await rating()).toEqual({ average: 4.4, count: 5 });
  });
});

describe('sevimlilar va ulashish', () => {
  it('saqlash, begona o‘chira olmaydi, noto‘g‘ri tarkib rad etiladi', async () => {
    const f = await s.call(1001, 'POST', '/api/favorites', { name: ' Olovli ', line: { ...half, qty: 4 } });
    expect([f.status, f.body.name, f.body.line.qty]).toEqual([201, 'Olovli', 1]);
    expect((await s.call(1001, 'POST', '/api/favorites', { name: '', line: half })).status).toBe(400);
    expect((await s.call(1001, 'POST', '/api/favorites', { name: 'x', line: { ...half, dough: 'yoq' } })).status).toBe(422);
    await s.call(9001, 'DELETE', `/api/favorites/${f.body.id}`);
    expect((await s.call(1001, 'GET', '/api/favorites')).body).toHaveLength(1);
    await s.call(1001, 'DELETE', `/api/favorites/${f.body.id}`);
    expect((await s.call(1001, 'GET', '/api/favorites')).body).toHaveLength(0);
  });
  it('havola: bot nomi bo‘lsa Telegram, bo‘lmasa sayt; kod takrorlanmaydi', async () => {
    const share = () => s.call(1001, 'POST', '/api/shares', { name: 'Olovli', line: half });
    const a = (await share()).body;
    expect(a.url).toBe(`https://t.example/p/${a.code}`);
    expect((await s.call(null, 'POST', '/internal/bot', { username: 'PizzaLabBot' }, internal)).status).toBe(200);
    const b = (await share()).body;
    expect(b).toEqual({ code: a.code, url: `https://t.me/PizzaLabBot?start=p_${a.code}` });
    const open = (await s.call(null, 'GET', `/api/shares/${a.code}`)).body;
    expect([open.name, open.from, open.line.half.base]).toEqual(['Olovli', 'Ali', 'bbq_chicken']);
    expect((await s.call(null, 'GET', '/api/shares/aaaaaaaaaa')).status).toBe(404);
    const forBot = (await s.call(null, 'GET', `/internal/shares/${a.code}`, undefined, internal)).body;
    expect(forBot.details).toContain('Chap yarmi: Tomat sous, Pepperoni ×2');
    expect(forBot.price).toContain('65');
  });
});
