import type { Favorite } from '@pizza-lab/shared';
import { Plus, Share2, Trash2 } from 'lucide-react';
import { useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PizzaPhoto } from '../components/PizzaPhoto';
import { Price } from '../components/Price';
import { Empty, Header, Skeleton } from '../components/ui';
import { flyToCart } from '../lib/motion';
import { describe, fitToMenu, linePrice } from '../lib/pricing';
import { sharePizza } from '../lib/share';
import { play } from '../lib/sound';
import { tap } from '../lib/telegram';
import { piecesFor, sendToBuilder } from '../store/builder';
import { useCart } from '../store/cart';
import { useFavorites } from '../store/favorites';
import { useMenu } from '../store/menu';
import { setOrigin, toast } from '../store/ui';

/** Sevimlini bugungi menyuga moslab, bo'laklarini quradi */
export function useFavorite(f: Favorite) {
  const menu = useMenu();
  return useMemo(() => { const { line, changed } = fitToMenu(menu, f.line); return { line, changed, pieces: piecesFor(menu, line), price: linePrice(menu, line) }; }, [menu, f]);
}
export function addFavorite(f: Favorite, v: ReturnType<typeof useFavorite>, host: Element) {
  tap('medium'); play('whoosh', 0.3);
  const im = host.querySelector<HTMLImageElement>('[data-photo]');
  if (im) flyToCart(im.src, im.closest('[data-pizza]')!.getBoundingClientRect());
  useCart.getState().put(v.line, v.pieces);
  toast(`${f.name} savatda`, 'ok', { photo: im?.src, to: '/cart', label: 'Ochish' });
}
export default function Favorites() {
  const { items, loaded, load } = useFavorites();
  useEffect(() => { void load(); }, []);
  return (
    <div className="page pb-10"><Header title="Sevimli pizzalarim" back="/profile" />
      {!loaded ? <Skeleton /> : !items.length ? <Empty title="Hali sevimli pizza yo‘q" text="Pizza yig‘ayotganda yurakchani bossangiz, u shu yerda saqlanadi." photo={<img src="/media/box-empty.webp" alt="" className="mb-4 w-[180px]" />} action={<Link to="/builder/custom" className="btn">Pizza yig‘ish</Link>} />
        : <ul className="space-y-2.5 px-4 pt-3">{items.map((f, i) => <Row key={f.id} f={f} i={i} />)}</ul>}
    </div>
  );
}
function Row({ f, i }: { f: Favorite; i: number }) {
  const menu = useMenu(), nav = useNavigate(), v = useFavorite(f), b = 'grid size-11 place-items-center rounded-full';
  const remove = async () => { tap('rigid'); try { await useFavorites.getState().remove(f.id); toast(`“${f.name}” olib tashlandi`); } catch (e) { toast((e as Error).message, 'error'); } };
  return (
    <li className="rise rounded-3xl bg-dough/93 p-3.5" style={{ animationDelay: `${Math.min(i, 6) * 45}ms` }}>
      <button type="button" className="flex w-full items-center gap-3.5 text-left" onClick={(e) => { sendToBuilder(v.line); setOrigin(e.currentTarget.querySelector('[data-pizza]')!); nav(`/builder/${v.line.base}`); }}>
        <span data-pizza className="w-[96px] shrink-0"><PizzaPhoto line={v.line} pieces={v.pieces} label="" /></span>
        <span className="min-w-0"><span className="block font-semibold">{f.name}</span><span className="mt-0.5 line-clamp-4 block text-[13px] leading-snug whitespace-pre-line text-ash">{describe(menu, v.line)}</span>{v.changed && <span className="mt-1 block text-[13px] text-gold">Ba’zi masalliqlar hozir yo‘q</span>}</span>
      </button>
      <div className="mt-2 flex items-center justify-between"><Price value={v.price} className="font-semibold text-gold tabular-nums" />
        <span className="flex gap-1.5"><button type="button" aria-label={`${f.name}: o‘chirish`} onClick={remove} className={`${b} bg-crust text-ash`}><Trash2 size={17} /></button><button type="button" aria-label={`${f.name}: do‘stga yuborish`} onClick={() => { tap(); void sharePizza(f.name, v.line); }} className={`${b} bg-crust`}><Share2 size={17} /></button><button type="button" aria-label={`${f.name}: savatga`} onClick={(e) => addFavorite(f, v, e.currentTarget.closest('li')!)} className={`${b} bg-ember text-ink`}><Plus size={21} strokeWidth={2.6} /></button></span>
      </div>
    </li>
  );
}
