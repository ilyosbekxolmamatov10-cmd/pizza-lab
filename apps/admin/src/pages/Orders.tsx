import { ORDER_STATUSES, PAYMENT_METHOD_LABELS, PAYMENT_STATUS_LABELS, formatUzs, itemDetails, statusLabel, tashkentTime, type Fulfillment, type OrderStatus, type OrderView } from '@pizza-lab/shared';
import { MapPin, Phone, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api, useLoad, type Page } from '../api';
import { Editor, Field, Note, Title } from '../ui';

const ACTION = (to: OrderStatus, f: Fulfillment) => ({ preparing: 'Qabul qilish', baking: 'Pechga qo‘yish', delivering: f === 'pickup' ? 'Tayyor' : 'Kuryerga berish', delivered: f === 'pickup' ? 'Topshirildi' : 'Yetkazildi', cancelled: 'Rad etish', received: '' })[to];
const time = (s: string) => { const t = tashkentTime(s); return `${t.day.slice(0, 5)}, ${t.time}`; };

export default function Orders({ me }: Page) {
  const [status, setStatus] = useState<string>('active'), [q, setQ] = useState(''), [dq, setDq] = useState(''), [date, setDate] = useState('');
  useEffect(() => { const t = setTimeout(() => setDq(q), 300); return () => clearTimeout(t); }, [q]);
  const { data, error, reload } = useLoad<OrderView[]>(`/admin/orders?${new URLSearchParams({ status, q: dq, ...(date && { date }) })}`, 5000);
  const full = me.role === 'admin' || me.role === 'operator';
  return (
    <>
      <Title>Buyurtmalar</Title>
      {full && <div className="mb-5 grid gap-2.5 sm:grid-cols-[1fr_200px_170px]">
        <label className="relative"><Search size={17} className="absolute top-3 left-3 text-ash" /><input aria-label="Qidirish" className="field pl-9!" placeholder="Raqam, telefon yoki ism" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <select aria-label="Holat" className="field" value={status} onChange={(e) => setStatus(e.target.value)}><option value="active">Faol buyurtmalar</option>{ORDER_STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}</select>
        <input aria-label="Sana" type="date" className="field" value={date} onChange={(e) => setDate(e.target.value)} />
      </div>}
      {error && <Note>{error}</Note>}
      {!data ? !error && <Note>Yuklanmoqda…</Note> : !data.length ? <Note>Bu yerda buyurtma yo‘q. Yangilari o‘zi paydo bo‘ladi.</Note>
        : <div className="grid items-start gap-3 lg:grid-cols-2 2xl:grid-cols-3">{data.map((o) => <OrderCard key={o.id} o={o} reload={reload} isAdmin={me.role === 'admin'} full={full} />)}</div>}
    </>
  );
}

/** Mijozga va'da qilingan vaqt. Kechiksa oltinrangda, xodim 10 daqiqa qo'shsa mijoz xabar oladi. */
function Eta({ o, busy, onDelay }: { o: OrderView; busy: boolean; onDelay?: () => void }) {
  const left = Math.ceil((new Date(o.eta_at!).getTime() - Date.now()) / 60_000);
  return <div className="mt-2 flex items-center justify-between gap-3 text-[14.5px]"><span className={left <= 0 ? 'font-semibold text-gold' : ''}>{tashkentTime(new Date(o.eta_at!).toISOString()).time} gacha, {left > 0 ? `${left} daqiqa qoldi` : `${-left} daqiqa kechikdi`}</span>{onDelay && <button type="button" className="rounded-lg bg-crust px-3 py-1.5 text-[13.5px] disabled:opacity-50" disabled={busy} onClick={onDelay}>+10 daqiqa</button>}</div>;
}

