import { remainingMinutes, type CreateOrderInput, type Me, type OrderStatus, type OrderView, type Role } from '@pizza-lab/shared';
import type { Db, Q } from '../db';
import type { Env } from '../env';
import { AppError, notFound } from '../errors';
import { calculate } from './priceCalculator';
import { notifyCustomer, notifyDelay, notifyStaff } from './notify';
import { nextStatuses } from './orderStateMachine';

const ORDER_SQL = `SELECT o.*, u.full_name AS customer_name, z.name_uz AS zone_name,
  (SELECT COALESCE(json_agg(json_build_object('id',i.id,'item_type',i.item_type,'title_uz',i.title_uz,'catalog_slug',i.catalog_slug,'size_cm',i.size_cm,
     'dough_key',i.dough_key,'sauce_key',i.sauce_key,
     'dough_name',(SELECT name_uz FROM catalog_items c WHERE c.slug=i.dough_key),'sauce_name',(SELECT name_uz FROM catalog_items c WHERE c.slug=i.sauce_key),
     'half_slug',i.half_slug,'half_sauce_key',i.half_sauce_key,'half_sauce_name',(SELECT name_uz FROM catalog_items c WHERE c.slug=i.half_sauce_key),'toppings_json',i.toppings_json,'qty',i.qty,'unit_price_uzs',i.unit_price_uzs) ORDER BY i.id),'[]') FROM order_items i WHERE i.order_id=o.id) AS items,
  (SELECT COALESCE(json_agg(json_build_object('to_status',l.to_status,'created_at',l.created_at) ORDER BY l.id),'[]') FROM order_status_logs l WHERE l.order_id=o.id) AS logs,
  (SELECT json_build_object('stars',r.stars,'comment',r.comment,'created_at',r.created_at) FROM order_reviews r WHERE r.order_id=o.id) AS review
  FROM orders o JOIN users u ON u.id=o.user_id LEFT JOIN delivery_zones z ON z.id=o.zone_id`;
export type Row = OrderView & { user_id: number; zone_id: number | null; idempotency_key?: string };

export const findOrders = (q: Q, where: string, params: unknown[], tail = 'ORDER BY o.id DESC LIMIT 100') => q.query<Row>(`${ORDER_SQL} WHERE ${where} ${tail}`, params);
export async function getOrder(q: Q, id: number): Promise<Row> {
  const [o] = await findOrders(q, 'o.id=$1', [id]);
  if (!o) throw notFound('Buyurtma');
  return o;
}
export function toCustomerView(o: Row, env: Env): OrderView {
  const { user_id: _u, idempotency_key: _k, ...rest } = o;
  return { ...rest, payment_url: paymentUrl(o, env) };
}

export function paymentUrl(o: OrderView, env: Env): string | null {
  if (o.payment_status !== 'pending' || o.status === 'cancelled') return null;
  const back = `${env.webappUrl}/orders/${o.id}`;
  if (o.payment_method === 'click' && env.click)
    return `https://my.click.uz/services/pay?${new URLSearchParams({ service_id: env.click.serviceId, merchant_id: env.click.merchantId, amount: String(o.total_uzs), transaction_param: o.order_number, return_url: back })}`;
  if (o.payment_method === 'payme' && env.payme)
    return `${env.payme.checkoutUrl}/${Buffer.from(`m=${env.payme.merchantId};ac.order_id=${o.order_number};a=${o.total_uzs * 100};c=${back};l=uz`).toString('base64')}`;
  return null;
}

export const paymentMethods = (env: Env) => ['cash', 'card', ...(env.click ? ['click'] : []), ...(env.payme ? ['payme'] : [])] as OrderView['payment_method'][];

