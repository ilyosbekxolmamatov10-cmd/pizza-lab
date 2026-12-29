import type { FastifyInstance } from 'fastify';
import { phoneSchema, quoteSchema, type Bootstrap } from '@pizza-lab/shared';
import { z } from 'zod';
import type { Ctx } from '../app';
import { paymentMethods } from '../services/orders';
import { calculate } from '../services/priceCalculator';

export const SETTINGS = 'brand_name,phone,address,working_hours,accepting_orders,prep_minutes,music_on';

export function catalogRoutes(app: FastifyInstance, { db, env, authenticate }: Ctx) {
  app.get('/api/bootstrap', async (): Promise<Bootstrap> => {
    const [catalog, sizes, zones, store, banners, rating] = await Promise.all([
      db.query('SELECT * FROM catalog_items ORDER BY kind, sort_order, id'), db.query('SELECT * FROM pizza_sizes ORDER BY size_cm'),
      db.query('SELECT * FROM delivery_zones WHERE is_active ORDER BY fee_uzs, id'), db.query(`SELECT ${SETTINGS} FROM store_settings`),
      db.query('SELECT * FROM news_posts WHERE is_published AND is_banner ORDER BY id DESC LIMIT 5'),
      db.query<{ average: number; count: number }>('SELECT COALESCE(round(avg(stars),1),0)::float8 AS average, count(*)::int AS count FROM order_reviews'),
    ]);
    return { catalog, sizes, zones, store: store[0], banners, payment_methods: paymentMethods(env), rating: rating[0]!.count >= 5 ? rating[0]! : null };
  });
  app.get('/api/news', () => db.query('SELECT * FROM news_posts WHERE is_published ORDER BY id DESC LIMIT 50'));
  app.post('/api/quote', async (req) => (await calculate(db, quoteSchema.parse(req.body))).quote);
  app.get('/api/me', { preHandler: authenticate }, async (req) => req.user);
  app.patch('/api/me', { preHandler: authenticate }, async (req) => {
    const { phone } = z.object({ phone: phoneSchema }).parse(req.body);
    await db.query('UPDATE users SET phone=$2 WHERE id=$1', [req.user.id, phone]);
    return { ...req.user, phone };
  });
}
