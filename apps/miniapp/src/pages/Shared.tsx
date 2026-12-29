import type { SharedPizza } from '@pizza-lab/shared';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { setScrim } from '../components/Backdrop';
import { PizzaPhoto } from '../components/PizzaPhoto';
import { Price } from '../components/Price';
import { Steam } from '../components/Steam';
import { Back, Empty } from '../components/ui';
import { api } from '../lib/api';
import { describe, fitToMenu, linePrice } from '../lib/pricing';
import { play } from '../lib/sound';
import { piecesFor, sendToBuilder } from '../store/builder';
import { useCart } from '../store/cart';
import { useMenu } from '../store/menu';
import { setOrigin, toast } from '../store/ui';

/** Do'st yuborgan pizza: stol ustida, bug'i chiqib turibdi */
export default function Shared() {
  const { code } = useParams(), menu = useMenu(), nav = useNavigate(), [s, set] = useState<SharedPizza | null>(null), [error, setError] = useState('');
  useEffect(() => { api<SharedPizza>(`/shares/${code}`).then(set, (e) => setError(e.message)); }, [code]);
  useEffect(() => { if (error) setScrim(0.62); }, [error]);
  const fit = useMemo(() => (s ? fitToMenu(menu, s.line) : null), [s, menu]), pieces = useMemo(() => (fit ? piecesFor(menu, fit.line) : []), [fit, menu]);
  if (error) return <div className="page"><Empty title="Pizza topilmadi" text="Havola noto‘g‘ri yoki eskirgan." photo={<img src="/media/box-empty.webp" alt="" className="mb-4 w-[180px]" />} action={<Link to="/" className="btn">Menyuni ko‘rish</Link>} /></div>;
  if (!s || !fit) return null;
  return (
    <div className="flex h-full flex-col" style={{ paddingTop: 'var(--top)' }}>
      <div className="absolute top-2 left-3 z-20"><Back to="/" /></div>
      <div className="stage relative min-h-0 flex-1"><div className="absolute inset-0 grid place-items-center"><div data-pizza className="stage-pizza drop-in relative"><PizzaPhoto line={fit.line} pieces={pieces} px={900} label={s.name} /><Steam className="-translate-y-[12%]" /></div></div></div>
      <div className="relative z-10 bg-linear-to-t from-ink from-75% to-transparent px-5 pt-8" style={{ paddingBottom: 'calc(18px + var(--bottom))' }}>
        <p className="rise on-photo text-[15px] text-cream/85" style={{ animationDelay: '260ms' }}>{s.from} sizga pizza yubordi</p>
        <h1 className="font-display rise on-photo mt-1 text-[28px] leading-[1.12] font-bold text-balance" style={{ animationDelay: '320ms' }}>{s.name}</h1>
        <p className="rise mt-2.5 text-[14.5px] leading-snug whitespace-pre-line text-ash" style={{ animationDelay: '380ms' }}>{describe(menu, fit.line)}</p>
        {fit.changed && <p className="mt-2 text-[13.5px] text-gold">Ba’zi masalliqlar hozir yo‘q, ularsiz ko‘rsatyapmiz.</p>}
        <div className="rise mt-4 flex items-stretch gap-3 max-[359px]:flex-col max-[359px]:gap-2" style={{ animationDelay: '440ms' }}>
          <button type="button" className="btn min-w-0 flex-1 px-3! whitespace-nowrap" onClick={() => { useCart.getState().put(fit.line, pieces); play('success', 0.4); toast(`${s.name} savatda`); nav('/cart'); }}>Savatga<Price value={linePrice(menu, fit.line)} /></button>
          <button type="button" className="btn btn-quiet px-4!" onClick={(e) => { sendToBuilder(fit.line); setOrigin(e.currentTarget.closest('.flex.h-full')!.querySelector('[data-pizza]')!); nav(`/builder/${fit.line.base}`); }}>O‘zgartirish</button>
        </div>
      </div>
    </div>
  );
}
