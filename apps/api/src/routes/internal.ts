import { createHash, timingSafeEqual } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { formatUzs, itemDetails, statusLabel, type OrderItemView } from '@pizza-lab/shared';
import { idParam, type Ctx } from '../app';
import { AppError, notFound } from '../errors';
import { upsertUser } from '../middleware/verifyInitData';
import { findOrders } from '../services/orders';
import { pizzaPhoto } from '../services/pizzaPhoto';
import { calculate } from '../services/priceCalculator';
import { codeParam, findShared, orderPhoto } from './pizzas';

/** Tashqaridan kelgan har bir so'rovga proksi shulardan kamida bittasini qo'shadi (Cloudflare, Railway, nginx, Caddy) */
const PROXY_HEADERS = ['x-forwarded-for', 'x-forwarded-host', 'x-forwarded-proto', 'x-real-ip', 'cf-connecting-ip', 'x-railway-edge', 'x-railway-request-id', 'forwarded', 'via'];

/** Faqat bot jarayoni uchun. INTERNAL_API_KEY bo'lmasa umuman ochilmaydi. */
export function internalRoutes(root: FastifyInstance, { db, env }: Ctx) {
  if (!env.internalApiKey) return;
  const h = (s: string) => createHash('sha256').update(s).digest();
  root.register(async (app) => {
    app.addHook('onRequest', async (req) => {
      // Bot shu kompyuterdan to'g'ridan-to'g'ri keladi. Proksi yoki tunnel orqali kelgan so'rovga bu yo'llar umuman yo'q.
      if (PROXY_HEADERS.some((k) => req.headers[k] !== undefined)) throw notFound('Sahifa');
      if (!timingSafeEqual(h(String(req.headers['x-internal-key'] ?? '')), h(env.internalApiKey))) throw new AppError(401, 'UNAUTHORIZED', 'Ruxsat yo‘q');
    });
    // 60 soniyaga band qilinadi: bot yiqilsa xabar yo'qolmaydi, keyin qayta olinadi
    app.post('/claim', () => db.query(
      `UPDATE notifications SET attempts=attempts+1, next_attempt_at=now()+interval '60 seconds' WHERE id IN (
         SELECT id FROM notifications WHERE sent_at IS NULL AND failed_at IS NULL AND next_attempt_at<=now() ORDER BY id LIMIT 20 FOR UPDATE SKIP LOCKED)
       RETURNING id,chat_id,text,button_json,attempts,photo_order_id`));
    /** Ulashish havolasi uchun bot o'z nomini bildiradi */
    app.post('/bot', async (req) => {
      const { username } = z.object({ username: z.string().regex(/^\w{3,40}$/) }).parse(req.body);
      await db.query('UPDATE store_settings SET bot_username=$1', [username]);
      return { ok: true };
    });
    /** Birinchi admin: egasi terminalda ko'ringan kodni botga yozadi. 5 ta xato urinish yoki admin paydo bo'lishi kodni o'ldiradi. */
    let wrong = 0;
    app.post('/first-admin', async (req) => {
      const b = z.object({ code: z.string().max(64), user: z.object({ id: z.number().int().positive(), first_name: z.string(), last_name: z.string().optional() }) }).parse(req.body);
      if (!env.adminCode || wrong >= 5) throw new AppError(403, 'CODE_CLOSED', 'Kod eskirgan');
      if (!timingSafeEqual(h(b.code), h(env.adminCode))) { wrong++; throw new AppError(403, 'BAD_CODE', 'Kod noto‘g‘ri'); }
      return db.tx(async (q) => {
        await q.query('SELECT 1 FROM store_settings FOR UPDATE'); // ikki kishi bir paytda ochsa, faqat birinchisi
        const [old] = await q.query<{ tg_id: number }>("SELECT tg_id FROM users WHERE role='admin'");
        if (old && old.tg_id !== b.user.id) throw new AppError(409, 'HAS_ADMIN', 'Admin allaqachon bor');
        const u = await upsertUser(q, b.user, env);
        await q.query("UPDATE users SET role='admin' WHERE id=$1", [u.id]);
        return { ok: true };
      });
    });
    app.get('/has-admin', async () => ({ admin: (await db.query("SELECT 1 FROM users WHERE role='admin' LIMIT 1")).length > 0 }));
    app.get('/orders/:id/photo', async (req, reply) => reply.type('image/jpeg').send(await orderPhoto(db, idParam(req))));
    app.get('/shares/:code/photo', async (req, reply) => reply.type('image/jpeg').send(await pizzaPhoto(db, (await findShared(db, codeParam.parse(req.params).code)).line)));
    app.get('/shares/:code', async (req) => {
      const s = await findShared(db, codeParam.parse(req.params).code);
      // Menyudan olib tashlangan masalliq bo'lsa ham pizza ochiladi, faqat narxsiz
      const priced = await calculate(db, { items: [s.line], fulfillment: 'pickup' }).catch(() => null), l = priced?.lines[0];
      if (!l) return { name: s.name, from: s.from, details: '', price: '' };
      const names = new Map((await db.query<{ slug: string; name_uz: string }>('SELECT slug,name_uz FROM catalog_items WHERE slug = ANY($1)', [[l.dough_key, l.sauce_key, l.half_sauce_key ?? l.sauce_key]])).map((r) => [r.slug, r.name_uz]));
      const view = { ...l, id: 0, dough_name: names.get(l.dough_key!) ?? null, sauce_name: names.get(l.sauce_key!) ?? null, half_sauce_name: l.half_sauce_key ? names.get(l.half_sauce_key) ?? null : null } satisfies OrderItemView;
      return { name: s.name, from: s.from, details: itemDetails(view), price: formatUzs(l.unit_price_uzs) };
    });
    app.post('/ack', async (req) => {
      const b = z.object({ id: z.number().int(), ok: z.boolean(), permanent: z.boolean().default(false), retry_after: z.number().min(0).max(86400).default(30), error: z.string().max(300).default('') }).parse(req.body);
      await db.tx(async (q) => {
        if (b.ok) {
          const [n] = await q.query<{ status_log_id: number | null }>('UPDATE notifications SET sent_at=now(), last_error=NULL WHERE id=$1 RETURNING status_log_id', [b.id]);
          if (n?.status_log_id) await q.query('UPDATE order_status_logs SET notified_tg=TRUE WHERE id=$1', [n.status_log_id]);
        } else {
          await q.query(`UPDATE notifications SET last_error=$2, failed_at=CASE WHEN $3 OR attempts>=8 THEN now() END, next_attempt_at=now()+make_interval(secs=>$4) WHERE id=$1`, [b.id, b.error, b.permanent, b.retry_after]);
        }
      });
      return { ok: true };
    });
    app.get('/orders/:tgId', async (req) => {
      const { tgId } = z.object({ tgId: z.coerce.number().int().positive() }).parse(req.params);
      return (await findOrders(db, 'u.tg_id=$1', [tgId], 'ORDER BY o.id DESC LIMIT 5'))
        .map((o) => ({ id: o.id, order_number: o.order_number, total_uzs: o.total_uzs, status: statusLabel(o.status, o.fulfillment) }));
    });
    app.get('/role/:tgId', async (req) => {
      const { tgId } = z.object({ tgId: z.coerce.number().int().positive() }).parse(req.params);
      const [u] = await db.query<{ role: string }>('SELECT role FROM users WHERE tg_id=$1', [tgId]);
      return { role: env.adminTgIds.includes(tgId) ? 'admin' : u?.role ?? 'customer' };
    });
  }, { prefix: '/internal' });
}
