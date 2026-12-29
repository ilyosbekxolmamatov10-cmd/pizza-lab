import { PAYMENT_METHOD_LABELS, PAYMENT_STATUS_LABELS, formatUzs, itemDetails, statusLabel, tashkentTime, type OrderView } from '@pizza-lab/shared';
import type { Q } from '../db';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
type Button = { text: string; path: string };

export async function enqueue(q: Q, chatId: number, text: string, button: Button | null, opts: { logId?: number; photoOrderId?: number | null } = {}) {
  await q.query('INSERT INTO notifications (chat_id,text,button_json,status_log_id,photo_order_id) VALUES ($1,$2,$3::jsonb,$4,$5)', [chatId, text, button && JSON.stringify(button), opts.logId ?? null, opts.photoOrderId ?? null]);
}
/** Buyurtmada pizza bo'lsa, xabarga uning surati qo'shiladi */
const photoOf = (o: OrderView) => (o.items.some((i) => i.item_type === 'custom_pizza') ? o.id : null);
const etaLine = (o: OrderView) => (o.eta_at ? `\n🕒 Taxminan <b>${tashkentTime(new Date(o.eta_at).toISOString()).time}</b> da ${o.fulfillment === 'pickup' ? 'tayyor bo‘ladi' : 'yetkazamiz'}` : '');

export async function notifyCustomer(q: Q, o: OrderView, userId: number, logId: number) {
  const [u] = await q.query<{ tg_id: number }>('SELECT tg_id FROM users WHERE id=$1', [userId]);
  const icon = { received: '✅', preparing: '👨‍🍳', baking: '🔥', delivering: o.fulfillment === 'pickup' ? '🛍' : '🛵', delivered: '🍕', cancelled: '❌' }[o.status];
  let text = `${icon} <b>${esc(o.order_number)}</b>: ${statusLabel(o.status, o.fulfillment)}`;
  if (o.status === 'received') text += `\nJami: <b>${formatUzs(o.total_uzs)}</b>`;
  text += etaLine(o);
  if (o.status === 'cancelled' && o.cancel_reason) text += `\nSabab: ${esc(o.cancel_reason)}`;
  if (o.status === 'delivered') text += '\nQanday bo‘ldi? Bahongiz bizga yordam beradi.';
  await enqueue(q, u!.tg_id, text, { text: o.status === 'delivered' ? '⭐️ Baholash' : 'Buyurtmani ko‘rish', path: `/orders/${o.id}` }, { logId, photoOrderId: o.status === 'received' ? photoOf(o) : null });
}

export async function notifyDelay(q: Q, o: OrderView, userId: number) {
  const [u] = await q.query<{ tg_id: number }>('SELECT tg_id FROM users WHERE id=$1', [userId]);
  await enqueue(q, u!.tg_id, `⏳ <b>${esc(o.order_number)}</b>: biroz kechikyapmiz, uzr.${etaLine(o)}`, { text: 'Buyurtmani ko‘rish', path: `/orders/${o.id}` });
}

const staff = (q: Q) => q.query<{ tg_id: number }>("SELECT tg_id FROM users WHERE role IN ('admin','operator')");
/** Past baho xodimlarga darhol yetib boradi: mijoz bilan bog'lanib ulgurilsin */
export async function notifyLowRating(q: Q, o: OrderView, stars: number, comment: string) {
  const text = `⚠️ <b>${esc(o.order_number)}</b> ga ${stars} yulduz\n👤 ${esc(o.customer_name ?? '')}, ${esc(o.contact_phone)}${comment ? `\n💬 ${esc(comment)}` : ''}`;
  for (const s of await staff(q)) await enqueue(q, s.tg_id, text, { text: 'Admin panel', path: '/admin/' });
}

export async function notifyStaff(q: Q, o: OrderView, title: string, photo = false) {
  const lines = o.items.map((i) => {
    const parts = i.size_cm ? itemDetails(i) : '';
    return `• ${esc(i.title_uz)} ×${i.qty}: ${formatUzs(i.unit_price_uzs * i.qty)}${parts ? `\n<i>${esc(parts)}</i>` : ''}`;
  });
  const place = o.fulfillment === 'pickup' ? '🛍 Olib ketish' : `📍 ${esc([o.zone_name, o.address_text].filter(Boolean).join(', '))}${o.lat !== null ? `\nhttps://maps.google.com/?q=${o.lat},${o.lng}` : ''}`;
  const block = (...rows: string[]) => rows.filter(Boolean).join('\n');
  const text = [
    `<b>${title} ${esc(o.order_number)}</b>`, lines.join('\n'),
    block(`Mahsulotlar: ${formatUzs(o.subtotal_uzs)}`, o.delivery_fee_uzs ? `Yetkazish: ${formatUzs(o.delivery_fee_uzs)}` : '', o.discount_uzs ? `Chegirma: −${formatUzs(o.discount_uzs)}` : '',
      `<b>Jami: ${formatUzs(o.total_uzs)}</b>`, `💳 ${PAYMENT_METHOD_LABELS[o.payment_method]}: ${PAYMENT_STATUS_LABELS[o.payment_status]}`),
    block(place, `👤 ${esc(o.customer_name ?? '')}, ${esc(o.contact_phone)}`, o.comment ? `💬 ${esc(o.comment)}` : ''),
  ].join('\n\n').slice(0, 4000);
  for (const s of await staff(q)) await enqueue(q, s.tg_id, text, { text: 'Admin panel', path: '/admin/' }, { photoOrderId: photo ? photoOf(o) : null });
}
