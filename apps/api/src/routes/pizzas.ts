import { randomInt } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { reviewSchema, savedPizzaSchema, type PizzaLine, type Review, type SharedPizza } from '@pizza-lab/shared';
import { z } from 'zod';
import { idParam, type Ctx } from '../app';
import type { Q } from '../db';
import type { Env } from '../env';
import { AppError, notFound } from '../errors';
import { notifyLowRating } from '../services/notify';
import { getOrder } from '../services/orders';
import { pizzaPhoto } from '../services/pizzaPhoto';
import { calculate } from '../services/priceCalculator';

const ALPHABET = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/** 10 belgi: taxmin qilib bo'lmaydi va Telegram start parametriga sig'adi */
const newCode = () => Array.from({ length: 10 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
export const codeParam = z.object({ code: z.string().regex(/^[A-Za-z0-9]{10}$/) });

/** Havola botni ochadi: do'sti "Start" bosgach pizza surati va tugmasi keladi. Bot sozlanmagan bo'lsa oddiy sayt havolasi. */
export async function shareUrl(q: Q, env: Env, code: string): Promise<string> {
  const [s] = await q.query<{ bot_username: string }>('SELECT bot_username FROM store_settings');
  return s?.bot_username ? `https://t.me/${s.bot_username}?start=p_${code}` : `${env.webappUrl}/p/${code}`;
}
export async function findShared(q: Q, code: string): Promise<SharedPizza> {
  const [s] = await q.query<{ code: string; name: string; full_name: string; line_json: PizzaLine }>('SELECT s.code,s.name,s.line_json,u.full_name FROM shared_pizzas s JOIN users u ON u.id=s.user_id WHERE s.code=$1', [code]);
  if (!s) throw notFound('Pizza');
  return { code: s.code, name: s.name, from: s.full_name.split(' ')[0]!, line: s.line_json };
}

export function pizzaRoutes(app: FastifyInstance, { db, env, authenticate }: Ctx) {
  const auth = { preHandler: authenticate };
  /** Saqlashdan oldin tarkib menyuga mosligi tekshiriladi */
  const check = (line: PizzaLine) => calculate(db, { items: [line], fulfillment: 'pickup' });

  app.get('/api/favorites', auth, (req) => db.query('SELECT id,name,line_json AS line FROM favorites WHERE user_id=$1 ORDER BY id DESC', [req.user.id]));
  app.post('/api/favorites', auth, async (req, reply) => {
    const { name, line } = savedPizzaSchema.parse(req.body);
    await check(line);
    const [c] = await db.query<{ n: number }>('SELECT count(*)::int AS n FROM favorites WHERE user_id=$1', [req.user.id]);
    if (c!.n >= 30) throw new AppError(422, 'LIMIT', 'Ko‘pi bilan 30 ta pizza saqlanadi. Keraksizini o‘chiring.');
    const [f] = await db.query('INSERT INTO favorites (user_id,name,line_json) VALUES ($1,$2,$3::jsonb) RETURNING id,name,line_json AS line', [req.user.id, name, JSON.stringify(line)]);
    return reply.code(201).send(f);
  });
  app.delete('/api/favorites/:id', auth, async (req) => {
    await db.query('DELETE FROM favorites WHERE id=$1 AND user_id=$2', [idParam(req), req.user.id]);
    return { ok: true };
  });

  app.post('/api/shares', { ...auth, config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (req, reply) => {
    const { name, line } = savedPizzaSchema.parse(req.body), json = JSON.stringify(line);
    await check(line);
    const [old] = await db.query<{ code: string }>('SELECT code FROM shared_pizzas WHERE user_id=$1 AND name=$2 AND line_json=$3::jsonb', [req.user.id, name, json]);
    const code = old?.code ?? newCode();
    if (!old) await db.query('INSERT INTO shared_pizzas (code,user_id,name,line_json) VALUES ($1,$2,$3,$4::jsonb)', [code, req.user.id, name, json]);
    return reply.code(201).send({ code, url: await shareUrl(db, env, code) });
  });
  app.get('/api/shares/:code', async (req) => {
    const { code } = codeParam.parse(req.params), s = await findShared(db, code);
    await db.query('UPDATE shared_pizzas SET opens=opens+1 WHERE code=$1', [code]);
    return s;
  });

  app.post('/api/orders/:id/review', auth, async (req, reply) => {
    const b = reviewSchema.parse(req.body), id = idParam(req);
    const review = await db.tx(async (q): Promise<Review> => {
      const o = await getOrder(q, id);
      if (o.user_id !== req.user.id) throw notFound('Buyurtma');
      if (o.status !== 'delivered') throw new AppError(409, 'NOT_DELIVERED', 'Baho buyurtma topshirilgandan keyin qo‘yiladi');
      const [r] = await q.query<Review>('INSERT INTO order_reviews (order_id,user_id,stars,comment) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING stars,comment,created_at', [id, req.user.id, b.stars, b.comment]);
      if (!r) throw new AppError(409, 'ALREADY_RATED', 'Bu buyurtmani allaqachon baholagansiz');
      if (b.stars <= 3) await notifyLowRating(q, o, b.stars, b.comment);
      return r;
    });
    return reply.code(201).send(review);
  });
}
/** Buyurtmadagi birinchi pizza surati */
export async function orderPhoto(q: Q, orderId: number): Promise<Buffer> {
  const o = await getOrder(q, orderId), i = o.items.find((x) => x.item_type === 'custom_pizza');
  if (!i) throw notFound('Pizza');
  return pizzaPhoto(q, {
    base: i.catalog_slug ?? 'custom', dough: i.dough_key ?? 'classic', sauce: i.sauce_key ?? 'tomato', half: i.half_slug && i.half_sauce_key ? { base: i.half_slug, sauce: i.half_sauce_key } : null,
    toppings: i.toppings_json.map((t) => ({ slug: t.slug, left: t.left ?? t.count ?? 0, right: t.right ?? t.count ?? 0 })),
  });
}