function OrderCard({ o, reload, isAdmin, full }: { o: OrderView; reload: () => void; isAdmin: boolean; full: boolean }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [cancel, setCancel] = useState(false), [reason, setReason] = useState('');
  const run = async (fn: () => Promise<unknown>) => { setBusy(true); setError(''); try { await fn(); } catch (e) { setError((e as Error).message); } setBusy(false); reload(); };
  const go = (to: OrderStatus, r?: string) => api(`/admin/orders/${o.id}/status`, 'POST', { to, reason: r });
  const payment = (status: string) => run(() => api(`/admin/orders/${o.id}/payment`, 'POST', { status }));
  const online = o.payment_method === 'click' || o.payment_method === 'payme', next = o.next_statuses ?? [];
  return (
    <article className={`rounded-2xl bg-dough p-4 ${o.status === 'received' ? 'ring-1 ring-ember' : ''}`}>
      <div className="flex items-baseline justify-between gap-3"><h2 className="text-[17px] font-bold tabular-nums">{o.order_number}</h2><time className="text-[13.5px] text-ash tabular-nums">{time(o.created_at)}</time></div>
      <p className={`mt-0.5 font-medium ${o.status === 'cancelled' ? 'text-ash' : 'text-gold'}`}>{statusLabel(o.status, o.fulfillment)}</p>
      {o.cancel_reason && <p className="text-[14px] text-ash">Sabab: {o.cancel_reason}</p>}
      {o.eta_at && <Eta o={o} busy={busy} onDelay={full ? () => run(() => api(`/admin/orders/${o.id}/delay`, 'POST', { minutes: 10 })) : undefined} />}
      {o.review && <p className="mt-1 text-[14.5px]"><span aria-label={`5 dan ${o.review.stars}`} className="text-gold">{'★'.repeat(o.review.stars)}<span className="text-line">{'★'.repeat(5 - o.review.stars)}</span></span> {o.review.comment}</p>}
      <ul className="mt-3 space-y-2 border-t border-line pt-3">{o.items.map((i) => <li key={i.id}><div className="flex justify-between gap-3"><b>{i.title_uz} ×{i.qty}</b><span className="whitespace-nowrap tabular-nums">{formatUzs(i.unit_price_uzs * i.qty)}</span></div>{i.size_cm && <p className="text-[14px] leading-snug whitespace-pre-line text-ash">{itemDetails(i)}</p>}</li>)}</ul>
      {o.comment && <p className="mt-3 rounded-lg bg-crust px-3 py-2 text-[14px]">{o.comment}</p>}
      <dl className="mt-3 space-y-1 border-t border-line pt-3 text-[14px]">
        <div className="flex justify-between gap-3"><dt className="text-ash">Jami{o.delivery_fee_uzs > 0 && ` (yetkazish ${formatUzs(o.delivery_fee_uzs)})`}{o.discount_uzs > 0 && `, chegirma ${formatUzs(o.discount_uzs)}`}</dt><dd className="font-bold whitespace-nowrap tabular-nums">{formatUzs(o.total_uzs)}</dd></div>
        <div className="flex justify-between gap-3"><dt className="text-ash">{PAYMENT_METHOD_LABELS[o.payment_method]}</dt><dd>{PAYMENT_STATUS_LABELS[o.payment_status]}</dd></div>
      </dl>
      {o.contact_phone && <div className="mt-3 space-y-1.5 text-[14.5px]">
        <a href={`tel:${o.contact_phone}`} className="flex items-center gap-2"><Phone size={15} className="text-ash" />{o.customer_name}, {o.contact_phone}</a>
        {o.fulfillment === 'pickup' ? <p>Olib ketish</p> : <p className="flex gap-2"><MapPin size={15} className="mt-0.5 shrink-0 text-ash" /><span>{[o.zone_name, o.address_text].filter(Boolean).join(', ')}{o.lat !== null && <> <a className="text-ember underline" target="_blank" rel="noopener noreferrer" href={`https://maps.google.com/?q=${o.lat},${o.lng}`}>Xarita</a></>}</span></p>}
      </div>}
      {online && o.payment_status === 'pending' && o.status !== 'cancelled' && <p className="mt-3 text-[14px] text-ash">Mijoz to‘lashi kutilmoqda. To‘lov tushgach tayyorlash ochiladi.</p>}
      {online && o.payment_status === 'paid' && o.status === 'cancelled' && <p className="mt-3 text-[14px] text-gold">Pul hali qaytarilmagan. Uni {PAYMENT_METHOD_LABELS[o.payment_method]} merchant kabinetidan qaytaring.</p>}
      {error && <p role="alert" className="mt-3 text-gold">{error}</p>}
      <div className="mt-4 flex flex-wrap gap-2 empty:hidden">
        {next.filter((s) => s !== 'cancelled').map((s) => <button key={s} className="btn flex-1" disabled={busy} onClick={() => run(() => go(s))}>{ACTION(s, o.fulfillment)}</button>)}
        {!online && o.payment_status === 'pending' && o.contact_phone && o.status !== 'cancelled' && o.status !== 'received' && <button className="btn btn-quiet" disabled={busy} onClick={() => payment('paid')}>Pul olindi</button>}
        {isAdmin && o.payment_status === 'paid' && o.status === 'cancelled' && <button className="btn btn-quiet" disabled={busy} onClick={() => payment('refunded')}>Pul qaytarildi</button>}
        {next.includes('cancelled') && <button className="btn btn-quiet" disabled={busy} onClick={() => setCancel(true)}>{o.status === 'received' ? 'Rad etish' : 'Bekor qilish'}</button>}
      </div>
      {cancel && <Editor title={`${o.order_number}: bekor qilish`} saveLabel="Bekor qilish" onClose={() => setCancel(false)} onSave={async () => { await go('cancelled', reason); reload(); }}><Field label="Sabab" hint="Mijozga Telegram orqali yuboriladi"><input autoFocus required maxLength={200} className="field" value={reason} onChange={(e) => setReason(e.target.value)} /></Field></Editor>}
    </article>
  );
}
