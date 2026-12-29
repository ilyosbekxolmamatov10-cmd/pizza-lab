import { PAYMENT_METHOD_LABELS, formatUzs, phoneSchema, type OrderView, type PaymentMethod } from '@pizza-lab/shared';
import { MapPin } from 'lucide-react';
import { Suspense, lazy, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ProductPhoto } from '../components/Photo';
import { PizzaPhoto } from '../components/PizzaPhoto';
import { StickyBar } from '../components/StickyBar';
import { Totals } from '../components/Totals';
import { Header, Segmented } from '../components/ui';
import { api, ApiError, signedIn } from '../lib/api';
import { requestPhone, tg } from '../lib/telegram';
import { play } from '../lib/sound';
import { useQuote } from '../lib/useQuote';
import { piecesFor } from '../store/builder';
import { useCart } from '../store/cart';
import { useMenu, useMenuStore } from '../store/menu';
import { toast, useMe } from '../store/ui';

const MapPicker = lazy(() => import('../components/MapPicker'));
const HINT: Record<PaymentMethod, string> = { cash: 'Buyurtmani olganda', card: 'Buyurtmani olganda, terminal orqali', click: 'Click ilovasida to‘lanadi', payme: 'Payme ilovasida to‘lanadi' };

export default function Checkout() {
  const menu = useMenu(), nav = useNavigate(), me = useMe((s) => s.me), { items, promo, clear } = useCart();
  const [mode, setMode] = useState<'delivery' | 'pickup'>('delivery');
  const [phone, setPhone] = useState<string | null>(null);
  const [zone, setZone] = useState<number | null>(menu.zones.length === 1 ? menu.zones[0]!.id : null);
  const [address, setAddress] = useState(''), [comment, setComment] = useState(''), [pay, setPay] = useState<PaymentMethod>('cash');
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null), [mapOpen, setMapOpen] = useState(false);
  const [busy, setBusy] = useState(false), [tried, setTried] = useState(false);
  const key = useRef(crypto.randomUUID()), done = useRef(false);
  const input = { items: items.map((i) => i.line), promo_code: promo || null, fulfillment: mode, ...(mode === 'delivery' && { zone_id: zone, ...pin }) };
  const { quote, error, fresh, retry } = useQuote(items.length ? input : null);
  if (!items.length && !done.current) return <Navigate to="/cart" replace />;

  const phoneValue = phone ?? me?.phone ?? '+998 ', phoneOk = phoneSchema.safeParse(phoneValue).success;
  const block = !signedIn ? 'Buyurtma berish uchun ilovani Telegram orqali oching' : quote?.blockers[0] ?? null;
  const submit = async () => {
    setTried(true);
    if (!phoneOk) return toast('Telefon raqamini to‘liq kiriting', 'error');
    if (mode === 'delivery' && !address.trim()) return toast('Manzilni yozing', 'error');
    if (block) return toast(block, 'error');
    setBusy(true);
    try {
      const o = await api<OrderView>('/orders', 'POST', { ...input, phone: phoneValue, address_text: address || null, comment: comment || null, payment_method: pay, idempotency_key: key.current, expected_total: quote!.total_uzs });
      done.current = true; clear(); play('success', 0.45);
      if (o.payment_url) tg ? tg.openLink(o.payment_url) : window.open(o.payment_url, '_blank', 'noopener');
      nav(`/orders/${o.id}`, { replace: true });
    } catch (e) {
      toast((e as Error).message, 'error');
      if ((e as ApiError).code === 'PRICE_CHANGED') { void useMenuStore.getState().load(); retry(); }
    } finally { setBusy(false); }
  };
  const legend = 'on-photo mb-2 font-semibold';
  return (
    <div className="flex h-full flex-col">
      <div className="page min-h-0 flex-1 pb-6">
        <Header title="Buyurtma berish" back="/cart" />
        <div aria-hidden className="no-bar flex gap-2 overflow-x-auto px-4 pt-3">{items.map(({ id, line, pieces }) => line.type === 'pizza' ? <PizzaPhoto key={id} className="w-[76px] shrink-0" line={line} pieces={pieces ?? piecesFor(menu, line)} label="" /> : <ProductPhoto key={id} asset={menu.by.get(line.slug)?.asset_key || line.slug} className="h-[76px] w-[52px] shrink-0" />)}</div>
        <div className="space-y-6 px-4 pt-4">
          <Segmented label="Olish usuli" value={mode} onChange={setMode} options={[{ value: 'delivery', label: 'Yetkazib berish' }, { value: 'pickup', label: 'Olib ketish' }]} />
          {mode === 'pickup' ? <p className="text-[15px]">{menu.store.address ? <>Olib ketish manzili: <b>{menu.store.address}</b></> : 'Olib ketish manzilini operator telefon orqali aytadi.'}</p> : (
            <section>
              <h2 className={legend}>Manzil</h2>
              <button type="button" onClick={() => setMapOpen(true)} className="flex min-h-13 w-full items-center gap-3 rounded-2xl bg-dough/95 px-4 text-left"><MapPin size={20} className="shrink-0 text-ember" /><span className="flex-1 text-[15px]">{pin ? 'Nuqta tanlandi' : 'Xaritadan tanlash'}</span>{pin && <span className="text-[14px] text-ash">O‘zgartirish</span>}</button>
              {!(pin && menu.zones.every((z) => z.polygon_geojson)) && menu.zones.length > 1 && <div role="radiogroup" aria-label="Hudud" className="mt-2.5 space-y-2">
                {menu.zones.map((z) => <button key={z.id} type="button" role="radio" aria-checked={zone === z.id} onClick={() => setZone(z.id)} className={`flex min-h-13 w-full items-center justify-between gap-3 rounded-2xl border px-4 text-left ${zone === z.id ? 'border-ember/70 bg-crust' : 'border-transparent bg-dough/95'}`}><span className="text-[15px]">{z.name_uz}</span><span className="text-[13.5px] whitespace-nowrap text-gold tabular-nums">{formatUzs(z.fee_uzs)}</span></button>)}
              </div>}
              <textarea aria-label="Manzil" className="field mt-2.5" rows={2} maxLength={300} placeholder="Ko‘cha, uy, kirish, qavat, xonadon" value={address} onChange={(e) => setAddress(e.target.value)} aria-invalid={tried && !address.trim()} />
              {tried && !address.trim() && <p className="mt-1.5 text-[13.5px] text-gold">Kuryer topib borishi uchun manzilni yozing</p>}
            </section>
          )}
          <section>
            <label htmlFor="phone" className={`${legend} block`}>Telefon raqami</label>
            <input id="phone" className="field" type="tel" inputMode="tel" autoComplete="tel" maxLength={20} value={phoneValue} onChange={(e) => setPhone(e.target.value)} aria-invalid={tried && !phoneOk} />
            {tried && !phoneOk && <p className="mt-1.5 text-[13.5px] text-gold">Namuna: +998 90 123 45 67</p>}
            {tg && !phoneOk && <button type="button" className="mt-2 text-[14.5px] text-ember" onClick={() => { if (!requestPhone(setPhone)) toast('Raqamni qo‘lda kiriting', 'error'); }}>Telegram raqamimni ishlatish</button>}
          </section>
          <section><label htmlFor="comment" className={`${legend} block`}>Izoh</label><textarea id="comment" className="field" rows={2} maxLength={500} placeholder="Masalan: domofon ishlamaydi" value={comment} onChange={(e) => setComment(e.target.value)} /></section>
          <section>
            <h2 className={legend}>To‘lov</h2>
            <div role="radiogroup" aria-label="To‘lov usuli" className="space-y-2">
              {menu.payment_methods.map((p) => <button key={p} type="button" role="radio" aria-checked={pay === p} onClick={() => setPay(p)} className={`flex min-h-14 w-full flex-col justify-center rounded-2xl border px-4 text-left ${pay === p ? 'border-ember/70 bg-crust' : 'border-transparent bg-dough/95'}`}><span className="font-semibold">{PAYMENT_METHOD_LABELS[p]}</span><span className="text-[13.5px] text-ash">{HINT[p]}</span></button>)}
            </div>
          </section>
          {quote && <div className="rounded-3xl bg-dough/92 p-4"><Totals q={quote} delivery={mode === 'delivery' && !quote.zone ? 'Hududni tanlang' : null} />{(mode === 'pickup' || quote.zone) && <p className="mt-3 border-t border-line pt-3 text-[14.5px]">Taxminan <b className="text-gold tabular-nums">{quote.eta_minutes} daqiqada</b> {mode === 'pickup' ? 'tayyor bo‘ladi' : 'yetkazamiz'}</p>}</div>}
          {(block || error) && <p role="status" className="rounded-2xl bg-crust px-4 py-3 text-[14.5px]">{error?.message ?? block}</p>}
        </div>
      </div>
      <StickyBar label="Jami" total={quote?.total_uzs ?? null} disabled={busy || !fresh || !!block} onClick={submit}>{busy ? 'Yuborilmoqda…' : 'Buyurtma berish'}</StickyBar>
      {mapOpen && <Suspense fallback={null}><MapPicker value={pin} onClose={() => setMapOpen(false)} onPick={(p) => { setPin(p); setMapOpen(false); }} /></Suspense>}
    </div>
  );
}
