import { createHash, timingSafeEqual } from 'node:crypto';
import type { Db, Q } from '../db';
import type { Env } from '../env';
import { applyStatus, getOrder, markPaid } from './orders';

/** Payme Merchant API (JSON-RPC 2.0). https://developer.help.paycom.uz */
const TIMEOUT_MS = 43_200_000;
const msg = (uz: string, ru: string, en: string) => ({ uz, ru, en });
const err = (code: number, message: ReturnType<typeof msg>, data?: string) => ({ error: { code, message, data } });
const E = {
  auth: err(-32504, msg('Ruxsat yo‘q', 'Недостаточно привилегий', 'Unauthorized')),
  method: err(-32601, msg('Metod topilmadi', 'Метод не найден', 'Method not found')),
  params: err(-32600, msg('So‘rov noto‘g‘ri', 'Неверный запрос', 'Invalid request')),
  amount: err(-31001, msg('Summa noto‘g‘ri', 'Неверная сумма', 'Invalid amount'), 'amount'),
  noTx: err(-31003, msg('Tranzaksiya topilmadi', 'Транзакция не найдена', 'Transaction not found')),
  cannotCancel: err(-31007, msg('Buyurtma bajarilgan', 'Заказ выполнен', 'Order completed')),
  cannot: err(-31008, msg('Amalni bajarib bo‘lmaydi', 'Невозможно выполнить операцию', 'Unable to perform operation')),
  noOrder: err(-31050, msg('Buyurtma topilmadi', 'Заказ не найден', 'Order not found'), 'order_id'),
  orderState: err(-31051, msg('Buyurtmani to‘lab bo‘lmaydi', 'Заказ недоступен для оплаты', 'Order is not payable'), 'order_id'),
  busy: err(-31052, msg('Buyurtma uchun to‘lov kutilmoqda', 'Заказ ожидает оплаты', 'Order has a pending payment'), 'order_id'),
};
interface Tx { id: number; order_id: number; provider_tx_id: string; amount_uzs: number; state: number; reason: number | null; provider_time: number; create_time: number; perform_time: number; cancel_time: number; order_number?: string }

export function paymeAuthorized(header: string | undefined, key: string): boolean {
  const h = (s: string) => createHash('sha256').update(s).digest();
  return timingSafeEqual(h(header ?? ''), h(`Basic ${Buffer.from(`Paycom:${key}`).toString('base64')}`));
}

export async function handlePayme(db: Db, cfg: NonNullable<Env['payme']>, header: string | undefined, body: any): Promise<object> {
  const id = body?.id ?? null;
  if (!paymeAuthorized(header, cfg.key)) return { jsonrpc: '2.0', id, ...E.auth };
  const p = body?.params;
  if (typeof body?.method !== 'string' || typeof p !== 'object' || p === null) return { jsonrpc: '2.0', id, ...E.params };
  return { jsonrpc: '2.0', id, ...(await db.tx((q) => dispatch(q, body.method, p))) };
}

const findTx = async (q: Q, id: unknown) => (await q.query<Tx>("SELECT * FROM payment_transactions WHERE provider='payme' AND provider_tx_id=$1 FOR UPDATE", [String(id)]))[0];
const view = (t: Tx) => ({ create_time: t.create_time, perform_time: t.perform_time, cancel_time: t.cancel_time, transaction: String(t.id), state: t.state, reason: t.reason });
const expire = (q: Q, t: Tx) => q.query('UPDATE payment_transactions SET state=-1, reason=4, cancel_time=$2 WHERE id=$1', [t.id, Date.now()]);

async function payable(q: Q, p: any) {
  const [o] = await q.query<{ id: number; total_uzs: number; status: string; payment_status: string }>("SELECT id,total_uzs,status,payment_status FROM orders WHERE order_number=$1 AND payment_method='payme' FOR UPDATE", [String(p.account?.order_id ?? '')]);
  if (!o) return { fail: E.noOrder };
  if (o.status !== 'received' || o.payment_status !== 'pending') return { fail: E.orderState };
  if (p.amount !== o.total_uzs * 100) return { fail: E.amount };
  return { order: o };
}

