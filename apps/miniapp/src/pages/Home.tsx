import { statusLabel, type Favorite, type OrderView } from '@pizza-lab/shared';
import { ChevronRight, Plus, ShoppingBag, Star } from 'lucide-react';
import { useCallback, useEffect, useState, type CSSProperties, type UIEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { setScrim } from '../components/Backdrop';
import { MusicButton } from '../components/MusicButton';
import { PizzaPhoto } from '../components/PizzaPhoto';
import { Price } from '../components/Price';
import { StoriesBar } from '../components/StoriesBar';
import { Badge } from '../components/ui';
import { api, signedIn } from '../lib/api';
import { flyToCart } from '../lib/motion';
import { linePrice } from '../lib/pricing';
import { play } from '../lib/sound';
import { tap, tg } from '../lib/telegram';
import { useBasePizzas } from '../lib/useBasePizzas';
import { minutesLeft, useNow } from '../lib/useNow';
import { sendToBuilder } from '../store/builder';
import { useCart, useCartCount } from '../store/cart';
import { useFavorites } from '../store/favorites';
import { useMenu } from '../store/menu';
import { setOrigin, toast, useMe } from '../store/ui';
import { addFavorite, useFavorite } from './Favorites';

/** Menyu orasida sekin suzib yuradigan ko'katlar: [rasm, chap %, yuqori %, eni, davri, siljish] */
const DECOR = [['basil-1', -5, 6, 74, 9, -22], ['tomato-half', 88, 27, 72, 11, 20], ['basil-3', 90, 58, 64, 8, -18], ['garlic', -7, 50, 58, 12, 16], ['basil-2', -8, 82, 92, 10, -20], ['tomato', 89, 90, 60, 9.5, 14]] as const;

export default function Home() {
  const menu = useMenu(), nav = useNavigate(), pizzas = useBasePizzas(), put = useCart((s) => s.put), n = useCartCount();
  const name = useMe((s) => s.me?.full_name) ?? tg?.initDataUnsafe.user?.first_name;
  const [active, setActive] = useState<OrderView | null>(null);
  const favorites = useFavorites((s) => s.items);
  useEffect(() => { void useFavorites.getState().load(); if (signedIn) api<OrderView[]>('/orders').then((o) => setActive(o.find((x) => !['delivered', 'cancelled'].includes(x.status)) ?? null)).catch(() => {}); }, []);
  const onScroll = useCallback((e: UIEvent<HTMLDivElement>) => setScrim(Math.min(0.5, e.currentTarget.scrollTop / 900)), []);
  const count = (kind: string) => menu.catalog.filter((c) => c.kind === kind && c.is_available).length;
  return (
    <div className="page" onScroll={onScroll} style={{ paddingBottom: 'calc(var(--nav) + 24px)' }}>
      {/* Birinchi ekran: fonda bug'i chiqib turgan pizza ko'rinib tursin */}
      <section className="flex flex-col" style={{ minHeight: 'calc(100% - 30px)' }}>
        <header className="flex items-center justify-between gap-3 px-4 pt-3 pb-3.5">
          <div className="on-photo min-w-0">
            <div className="font-display text-[20px] leading-none font-bold tracking-tight">{menu.store.brand_name.split(' ').map((w, i) => <span key={i} className={i ? 'text-ember' : ''}>{i ? ` ${w}` : w}</span>)}</div>
            {name && <div className="mt-1.5 truncate text-[13.5px] text-cream/80">Salom, {name}</div>}
          </div>
          <div className="flex gap-2"><MusicButton /><Link to="/cart" aria-label={`Savat, ${n} ta`} className="grid size-11 shrink-0 place-items-center rounded-full bg-dough/90"><span className="relative"><ShoppingBag size={21} /><Badge n={n} /></span></Link></div>
        </header>
        <StoriesBar />
        {!menu.store.accepting_orders && <p className="mx-4 mt-3 rounded-2xl bg-crust/95 px-4 py-3 text-[14.5px]">Hozir buyurtma qabul qilinmayapti.{menu.store.working_hours && ` Ish vaqti: ${menu.store.working_hours}`}</p>}
        {active && (
          <Link to={`/orders/${active.id}`} className="rise mx-4 mt-3 flex items-center gap-3 rounded-2xl bg-cream px-4 py-3 text-ink">
            <span className="pulse-dot size-2.5 rounded-full bg-ember" /><span className="min-w-0 flex-1 text-[14.5px] leading-snug"><b className="tabular-nums">{active.order_number}</b><br />{statusLabel(active.status, active.fulfillment)}</span><EtaShort order={active} /><ChevronRight size={20} />
          </Link>
        )}
        <div className="on-photo mt-auto bg-linear-to-t from-ink via-ink/75 to-transparent px-4 pt-16 pb-4">
          <h1 className="font-display rise text-[clamp(25px,7.9vw,34px)] leading-[1.12] font-bold text-balance" style={{ animationDelay: '120ms' }}>O‘z pizzangizni yig‘ing</h1>
          <p className="rise mt-2 text-[15px] text-cream/85" style={{ animationDelay: '180ms' }}>{count('topping')} xil masalliq, {count('sauce')} xil sous. Istasangiz yarmi unday, yarmi bunday.</p>
          {menu.rating && <p className="rise mt-2 flex items-center gap-1.5 text-[14.5px]" style={{ animationDelay: '210ms' }}><Star size={16} className="fill-gold text-gold" /><b className="tabular-nums">{menu.rating.average.toFixed(1)}</b><span className="text-cream/80">{menu.rating.count} ta baho</span></p>}
          <Link to="/builder/custom" onClick={() => tap()} className="btn rise mt-4 [text-shadow:none]" style={{ animationDelay: '240ms' }}>Yig‘ishni boshlash</Link>
        </div>
      </section>

      <div className="relative overflow-x-clip bg-[linear-gradient(to_bottom,#141414_0,#141414_110px,rgb(20_20_20/.35)_420px,rgb(20_20_20/.2))]">
        {menu.banners.length > 0 && (
          <div className="no-bar relative z-10 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 pt-2 pb-1">
            {menu.banners.map((b) => (
              <Link key={b.id} to="/news" className={`relative flex aspect-[16/8.6] shrink-0 snap-start flex-col justify-end overflow-hidden rounded-3xl p-4 ${menu.banners.length > 1 ? 'w-[88%]' : 'w-full'} ${b.image_url ? 'bg-dough' : 'bg-ember text-ink'}`}>
                {b.image_url && <img src={b.image_url} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />}
                <span className={`relative block w-[58%] ${b.image_url ? 'on-photo' : ''}`}><span className="font-display block text-[16.5px] leading-tight font-bold text-balance">{b.title_uz}</span><span className="mt-1.5 line-clamp-3 block text-[13px] leading-snug opacity-90">{b.body_uz}</span></span>
              </Link>
            ))}
          </div>
        )}
        {favorites.length > 0 && (
          <section className="relative z-10 pt-6"><h2 className="font-display on-photo flex items-center justify-between px-4 text-[19px] font-semibold">Sevimlilaringiz<Link to="/favorites" className="font-sans text-[14px] font-medium text-ember">Hammasi</Link></h2>
            <ul className="no-bar flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pt-11 pb-1">{favorites.slice(0, 8).map((f) => <FavoriteCard key={f.id} f={f} />)}</ul></section>
        )}
        {DECOR.map(([src, left, top, w, t, dy], i) => (
          <img key={src} src={`/media/decor/${src}.webp`} alt="" aria-hidden loading="lazy" className="drift absolute opacity-90" style={{ left: `${left}%`, top: `${top}%`, width: w, '--t': `${t}s`, '--dy': `${dy}px`, '--dx': `${i % 2 ? -8 : 10}px`, '--r0': `${i * 40}deg`, '--r1': `${i * 40 + (i % 2 ? -26 : 26)}deg` } as CSSProperties} />
        ))}
        <h2 className="font-display on-photo relative px-4 pt-7 text-[19px] font-semibold">Menyu</h2>
        <ul className="relative grid grid-cols-2 gap-x-3 px-4">
          {pizzas.map(({ item, line, pieces }) => (
            <li key={item.slug} className="mt-14 flex flex-col rounded-[26px] bg-dough/95 px-3 pb-3">
              <button type="button" className="-mt-11 flex flex-1 flex-col text-left" onClick={(e) => { tap(); setOrigin(e.currentTarget.querySelector('[data-pizza]')!); nav(`/builder/${item.slug}`); }}>
                <span data-pizza className="mx-auto block w-[94%]"><span className="turn-view block"><PizzaPhoto line={line} pieces={pieces} label={item.name_uz} /></span></span>
                <span className="relative mt-2.5 block text-[15.5px] leading-tight font-semibold">{item.name_uz}</span>
                <span className="relative mt-1 line-clamp-2 block text-[12.5px] leading-snug text-ash">{item.description_uz}</span>
              </button>
              <div className="mt-2 flex min-h-11 items-center justify-between">
                <span className="text-[14.5px] font-semibold whitespace-nowrap text-gold tabular-nums"><Price value={linePrice(menu, line)} /></span>
                {item.slug === 'custom'
                  ? <span className="grid size-10 place-items-center text-ash"><ChevronRight size={22} /></span>
                  : <button type="button" aria-label={`${item.name_uz}, 30 sm savatga`} className="-mr-0.5 grid size-11 shrink-0 place-items-center rounded-full bg-ember text-ink transition-transform active:scale-90"
                      onClick={(e) => { tap('medium'); const im = e.currentTarget.closest('li')!.querySelector<HTMLImageElement>('[data-photo]'); if (im) flyToCart(im.src, im.closest('[data-pizza]')!.getBoundingClientRect()); put(line, pieces); play('whoosh', 0.3); toast(`${item.name_uz}, 30 sm savatda`, 'ok', { photo: im?.src, to: '/cart', label: 'Ochish' }); }}><Plus size={21} strokeWidth={2.6} /></button>}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function EtaShort({ order }: { order: OrderView }) {
  const now = useNow(), left = order.eta_at ? minutesLeft(order.eta_at, now) : 0;
  return left > 0 ? <span className="text-right leading-none"><b className="font-display text-[22px] tabular-nums">{left}</b><br /><span className="text-[12px]">daqiqa</span></span> : null;
}
function FavoriteCard({ f }: { f: Favorite }) {
  const nav = useNavigate(), v = useFavorite(f);
  return (
    <li className="flex w-[146px] shrink-0 snap-start flex-col rounded-[24px] bg-dough/95 px-3 pb-2.5">
      <button type="button" className="-mt-9 text-left" onClick={(e) => { tap(); sendToBuilder(v.line); setOrigin(e.currentTarget.querySelector('[data-pizza]')!); nav(`/builder/${v.line.base}`); }}>
        <span data-pizza className="mx-auto block w-[112px]"><PizzaPhoto line={v.line} pieces={v.pieces} label={f.name} /></span><span className="relative mt-2 block truncate text-[14.5px] font-semibold">{f.name}</span>
      </button>
      <div className="mt-1 flex items-center justify-between"><Price value={v.price} className="text-[13.5px] font-semibold whitespace-nowrap text-gold tabular-nums" /><button type="button" aria-label={`${f.name} savatga`} onClick={(e) => addFavorite(f, v, e.currentTarget.closest('li')!)} className="-mr-1 grid size-10 place-items-center rounded-full bg-ember text-ink transition-transform active:scale-90"><Plus size={19} strokeWidth={2.6} /></button></div>
    </li>
  );
}
