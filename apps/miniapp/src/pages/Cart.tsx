import { formatUzs } from '@pizza-lab/shared';
import { Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ProductPhoto } from '../components/Photo';
import { PizzaPhoto } from '../components/PizzaPhoto';
import { Price } from '../components/Price';
import { StickyBar } from '../components/StickyBar';
import { Stepper } from '../components/Stepper';
import { Totals } from '../components/Totals';
import { Empty, Header } from '../components/ui';
import { describe, linePrice, pizzaTitle } from '../lib/pricing';
import { play } from '../lib/sound';
import { tap } from '../lib/telegram';
import { useQuote } from '../lib/useQuote';
import { piecesFor } from '../store/builder';
import { useCart } from '../store/cart';
import { useMenu } from '../store/menu';
import { setOrigin } from '../store/ui';

export default function Cart() {
  const menu = useMenu(), nav = useNavigate(), { items, promo, put, setQty, setPromo } = useCart();
  const [code, setCode] = useState(promo);
  const { quote, error, fresh, retry } = useQuote(items.length ? { items: items.map((i) => i.line), promo_code: promo || null, fulfillment: 'pickup' } : null);
  if (!items.length) return <div className="page"><Header title="Savat" /><Empty title="Quti hozircha bo‘sh" text="Tayyor pizzani tanlang yoki o‘zingizniki yig‘ing." photo={<img src="/media/box-empty.webp" alt="" className="mb-4 w-[190px]" />} action={<Link to="/builder/custom" className="btn">Pizza yig‘ish</Link>} /></div>;
  const extras = menu.catalog.filter((c) => (c.kind === 'drink' || c.kind === 'extra_sauce') && c.is_available && !items.some((i) => i.line.type === 'product' && i.line.slug === c.slug));
  const bad = error?.details?.index as number | undefined;
  return (
    <div className="flex h-full flex-col" style={{ paddingBottom: 'var(--nav)' }}>
      <div className="page min-h-0 flex-1 pb-6">
        <Header title="Savat" />
        <ul className="px-4">
          {items.map(({ id, line, pieces }, i) => {
            const it = menu.by.get(line.type === 'pizza' ? line.base : line.slug), name = (line.type === 'pizza' ? pizzaTitle(menu, line) : it?.name_uz) || 'Menyuda yo‘q';
            return (
              <li key={id} className="rise mb-2.5 rounded-3xl bg-dough/92 p-3.5" style={{ animationDelay: `${Math.min(i, 5) * 50}ms` }}>
                <div className="flex items-center gap-3.5">
                  {line.type === 'pizza' ? <PizzaPhoto className="w-[96px] shrink-0" line={line} pieces={pieces ?? piecesFor(menu, line)} label={name} /> : <ProductPhoto asset={it?.asset_key || line.slug} className="h-[76px] w-[96px] shrink-0" />}
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold">{name}</div>
                    {line.type === 'pizza' && <p className="mt-0.5 text-[13.5px] leading-snug whitespace-pre-line text-ash">{describe(menu, line)}</p>}
                  </div>
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <span className="font-semibold text-gold tabular-nums"><Price value={linePrice(menu, line) * line.qty} /></span>
                  <span className="flex items-center gap-2">
                    {line.type === 'pizza' && <Link to={`/builder/${line.base}?edit=${id}`} onClick={(e) => setOrigin(e.currentTarget.closest('li')!.querySelector('[role=img]')!)} aria-label={`${name}ni o‘zgartirish`} className="grid size-10 place-items-center rounded-full bg-crust text-cream"><Pencil size={16} /></Link>}
                    <span className="rounded-full bg-crust"><Stepper name={name} text={line.qty} minus plus={line.qty < 20} onMinus={() => { tap(); setQty(id, line.qty - 1); }} onPlus={() => { tap(); setQty(id, line.qty + 1); }} /></span>
                  </span>
                </div>
                {bad === i && <p className="mt-2 text-[13.5px] text-gold">{error!.message}</p>}
              </li>
            );
          })}
        </ul>
        {extras.length > 0 && <>
          <h2 className="on-photo px-4 pt-5 pb-2.5 font-semibold">Ichimlik va souslar</h2>
          <div className="no-bar flex gap-2.5 overflow-x-auto px-4">
            {extras.map((c) => <button key={c.slug} type="button" onClick={() => { tap(); play('drop', 0.35); put({ type: 'product', slug: c.slug, qty: 1 }); }} className="flex w-[118px] shrink-0 flex-col items-center rounded-3xl bg-dough/92 px-2.5 pt-3 pb-3 text-center transition-transform active:scale-[.96]"><ProductPhoto asset={c.asset_key || c.slug} className="mb-2 h-[84px] w-full" />
              <span className="text-[13.5px] leading-tight font-semibold text-balance">{c.name_uz}</span><span className="mt-auto flex items-center gap-1 pt-1.5 text-[13px] whitespace-nowrap text-gold tabular-nums"><Plus size={15} strokeWidth={2.6} className="text-ember" />{formatUzs(c.price_uzs)}</span></button>)}
          </div>
        </>}
        <form className="px-4 pt-6" onSubmit={(e) => { e.preventDefault(); setPromo(code.trim().toUpperCase()); retry(); }}>
          <label htmlFor="promo" className="on-photo font-semibold">Promo-kod</label>
          <div className="mt-2 flex gap-2"><input id="promo" className="field min-w-0 uppercase" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" maxLength={40} /><button className="btn btn-quiet shrink-0">Qo‘llash</button></div>
          {quote?.promo && promo && <p role="status" className={`mt-2 text-[14px] ${quote.promo.applied ? 'text-gold' : 'text-ash'}`}>{quote.promo.message}{!quote.promo.applied && <button type="button" className="ml-2 underline" onClick={() => { setPromo(''); setCode(''); }}>Olib tashlash</button>}</p>}
        </form>
        <div className="mx-4 mt-6 rounded-3xl bg-dough/92 p-4 empty:hidden">
          {quote && <Totals q={quote} delivery="Keyingi qadamda" />}
          {error && bad === undefined && <p className="text-[14.5px]">{error.message} <button type="button" className="text-ember underline" onClick={retry}>Qayta urinish</button></p>}
        </div>
      </div>
      <StickyBar flush label="Jami" total={quote?.total_uzs ?? null} disabled={!fresh || (!!promo && !quote?.promo?.applied)} onClick={() => nav('/checkout')}>Rasmiylashtirish</StickyBar>
    </div>
  );
}
