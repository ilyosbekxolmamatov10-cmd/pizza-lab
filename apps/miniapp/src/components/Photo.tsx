import { forwardRef, useState } from 'react';
import { isBuiltIn, spriteStyle, useSprite } from '../lib/art';

/** Masalliq kartasidagi surat: tayyorlarida chiroyli to'plam, adminda qo'shilganida o'z rasmi */
export const ToppingPhoto = forwardRef<HTMLDivElement, { asset: string; className?: string }>(function ToppingPhoto({ asset, className = '' }, ref) {
  const sprite = useSprite(asset);
  return (
    <div ref={ref} aria-hidden className={`aspect-square ${className}`}>
      {isBuiltIn(asset) ? <img src={`/toppings/card/${asset}.webp`} alt="" className="size-full" /> : <i className="block size-full bg-no-repeat" style={spriteStyle(sprite)} />}
    </div>
  );
});
/** Ichimlik va sous surati. Surati yo'q mahsulotda joy egallamaydi. */
export function ProductPhoto({ asset, className = '' }: { asset: string; className?: string }) {
  const [ok, setOk] = useState(true);
  return ok ? <img src={`/media/products/${asset}.webp`} alt="" loading="lazy" className={`object-contain ${className}`} onError={() => setOk(false)} /> : null;
}