export async function createOrder(db: Db, env: Env, user: Me, input: CreateOrderInput): Promise<Row> {
  if (!paymentMethods(env).includes(input.payment_method)) throw new AppError(422, 'PAYMENT_DISABLED', 'Bu to‘lov usuli hozircha ulanmagan');
  if (input.fulfillment === 'delivery' && !input.address_text) throw new AppError(422, 'ADDRESS_REQUIRED', 'Manzilni yozing');
  const existing = (q: Q) => q.query<{ id: number }>('SELECT id FROM orders WHERE user_id=$1 AND idempotency_key=$2', [user.id, input.idempotency_key]);
  try {
    return await db.tx(async (q) => {
      const [dup] = await existing(q);
      if (dup) return getOrder(q, dup.id);
      const [store] = await q.query<{ accepting_orders: boolean }>('SELECT accepting_orders FROM store_settings');
      if (!store?.accepting_orders) throw new AppError(422, 'CLOSED', 'Hozir buyurtma qabul qilinmayapti');
      const { quote, lines } = await calculate(q, input, { lock: true });
      if (quote.blockers.length) throw new AppError(422, 'BLOCKED', quote.blockers[0]!);
      if (quote.total_uzs !== input.expected_total) throw new AppError(409, 'PRICE_CHANGED', 'Narx yangilandi. Yangi summani tekshirib, qayta tasdiqlang.', { quote });
      if (quote.promo && !quote.promo.applied) throw new AppError(422, 'PROMO', quote.promo.message);

      const delivery = input.fulfillment === 'delivery';
      const [seq] = await q.query<{ id: number }>("SELECT nextval(pg_get_serial_sequence('orders','id')) AS id");
      const id = Number(seq!.id);
      await q.query(
        `INSERT INTO orders (id,order_number,user_id,fulfillment,zone_id,address_text,lat,lng,comment,subtotal_uzs,delivery_fee_uzs,discount_uzs,total_uzs,payment_method,promo_code,contact_phone,idempotency_key)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
        [id, `PL-${1000 + id}`, user.id, input.fulfillment, quote.zone?.id ?? null, delivery ? input.address_text : null, delivery ? input.lat ?? null : null, delivery ? input.lng ?? null : null,
          input.comment || null, quote.subtotal_uzs, quote.delivery_fee_uzs, quote.discount_uzs, quote.total_uzs, input.payment_method, quote.promo?.code ?? null, input.phone, input.idempotency_key]);
      for (const l of lines) {
        await q.query(`INSERT INTO order_items (order_id,item_type,title_uz,catalog_slug,size_cm,dough_key,sauce_key,toppings_json,qty,unit_price_uzs,half_slug,half_sauce_key) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12)`,
          [id, l.item_type, l.title_uz, l.catalog_slug, l.size_cm, l.dough_key, l.sauce_key, JSON.stringify(l.toppings_json), l.qty, l.unit_price_uzs, l.half_slug, l.half_sauce_key]);
      }
      if (quote.promo) await q.query('UPDATE promo_codes SET used_count=used_count+1 WHERE code=$1', [quote.promo.code]);
      await q.query('UPDATE users SET phone=$2 WHERE id=$1', [user.id, input.phone]);
      const [log] = await q.query<{ id: number }>("INSERT INTO order_status_logs (order_id,to_status,changed_by) VALUES ($1,'received',$2) RETURNING id", [id, user.id]);
      // Onlayn to'lovda vaqt pul tushgandan keyin sanaladi
      if (input.payment_method === 'cash' || input.payment_method === 'card') await refreshEta(q, await getOrder(q, id), 'received');
      const order = await getOrder(q, id);
      await notifyCustomer(q, order, user.id, log!.id);
      await notifyStaff(q, order, '🆕 Yangi buyurtma', true);
      return order;
    });
  } catch (e) {
    // Bir vaqtda kelgan ikki bir xil so'rov: ikkinchisi birinchisining natijasini oladi
    if ((e as { code?: string }).code === '23505') { const [dup] = await existing(db); if (dup) return getOrder(db, dup.id); }
    throw e;
  }
}

/**
 * Taxminiy vaqt har bosqichda qaytadan hisoblanadi: kechikish ham, tezlashish ham mijozga ko'rinadi.
 * Faqat qabul qilishda oldinga surilmaydi: operator avval "+10 daqiqa" qo'shib, keyin qabul qilsa, qo'shgani yo'qolmasin.
 */
async function refreshEta(q: Q, o: Row, status: OrderStatus) {
  const [c] = await q.query<{ prep: number; travel: number }>('SELECT s.prep_minutes AS prep, COALESCE((SELECT travel_minutes FROM delivery_zones WHERE id=$1),0) AS travel FROM store_settings s', [o.zone_id]);
  const minutes = remainingMinutes(status, c!.prep, o.fulfillment === 'delivery' ? c!.travel : 0);
  await q.query('UPDATE orders SET eta_at = CASE WHEN $2::int IS NULL THEN NULL WHEN $3 THEN GREATEST(eta_at, now() + make_interval(mins => $2::int)) ELSE now() + make_interval(mins => $2::int) END WHERE id=$1', [o.id, minutes, status === 'preparing']);
}

/** Xodim vaqtni suradi, mijoz darhol xabar oladi */
export async function delayOrder(db: Db, id: number, minutes: number) {
  await db.tx(async (q) => {
    const rows = await q.query("UPDATE orders SET eta_at = GREATEST(eta_at, now()) + make_interval(mins => $2::int) WHERE id=$1 AND eta_at IS NOT NULL AND status NOT IN ('delivered','cancelled') RETURNING id", [id, minutes]);
    if (!rows.length) throw new AppError(409, 'NO_ETA', 'Bu buyurtmada vaqtni o‘zgartirib bo‘lmaydi');
    const o = await getOrder(q, id);
    await notifyDelay(q, o, o.user_id);
  });
}

/** Ichki o'tish: holat, log va xabarnoma bitta tranzaksiyada. */
export async function applyStatus(q: Q, order: Row, to: OrderStatus, actorId: number | null, reason: string | null) {
  await q.query('UPDATE orders SET status=$2, cancel_reason=$3 WHERE id=$1', [order.id, to, to === 'cancelled' ? reason : null]);
  if (to === 'cancelled' && order.promo_code) await q.query('UPDATE promo_codes SET used_count=GREATEST(used_count-1,0) WHERE code=$1', [order.promo_code]);
  const [log] = await q.query<{ id: number }>('INSERT INTO order_status_logs (order_id,from_status,to_status,changed_by) VALUES ($1,$2,$3,$4) RETURNING id', [order.id, order.status, to, actorId]);
  await refreshEta(q, order, to);
  await notifyCustomer(q, await getOrder(q, order.id), order.user_id, log!.id);
}

export async function changeStatus(db: Db, id: number, to: OrderStatus, actor: { id: number; role: Role }, reason: string | null) {
  await db.tx(async (q) => {
    await q.query('SELECT 1 FROM orders WHERE id=$1 FOR UPDATE', [id]);
    const order = await getOrder(q, id);
    if (!nextStatuses(order, actor.role).includes(to)) throw new AppError(409, 'BAD_TRANSITION', 'Buyurtma holati o‘zgargan yoki bu o‘tishga ruxsat yo‘q');
    await applyStatus(q, order, to, actor.id, reason);
  });
}

export async function markPaid(q: Q, orderId: number) {
  await q.query("UPDATE orders SET payment_status='paid' WHERE id=$1", [orderId]);
  const o = await getOrder(q, orderId);
  await refreshEta(q, o, o.status);
  await notifyStaff(q, await getOrder(q, orderId), '💰 To‘lov tushdi:');
}
