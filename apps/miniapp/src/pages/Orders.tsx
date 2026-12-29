import { ORDER_FLOW, PAYMENT_METHOD_LABELS, PAYMENT_STATUS_LABELS, formatUzs, itemDetails, statusLabel, tashkentTime, type OrderStatus, type OrderView } from '@pizza-lab/shared';
import { Check, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { setScrim } from '../components/Backdrop';
import { EtaBlock } from '../components/EtaBlock';
import { OvenStage } from '../components/OvenStage';
import { ReviewCard } from '../components/ReviewCard';
import { ProductPhoto } from '../components/Photo';
import { PizzaPhoto } from '../components/PizzaPhoto';
import { Totals } from '../components/Totals';
import { Empty, Header, Skeleton } from '../components/ui';
import { api } from '../lib/api';
import { itemLine, itemPizza, orderPizza } from '../lib/orderPizza';
import { fitToMenu } from '../lib/pricing';
import { play } from '../lib/sound';
import { tg } from '../lib/telegram';
import { piecesFor } from '../store/builder';
import { useCart } from '../store/cart';
import { useMenu } from '../store/menu';
import { toast } from '../store/ui';

export function OrdersList() {
  const menu = useMenu(), [orders, set] = useState<OrderView[] | null>(null), [error, setError] = useState('');
  useEffect(() => { api<OrderView[]>('/orders').then(set, (e) => setError(e.message)); }, []);
  return (
    <div className="page pb-8"><Header title="Buyurtmalarim" back="/profile" />
      {error ? <Empty title="Yuklanmadi" text={error} /> : !orders ? <Skeleton /> : !orders.length ? <Empty title="Hali buyurtma yo‘q" text="Birinchi pizzangizni tanlang." photo={<img src="/media/box-empty.webp" alt="" className="mb-4 w-[180px]" />} action={<Link className="btn" to="/">Menyuni ko‘rish</Link>} />
        : <ul className="space-y-2.5 px-4 pt-3">{orders.map((o, i) => { const p = orderPizza(menu, o); return (
            <li key={o.id} className="rise" style={{ animationDelay: `${Math.min(i, 6) * 45}ms` }}><Link to={`/orders/${o.id}`} className="flex items-center gap-3.5 rounded-3xl bg-dough/92 p-3">
              {p && <PizzaPhoto className="w-[78px] shrink-0" line={p.line} pieces={p.pieces} label="" />}
              <span className="min-w-0 flex-1"><span className="flex items-baseline justify-between gap-2"><b className="tabular-nums">{o.order_number}</b><span className="text-[14.5px] font-semibold whitespace-nowrap text-gold tabular-nums">{formatUzs(o.total_uzs)}</span></span>
                <span className="block truncate text-[14px] text-ash">{o.items.map((x) => x.title_uz).join(', ')}</span>
                <span className="mt-1 flex items-baseline justify-between gap-2 text-[14px]"><span>{statusLabel(o.status, o.fulfillment)}</span><span className="text-[13px] whitespace-nowrap text-ash tabular-nums">{tashkentTime(o.created_at).day.slice(0, 5)}</span></span></span>
            </Link></li>); })}</ul>}
    </div>
  );
}

const NOTE = (s: OrderStatus, pickup: boolean) => ({
  received: 'Oshxona buyurtmangizni ko‘rib chiqyapti.', preparing: 'Xamir yoyilyapti, masalliqlar joylanyapti.', baking: 'Pizzangiz hozir pechda, ozgina qoldi.',
  delivering: pickup ? 'Olib ketishingiz mumkin.' : 'Kuryer yo‘lda, telefoningiz yoniq tursin.', delivered: 'Yoqimli ishtaha!', cancelled: '',
})[s];

export function OrderDetail() {
  const { id } = useParams(), menu = useMenu(), nav = useNavigate(), [o, set] = useState<OrderView | null>(null), [error, setError] = useState('');
  useEffect(() => {
    let on = true, t = 0;
    const load = async () => {
      clearTimeout(t);
      let again = true;
      if (!document.hidden) try { const r = await api<OrderView>(`/orders/${id}`); if (!on) return; set(r); setError(''); again = !['delivered', 'cancelled'].includes(r.status); } catch (e) { if (on) setError((e as Error).message); }
      if (on && again) t = window.setTimeout(load, 7000);
    };
    void load(); document.addEventListener('visibilitychange', load);
    return () => { on = false; clearTimeout(t); document.removeEventListener('visibilitychange', load); };
  }, [id]);
  // Sahifa ochiq turganda holat o'zgarsa, yumshoq qo'ng'iroq
  const seen = useRef<string | null>(null);
  useEffect(() => { if (o && seen.current && seen.current !== o.status) play('ding', 0.35); seen.current = o?.status ?? null; }, [o?.status]);
  if (!o) return <div className="page"><Header title="Buyurtma" back="/orders" />{error ? <Empty title="Yuklanmadi" text={error} /> : null}</div>;
  const at = ORDER_FLOW.indexOf(o.status as (typeof ORDER_FLOW)[number]), cancelled = o.status === 'cancelled', pickup = o.fulfillment === 'pickup';
  const again = () => {
    const known = (s: string | null): s is string => !!s && !!menu.by.get(s)?.is_available;
    let skipped = 0;
    for (const i of o.items) {
      if (!known(i.catalog_slug)) { skipped++; continue; }
      if (i.item_type === 'catalog_item') { useCart.getState().put({ type: 'product', slug: i.catalog_slug, qty: i.qty }); continue; }
      const { line, changed } = fitToMenu(menu, itemLine(i)!);
      if (changed) skipped++;
      useCart.getState().put(line, piecesFor(menu, line));
    }
    toast(skipped ? 'Savatga qo‘shildi. Ba’zi mahsulotlar hozir yo‘q.' : 'Savatga qo‘shildi'); nav('/cart');
  };
  return (
    <div className="relative h-full">
      <OvenStage order={o} />
      <div className="page relative" onScroll={(e) => setScrim(Math.min(0.7, e.currentTarget.scrollTop / 380))}>
        <div className="on-photo"><Header title={o.order_number} back="/orders" /></div>
        <div style={{ height: cancelled ? '22vw' : 'calc(min(100vw, 520px) * .945)' }} />
        <div className="relative min-h-[60%] rounded-t-[30px] bg-ink/95 px-4 pt-6 pb-10">
          <h2 className="font-display text-[22px] leading-tight font-bold text-balance">{statusLabel(o.status, o.fulfillment)}</h2>
          <p className="mt-1.5 text-[15px] text-ash">{cancelled ? o.cancel_reason && `Sabab: ${o.cancel_reason}` : NOTE(o.status, pickup)}</p>
          <EtaBlock order={o} />
          {o.status === 'delivered' && <ReviewCard order={o} onDone={(review) => set({ ...o, review })} />}
          {o.payment_url && <a href={o.payment_url} target="_blank" rel="noopener noreferrer" className="btn mt-5" onClick={(e) => { if (tg) { e.preventDefault(); tg.openLink(o.payment_url!); } }}>{PAYMENT_METHOD_LABELS[o.payment_method]} orqali to‘lash</a>}
          {!cancelled && <ol aria-label="Buyurtma holati" className="mt-6">{ORDER_FLOW.map((s, i) => { const done = i < at || o.status === 'delivered', now = i === at && !done, log = o.logs.findLast((l) => l.to_status === s); return (
            <li key={s} aria-current={now ? 'step' : undefined} className="relative flex gap-3.5 pb-5 last:pb-0">
              {i < 4 && <span className={`absolute top-8 bottom-0 left-[15px] w-0.5 ${i < at ? 'bg-ember' : 'bg-line'}`} />}
              <span className="relative grid size-8 shrink-0 place-items-center">{now && <span className="pulse-dot absolute -inset-1.5 rounded-full bg-gold/30" />}<span className={`relative grid size-8 place-items-center rounded-full text-[14px] font-bold ${done ? 'bg-ember text-ink' : now ? 'bg-gold text-ink' : 'bg-crust text-ash'}`}>{done ? <Check size={17} strokeWidth={3} /> : i + 1}</span></span>
              <span className={`flex flex-1 items-baseline justify-between gap-3 pt-1 ${i > at ? 'text-ash' : now ? 'font-semibold' : ''}`}>{statusLabel(s, o.fulfillment)}{log && <time className="text-[13.5px] font-normal text-ash tabular-nums">{tashkentTime(log.created_at).time}</time>}</span>
            </li>); })}</ol>}
          <ul className="mt-7 border-t border-line">{o.items.map((i) => { const p = itemPizza(menu, i); return (
            <li key={i.id} className="flex items-center gap-3.5 border-b border-line py-3">
              {p ? <PizzaPhoto className="w-[64px] shrink-0" line={p.line} pieces={p.pieces} label="" /> : <ProductPhoto asset={menu.by.get(i.catalog_slug ?? '')?.asset_key || (i.catalog_slug ?? '')} className="h-[56px] w-[64px] shrink-0" />}
              <span className="min-w-0 flex-1"><b>{i.title_uz}</b>{i.qty > 1 && ` ×${i.qty}`}{i.size_cm && <span className="block text-[13.5px] leading-snug whitespace-pre-line text-ash">{itemDetails(i)}</span>}</span><span className="whitespace-nowrap tabular-nums">{formatUzs(i.unit_price_uzs * i.qty)}</span>
            </li>); })}</ul>
          <div className="pt-4"><Totals q={o} delivery={pickup ? 'Olib ketish' : null} /></div>
          <dl className="mt-5 space-y-1.5 text-[14.5px]"><div><dt className="inline text-ash">To‘lov: </dt><dd className="inline">{PAYMENT_METHOD_LABELS[o.payment_method]}, {PAYMENT_STATUS_LABELS[o.payment_status].toLowerCase()}</dd></div>{o.address_text && <div><dt className="inline text-ash">Manzil: </dt><dd className="inline">{[o.zone_name, o.address_text].filter(Boolean).join(', ')}</dd></div>}</dl>
          <button type="button" className="btn btn-quiet mt-6 w-full" onClick={again}>Qayta buyurtma berish<ChevronRight size={18} /></button>
        </div>
      </div>
    </div>
  );
}
