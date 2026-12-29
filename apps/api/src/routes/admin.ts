import type { FastifyInstance } from 'fastify';
import { ORDER_STATUSES, ROLES, catalogUpsertSchema, newsSchema, promoSchema, settingsSchema, sizeUpdateSchema, statusChangeSchema, zoneSchema, type OrderView, type Role } from '@pizza-lab/shared';
import { z } from 'zod';
import { idParam, type Ctx } from '../app';
import { AppError, notFound } from '../errors';
import { requireRole } from '../middleware/requireRole';
import { VISIBLE, nextStatuses } from '../services/orderStateMachine';
import { changeStatus, delayOrder, findOrders, getOrder } from '../services/orders';
import { SETTINGS } from './catalog';

const JSONB = new Set(['recipe_json', 'polygon_geojson']);

function staffView(o: Awaited<ReturnType<typeof getOrder>>, role: Role): OrderView {
  const { user_id: _u, idempotency_key: _k, ...view } = o;
  const v: OrderView = { ...view, next_statuses: nextStatuses(o, role) };
  // Oshxonaga mijozning shaxsiy ma'lumoti kerak emas
  return role === 'kitchen' ? { ...v, contact_phone: '', address_text: null, lat: null, lng: null, customer_name: '' } : v;
}
function assertVisible(o: OrderView, role: Role) {
  const allowed = VISIBLE[role];
  if ((allowed && !allowed.includes(o.status)) || (role === 'courier' && o.fulfillment !== 'delivery')) throw notFound('Buyurtma');
}