async function dispatch(q: Q, method: string, p: any): Promise<object> {
  switch (method) {
    case 'CheckPerformTransaction': {
      const r = await payable(q, p);
      return r.fail ?? { result: { allow: true } };
    }
    case 'CreateTransaction': {
      const ex = await findTx(q, p.id);
      if (ex) {
        if (ex.state !== 1) return E.cannot;
        if (Date.now() - ex.provider_time > TIMEOUT_MS) { await expire(q, ex); return E.cannot; }
        return { result: { create_time: ex.create_time, transaction: String(ex.id), state: 1 } };
      }
      const r = await payable(q, p);
      if (r.fail) return r.fail;
      const [other] = await q.query<Tx>("SELECT * FROM payment_transactions WHERE order_id=$1 AND provider='payme' AND state=1", [r.order.id]);
      if (other) { if (Date.now() - other.provider_time <= TIMEOUT_MS) return E.busy; await expire(q, other); }
      const now = Date.now();
      const [t] = await q.query<Tx>("INSERT INTO payment_transactions (order_id,provider,provider_tx_id,amount_uzs,state,provider_time,create_time) VALUES ($1,'payme',$2,$3,1,$4,$5) RETURNING *", [r.order.id, String(p.id), r.order.total_uzs, Number(p.time) || now, now]);
      return { result: { create_time: t!.create_time, transaction: String(t!.id), state: 1 } };
    }
    case 'PerformTransaction': {
      const t = await findTx(q, p.id);
      if (!t) return E.noTx;
      if (t.state === 2) return { result: { transaction: String(t.id), perform_time: t.perform_time, state: 2 } };
      if (t.state !== 1) return E.cannot;
      if (Date.now() - t.provider_time > TIMEOUT_MS) { await expire(q, t); return E.cannot; }
      await q.query('SELECT 1 FROM orders WHERE id=$1 FOR UPDATE', [t.order_id]);
      const o = await getOrder(q, t.order_id);
      if (o.status === 'cancelled' || o.payment_status !== 'pending') return E.cannot;
      const now = Date.now();
      await q.query('UPDATE payment_transactions SET state=2, perform_time=$2 WHERE id=$1', [t.id, now]);
      await markPaid(q, t.order_id);
      return { result: { transaction: String(t.id), perform_time: now, state: 2 } };
    }
    case 'CancelTransaction': {
      const t = await findTx(q, p.id);
      if (!t) return E.noTx;
      if (t.state > 0) {
        await q.query('SELECT 1 FROM orders WHERE id=$1 FOR UPDATE', [t.order_id]);
        const o = await getOrder(q, t.order_id);
        const performed = t.state === 2;
        if (performed && o.status === 'delivered') return E.cannotCancel;
        t.state = performed ? -2 : -1; t.reason = Number(p.reason) || null; t.cancel_time = Date.now();
        await q.query('UPDATE payment_transactions SET state=$2, reason=$3, cancel_time=$4 WHERE id=$1', [t.id, t.state, t.reason, t.cancel_time]);
        if (performed) {
          await q.query("UPDATE orders SET payment_status='refunded' WHERE id=$1", [o.id]);
          if (o.status !== 'cancelled') await applyStatus(q, o, 'cancelled', null, 'To‘lov qaytarildi');
        }
      }
      return { result: { transaction: String(t.id), cancel_time: t.cancel_time, state: t.state } };
    }
    case 'CheckTransaction': {
      const t = await findTx(q, p.id);
      return t ? { result: view(t) } : E.noTx;
    }
    case 'GetStatement': {
      const rows = await q.query<Tx>("SELECT t.*, o.order_number FROM payment_transactions t JOIN orders o ON o.id=t.order_id WHERE provider='payme' AND provider_time BETWEEN $1 AND $2 ORDER BY provider_time", [Number(p.from) || 0, Number(p.to) || 0]);
      return { result: { transactions: rows.map((t) => ({ id: t.provider_tx_id, time: t.provider_time, amount: t.amount_uzs * 100, account: { order_id: t.order_number }, ...view(t) })) } };
    }
    default: return E.method;
  }
}
