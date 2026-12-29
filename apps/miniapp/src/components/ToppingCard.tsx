import { formatUzs, type CatalogItem, type PizzaLine } from '@pizza-lab/shared';
import { Check } from 'lucide-react';
import { memo, useRef, type ReactNode } from 'react';
import { layerFallback } from '../lib/art';
import { isLite } from '../lib/perf';
import type { Piece } from '../lib/placementEngine';
import type { Side } from '../store/builder';
import { ToppingPhoto } from './Photo';
import { PizzaPhoto } from './PizzaPhoto';
import { Stepper } from './Stepper';

interface Props { item: CatalogItem; asset: string; left: number; right: number; side: Side; onAdd: (item: CatalogItem, from: DOMRect) => void; onRemove: (slug: string) => void }
/** Suratning o'ziga bosish ham qo'shadi: eng katta nishon. Yarmi tanlangan bo'lsa miqdor va narx shu yarmi uchun. */
export const ToppingCard = memo(function ToppingCard({ item, asset, left, right, side, onAdd, onRemove }: Props) {
  const photo = useRef<HTMLDivElement>(null), counts = side === 'left' ? [left] : side === 'right' ? [right] : [left, right];
  const plus = item.is_available && counts.some((n) => n < item.max_count), used = counts.some((n) => n > 0), price = side === 'whole' ? item.price_uzs : item.price_uzs / 2;
  const add = () => {
    if (!isLite()) photo.current!.animate([{ transform: 'scale(1)' }, { transform: 'scale(.86)' }, { transform: 'scale(1.06)' }, { transform: 'scale(1)' }], { duration: 300, easing: 'ease-out' });
    onAdd(item, photo.current!.getBoundingClientRect());
  };
  return (
    <div className={`tray-card ${used ? 'tray-on' : ''} ${item.is_available ? '' : 'opacity-50'}`}>
      <button type="button" tabIndex={-1} aria-hidden disabled={!plus} onClick={add} className="mx-auto -mt-5 block"><ToppingPhoto ref={photo} asset={asset} className="tray-photo" /></button>
      <div className="mt-0.5 truncate text-[14px] leading-tight font-semibold">{item.name_uz}</div>
      <div className="mt-0.5 mb-2 text-[12.5px] whitespace-nowrap text-gold tabular-nums">{item.is_available ? `+${formatUzs(price)}` : 'Hozir yo‘q'}</div>
      <div className="mt-auto"><Stepper name={item.name_uz} text={counts.every((n) => n === counts[0]) ? counts[0]! : `${left} | ${right}`} minus={used} plus={plus} onMinus={() => onRemove(item.slug)} onPlus={add} /></div>
    </div>
  );
});

function PickCard({ on, disabled, onPick, photo, name, note, price }: { on: boolean; disabled?: boolean; onPick: () => void; photo: ReactNode; name: string; note: string; price: string }) {
  return (
    <button type="button" role="radio" aria-checked={on} disabled={disabled} onClick={onPick} className={`tray-card w-auto! min-w-[106px] flex-1! px-1.5! disabled:opacity-50 ${on ? 'tray-on' : ''}`}>
      <span className="relative mx-auto -mt-5 block">{photo}{on && <span className="absolute right-0 bottom-0 grid size-7 place-items-center rounded-full bg-ember text-ink"><Check size={17} strokeWidth={3} /></span>}</span>
      <span className="mt-1.5 block text-[14px] leading-tight font-semibold">{name}</span>
      <span className="mt-1 line-clamp-2 block text-[12px] leading-snug text-ash">{note}</span>
      <span className="mt-auto block pt-1.5 text-[12.5px] whitespace-nowrap text-gold tabular-nums">{price}</span>
    </button>
  );
}
/** Xamir va sous tanlovi: haqiqiy surati bilan */
export const OptionCard = ({ item, src, on, half, onPick }: { item: CatalogItem; src: string; on: boolean; half?: boolean; onPick: () => void }) => (
  <PickCard on={on} disabled={!item.is_available} onPick={onPick} name={item.name_uz} note={item.is_available ? item.description_uz : 'Hozir yo‘q'} price={item.price_uzs ? `+${formatUzs(item.price_uzs / (half ? 2 : 1))}` : 'Narxga kiradi'}
    photo={<img src={src} alt="" onError={(e) => { const f = layerFallback(src); if (!e.currentTarget.src.endsWith(f)) e.currentTarget.src = f; }} className="tray-photo" />} />
);
/** Tanlangan yarmiga butun retseptni bir bosishda qo'yish */
export const RecipeCard = ({ item, line, pieces, on, onPick }: { item: CatalogItem; line: PizzaLine; pieces: Piece[]; on: boolean; onPick: () => void }) => (
  <button type="button" aria-pressed={on} onClick={onPick} className={`tray-card ${on ? 'tray-on' : ''}`}>
    <span className="mx-auto -mt-5 block"><PizzaPhoto className="tray-photo" line={line} pieces={pieces} label="" /></span>
    <span className="mt-2 block text-[14px] leading-tight font-semibold">{item.name_uz}</span>
    <span className="mt-1 line-clamp-3 block text-[12px] leading-snug text-ash">{item.description_uz}</span>
    <span className={`mt-auto block pt-1.5 text-[13px] font-semibold ${on ? 'text-gold' : 'text-ember'}`}>{on ? 'Tanlandi' : 'Shu yarmiga'}</span>
  </button>
);