export function adminRoutes(root: FastifyInstance, { db, authenticate }: Ctx) {
  root.register(async (app) => {
    app.addHook('preHandler', authenticate);
    app.addHook('preHandler', requireRole('operator', 'kitchen', 'courier'));
    const manage = { preHandler: requireRole('operator') };
    const adminOnly = { preHandler: requireRole('admin') };

    app.get('/orders', async (req) => {
      const f = z.object({ status: z.enum([...ORDER_STATUSES, 'active']).default('active'), q: z.string().trim().max(60).default(''), date: z.iso.date().optional() }).parse(req.query);
      const role = req.user.role;
      let statuses: string[] = f.status === 'active' ? ['received', 'preparing', 'baking', 'delivering'] : [f.status];
      const visible = VISIBLE[role];
      if (visible) statuses = statuses.filter((s) => (visible as string[]).includes(s));
      const where = ['o.status = ANY($1)'], params: unknown[] = [statuses];
      if (role === 'courier') where.push("o.fulfillment='delivery'");
      if (f.q && role !== 'kitchen') { params.push(`%${f.q.replace(/[\\%_]/g, '\\$&')}%`); where.push(`(o.order_number ILIKE $${params.length} OR o.contact_phone ILIKE $${params.length} OR u.full_name ILIKE $${params.length})`); }
      if (f.date) { params.push(f.date); where.push(`(o.created_at AT TIME ZONE 'Asia/Tashkent')::date = $${params.length}::date`); }
      return (await findOrders(db, where.join(' AND '), params)).map((o) => staffView(o, role));
    });
    app.post('/orders/:id/status', async (req) => {
      const id = idParam(req), b = statusChangeSchema.parse(req.body);
      if (b.to === 'cancelled' && !b.reason) throw new AppError(422, 'REASON_REQUIRED', 'Bekor qilish sababini yozing');
      assertVisible(await getOrder(db, id), req.user.role);
      await changeStatus(db, id, b.to, req.user, b.reason ?? null);
      return staffView(await getOrder(db, id), req.user.role);
    });
    app.post('/orders/:id/delay', manage, async (req) => {
      const id = idParam(req), { minutes } = z.object({ minutes: z.number().int().min(5).max(60) }).parse(req.body);
      await delayOrder(db, id, minutes);
      return staffView(await getOrder(db, id), req.user.role);
    });
    // Onlayn to'lov faqat webhook orqali "paid" bo'ladi; bu yerda naqd/terminal va qaytarish belgisi
    app.post('/orders/:id/payment', { preHandler: requireRole('operator', 'courier') }, async (req) => {
      const id = idParam(req), { status } = z.object({ status: z.enum(['paid', 'refunded']) }).parse(req.body);
      if (status === 'refunded' && req.user.role !== 'admin') throw new AppError(403, 'FORBIDDEN', 'Qaytarishni faqat admin belgilaydi');
      assertVisible(await getOrder(db, id), req.user.role);
      const rows = status === 'paid'
        ? await db.query("UPDATE orders SET payment_status='paid' WHERE id=$1 AND payment_status='pending' AND payment_method IN ('cash','card') AND status<>'cancelled' RETURNING id", [id])
        : await db.query("UPDATE orders SET payment_status='refunded' WHERE id=$1 AND payment_status='paid' RETURNING id", [id]);
      if (!rows.length) throw new AppError(409, 'BAD_PAYMENT', 'Bu buyurtma uchun to‘lovni belgilab bo‘lmaydi');
      return staffView(await getOrder(db, id), req.user.role);
    });

    // Bir xil shakldagi CRUD: jadval va ustunlar koddan, qiymatlar parametr orqali
    const crud = (path: string, table: string, schema: z.ZodType<Record<string, any>>, opts: { list: string; canDelete: boolean }) => {
      const conflict = (e: any) => { if (e?.code === '23505') throw new AppError(409, 'DUPLICATE', 'Bunday kod allaqachon bor'); throw e; };
      const ph = (cols: string[], from: number) => cols.map((c, i) => `$${i + from}${JSONB.has(c) ? '::jsonb' : ''}`);
      const vals = (v: Record<string, any>, cols: string[]) => cols.map((c) => (JSONB.has(c) && v[c] ? JSON.stringify(v[c]) : v[c]));
      app.get(path, manage, () => db.query(`SELECT * FROM ${table} ORDER BY ${opts.list}`));
      app.post(path, adminOnly, async (req, reply) => {
        const v = schema.parse(req.body), cols = Object.keys(v);
        const [row] = await db.query(`INSERT INTO ${table} (${cols.join(',')}) VALUES (${ph(cols, 1).join(',')}) RETURNING *`, vals(v, cols)).catch(conflict);
        return reply.code(201).send(row);
      });
      app.put(`${path}/:id`, adminOnly, async (req) => {
        const v = schema.parse(req.body), cols = Object.keys(v), marks = ph(cols, 2);
        const [row] = await db.query(`UPDATE ${table} SET ${cols.map((c, i) => `${c}=${marks[i]}`).join(',')} WHERE id=$1 RETURNING *`, [idParam(req), ...vals(v, cols)]).catch(conflict);
        if (!row) throw notFound('Yozuv');
        return row;
      });
      if (opts.canDelete) app.delete(`${path}/:id`, adminOnly, async (req) => { await db.query(`DELETE FROM ${table} WHERE id=$1`, [idParam(req)]); return { ok: true }; });
    };
    // Menyu va hudud o'chirilmaydi: eski buyurtmalar ularga tayanadi, o'rniga nofaol qilinadi
    crud('/catalog', 'catalog_items', catalogUpsertSchema, { list: 'kind, sort_order, id', canDelete: false });
    crud('/zones', 'delivery_zones', zoneSchema, { list: 'id', canDelete: false });
    crud('/promos', 'promo_codes', promoSchema, { list: 'id DESC', canDelete: true });
    crud('/news', 'news_posts', newsSchema, { list: 'id DESC', canDelete: true });

    app.patch('/catalog/:id/availability', { preHandler: requireRole('operator', 'kitchen') }, async (req) => {
      const { is_available } = z.object({ is_available: z.boolean() }).parse(req.body);
      const [row] = await db.query('UPDATE catalog_items SET is_available=$2 WHERE id=$1 RETURNING *', [idParam(req), is_available]);
      if (!row) throw notFound('Mahsulot');
      return row;
    });
    app.get('/sizes', manage, () => db.query('SELECT * FROM pizza_sizes ORDER BY size_cm'));
    app.put('/sizes/:id', adminOnly, async (req) => {
      const [row] = await db.query('UPDATE pizza_sizes SET price_factor_pct=$2 WHERE size_cm=$1 RETURNING *', [idParam(req), sizeUpdateSchema.parse(req.body).price_factor_pct]);
      if (!row) throw notFound('O‘lcham');
      return row;
    });
    const settings = async () => (await db.query(`SELECT ${SETTINGS} FROM store_settings`))[0];
    app.get('/settings', manage, settings);
    app.put('/settings', adminOnly, async (req) => {
      const v = settingsSchema.parse(req.body);
      await db.query('UPDATE store_settings SET brand_name=$1,phone=$2,address=$3,working_hours=$4,accepting_orders=$5,prep_minutes=$6,music_on=$7', [v.brand_name, v.phone, v.address, v.working_hours, v.accepting_orders, v.prep_minutes, v.music_on]);
      return settings();
    });

    app.get('/users', adminOnly, (req) => {
      const { q } = z.object({ q: z.string().trim().max(60).default('') }).parse(req.query);
      return db.query(`SELECT id,tg_id,full_name,phone,role FROM users WHERE ($1='' AND role<>'customer') OR ($1<>'' AND (full_name ILIKE '%'||$1||'%' OR phone ILIKE '%'||$1||'%' OR tg_id::text=$1)) ORDER BY role, id LIMIT 50`, [q]);
    });
    app.patch('/users/:id/role', adminOnly, async (req) => {
      const { role } = z.object({ role: z.enum(ROLES) }).parse(req.body), id = idParam(req);
      if (id === req.user.id) throw new AppError(409, 'SELF_ROLE', 'O‘z rolingizni o‘zgartira olmaysiz');
      const [u] = await db.query('UPDATE users SET role=$2 WHERE id=$1 RETURNING id,tg_id,full_name,phone,role', [id, role]);
      if (!u) throw notFound('Foydalanuvchi');
      return u;
    });

    app.get('/stats', manage, async () => {
      const [days, toppings, rating, reviews] = await Promise.all([
        db.query(`SELECT to_char(d,'YYYY-MM-DD') AS day, COUNT(o.id)::int AS orders, COUNT(o.id) FILTER (WHERE o.status='delivered')::int AS delivered,
            COUNT(o.id) FILTER (WHERE o.status='cancelled')::int AS cancelled, COALESCE(SUM(o.total_uzs) FILTER (WHERE o.status='delivered'),0)::bigint AS revenue_uzs
          FROM generate_series((now() AT TIME ZONE 'Asia/Tashkent')::date - 13, (now() AT TIME ZONE 'Asia/Tashkent')::date, interval '1 day') d
          LEFT JOIN orders o ON (o.created_at AT TIME ZONE 'Asia/Tashkent')::date = d::date GROUP BY d ORDER BY d DESC`),
        db.query(`SELECT t->>'name_uz' AS name_uz, round(SUM(COALESCE((t->>'count')::numeric, ((t->>'left')::numeric + (t->>'right')::numeric) / 2) * i.qty), 1)::float8 AS servings FROM order_items i JOIN orders o ON o.id=i.order_id, jsonb_array_elements(i.toppings_json) t
          WHERE o.status<>'cancelled' AND o.created_at > now() - interval '14 days' GROUP BY 1 ORDER BY 2 DESC LIMIT 8`),
        db.query(`SELECT COALESCE(round(avg(stars),1),0)::float8 AS average, count(*)::int AS count FROM order_reviews WHERE created_at > now() - interval '30 days'`),
        db.query(`SELECT r.order_id, o.order_number, u.full_name, r.stars, r.comment, r.created_at FROM order_reviews r JOIN orders o ON o.id=r.order_id JOIN users u ON u.id=r.user_id ORDER BY r.created_at DESC LIMIT 12`),
      ]);
      return { days, toppings, rating: rating[0], reviews };
    });
  }, { prefix: '/api/admin' });
}
