import type { PizzaLine } from '@pizza-lab/shared';
import { memo, useEffect, useState } from 'react';
import { bakePizza } from '../lib/bake';
import type { Piece } from '../lib/placementEngine';
import { useMenu } from '../store/menu';

interface Props { line: Pick<PizzaLine, 'dough' | 'sauce' | 'half'>; pieces: Piece[]; label: string; px?: number; className?: string; shadow?: boolean }
/** Tayyor pizza surati: bitta <img>. Ro'yxat, savat va kuzatuv uchun. */
export const PizzaPhoto = memo(function PizzaPhoto({ line, pieces, label, px = 480, className = '', shadow = true }: Props) {
  const menu = useMenu(), [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let on = true;
    bakePizza(menu, line, pieces, px).then((s) => { if (on) setSrc(s); }, () => {});
    return () => { on = false; };
  }, [menu, line, pieces, px]);
  return (
    <span role="img" aria-label={label} className={`relative block aspect-square ${className}`}>
      {shadow && <span className="pizza-shadow" />}
      {src ? <img src={src} alt="" data-photo className="layer fx-fade" /> : <span className="ghost pulse-dot" />}
    </span>
  );
});
