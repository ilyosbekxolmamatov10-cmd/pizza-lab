import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { tap } from '../lib/telegram';
import { useBasePizzas } from '../lib/useBasePizzas';
import { setOrigin } from '../store/ui';
import { PizzaPhoto } from './PizzaPhoto';

const seenNow = () => new Set((sessionStorage.getItem('seen') ?? '').split(','));
/** Instagram Stories kabi: ko'rilgan pizzaning halqasi so'nadi */
export function StoriesBar() {
  const nav = useNavigate(), pizzas = useBasePizzas(), [seen] = useState(seenNow);
  return (
    <div className="no-bar flex gap-3 overflow-x-auto px-4 pt-1 pb-2">
      {pizzas.map(({ item, line, pieces }, i) => (
        <button key={item.slug} type="button" className="rise w-[78px] shrink-0 text-center transition-transform active:scale-95" style={{ animationDelay: `${i * 45}ms` }}
          onClick={(e) => { tap(); sessionStorage.setItem('seen', [...seen, item.slug].join(',')); setOrigin(e.currentTarget.querySelector('[data-pizza]')!); nav(`/builder/${item.slug}`); }}>
          <span className={`block rounded-full p-[2.5px] ${seen.has(item.slug) ? 'bg-cream/30' : 'ring-story'}`}>
            <span className="block rounded-full bg-ink p-[3px]"><span data-pizza className="block"><PizzaPhoto line={line} pieces={pieces} px={240} shadow={false} label={item.name_uz} /></span></span>
          </span>
          <span className="on-photo mt-1.5 block text-[12px] leading-tight font-medium text-balance">{item.name_uz}</span>
        </button>
      ))}
    </div>
  );
}
