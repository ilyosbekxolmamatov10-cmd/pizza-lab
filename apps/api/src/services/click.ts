import { createHash, timingSafeEqual } from 'node:crypto';
import type { Db } from '../db';
import type { Env } from '../env';
import { markPaid } from './orders';

/** Click SHOP-API: Prepare (action=0) va Complete (action=1). https://docs.click.uz/click-api-request/ */
export type ClickBody = Record<string, string | undefined>;
interface Tx { id: number; order_id: number; amount_uzs: number; state: number }

export function clickSign(b: ClickBody, secret: string): string {
  return createHash('md5').update([b.click_trans_id, b.service_id, secret, b.merchant_trans_id, b.action === '1' ? b.merchant_prepare_id : '', b.amount, b.action, b.sign_time].map((x) => x ?? '').join('')).digest('hex');
}

export async function handleClick(db: Db, cfg: NonNullable<Env['click']>, b: ClickBody) {
  const reply = (error: number, error_note: string, extra: object = {}) => ({ click_trans_id: b.click_trans_id, merchant_trans_id: b.merchant_trans_id, ...extra, error, error_note });
  const given = Buffer.from(b.sign_string ?? ''), want = Buffer.from(clickSign(b, cfg.secretKey));
  if (b.service_id !== cfg.serviceId || given.length !== want.length || !timingSafeEqual(given, want)) return reply(-1, 'SIGN CHECK FAILED!');
  if (b.action !== '0' && b.action !== '1') return reply(-3, 'Action not found');
  if (!b.click_trans_id) return reply(-8, 'Error in request from click');

  return db.tx(async (q) => {
    const [o] = await q.query<{ id: number; total_uzs: number; status: string; payment_status: string }>("SELECT id,total_uzs,status,payment_status FROM orders WHERE order_number=$1 AND payment_method='click' FOR UPDATE", [b.merchant_trans_id ?? '']);
    if (!o) return reply(-5, 'Order does not exist');
    if (Number(b.amount) !== o.total_uzs) return reply(-2, 'Incorrect parameter amount');
    const [tx] = await q.query<Tx>("SELECT id,order_id,amount_uzs,state FROM payment_transactions WHERE provider='click' AND provider_tx_id=$1", [b.click_trans_id]);

    if (b.action === '0') {
      if (o.payment_status === 'paid') return reply(-4, 'Already paid');
      if (o.status === 'cancelled' || (tx && tx.state < 0)) return reply(-9, 'Transaction cancelled');
      const id = tx?.id ?? (await q.query<{ id: number }>("INSERT INTO payment_transactions (order_id,provider,provider_tx_id,amount_uzs,state,create_time) VALUES ($1,'click',$2,$3,1,$4) RETURNING id", [o.id, b.click_trans_id, o.total_uzs, Date.now()]))[0]!.id;
      return reply(0, 'Success', { merchant_prepare_id: id });
    }
    if (!tx || String(tx.id) !== b.merchant_prepare_id || tx.order_id !== o.id) return reply(-6, 'Transaction does not exist');
    if (tx.state === 2 || o.payment_status === 'paid') return reply(-4, 'Already paid');
    if (tx.state < 0) return reply(-9, 'Transaction cancelled');
    if (Number(b.error ?? 0) < 0 || o.status === 'cancelled') {
      await q.query('UPDATE payment_transactions SET state=-1, cancel_time=$2 WHERE id=$1', [tx.id, Date.now()]);
      return reply(-9, 'Transaction cancelled');
    }
    await q.query('UPDATE payment_transactions SET state=2, perform_time=$2 WHERE id=$1', [tx.id, Date.now()]);
    await markPaid(q, o.id);
    return reply(0, 'Success', { merchant_confirm_id: tx.id });
  });
}
