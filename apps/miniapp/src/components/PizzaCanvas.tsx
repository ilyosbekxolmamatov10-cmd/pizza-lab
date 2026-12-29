import type { PizzaLine } from '@pizza-lab/shared';
import { memo, useEffect, useRef, useState, type CSSProperties } from 'react';
import { PIECE_PAD, assetOf, layerFallback, loadImage, lookOf, spriteStyle, useSprite, type Paint } from '../lib/art';
import { isLite } from '../lib/perf';
import { partId, type Piece } from '../lib/placementEngine';
import { useMenu } from '../store/menu';

const PieceView = memo(function PieceView({ p, asset, z, fresh }: { p: Piece; asset: string; z: number; fresh: boolean }) {
  const sprite = useSprite(asset), animate = useRef(fresh).current, w = p.r * PIECE_PAD;
  // --fx/--fy: markazgacha masofa, bo'lakning o'z o'lchamiga nisbatan foizda
  const style = {
    ...spriteStyle(sprite, p.variant), left: `${50 + p.x * 50}%`, top: `${50 + p.y * 50}%`, width: `${w * 100}%`, zIndex: z,
    '--rot': `${p.rot}deg`, '--delay': `${p.delay}ms`, '--fx': `${(-p.x / w) * 50}%`, '--fy': `${(-p.y / w) * 50}%`,
  } as CSSProperties;
  return <i className={`piece ${animate ? 'piece-new' : ''}`} style={style} />;
});

type Shown = Paint & { key: string; state: 'still' | 'in' | 'out' };
/** Bitta qatlam o'rni. Yangi surat yuklanib bo'lgach eskisining ustida ochiladi: sous yoyiladi, pishloq eriydi, olib tashlansa so'nadi. */
function Slot({ paint, fx }: { paint: Paint | null; fx: string }) {
  const key = paint ? `${paint.src}|${paint.mask ?? ''}` : '';
  const [stack, setStack] = useState<Shown[]>(paint ? [{ ...paint, key, state: 'still' }] : []);
  useEffect(() => {
    if (!paint) return setStack((s) => (isLite() ? [] : s.slice(-1).map((x) => ({ ...x, state: 'out' as const }))));
    let on = true;
    void loadImage(paint.src, layerFallback(paint.src)).then((im) => {
      if (!on) return;
      setStack((s) => {
        const top = s.at(-1);
        if (top?.key === key) return top.state === 'out' ? [{ ...top, state: 'still' }] : top.src === im.getAttribute('src') ? s : [{ ...top, src: im.getAttribute('src')! }];
        const next: Shown = { src: im.getAttribute('src')!, mask: paint.mask, key, state: isLite() ? 'still' : 'in' };
        return isLite() ? [next] : [...s.slice(-1).map((x) => ({ ...x, state: 'still' as const })), next];
      });
    }, () => {});
    return () => { on = false; };
  }, [key]);
  return stack.map((s) => (
    <img key={s.key} src={s.src} alt="" className={`layer ${s.mask ? `half-${s.mask}` : ''} ${s.state === 'in' ? fx : s.state === 'out' ? 'fx-out' : ''}`}
      onAnimationEnd={() => setStack((x) => (s.state === 'out' ? x.filter((y) => y.key !== s.key) : x.slice(-1).map((y) => ({ ...y, state: 'still' }))))} />
  ));
}

interface Props { line: Pick<PizzaLine, 'dough' | 'sauce' | 'half'>; pieces: Piece[]; scale?: number; hidden?: ReadonlySet<string>; label?: string }
/** Konstruktordagi jonli pizza: xamir → sous → pishloq → masalliqlar. Faqat transform, opacity va clip-path animatsiya qilinadi. */
export const PizzaCanvas = memo(function PizzaCanvas({ line, pieces, scale = 1, hidden, label }: Props) {
  const menu = useMenu(), mounted = useRef(false);
  useEffect(() => { mounted.current = true; }, []);
  const look = lookOf(menu, line, pieces, 'hi', hidden);
  return (
    <div role="img" aria-label={label ?? 'Pizza'} className="relative aspect-square w-full transition-transform duration-500 ease-[cubic-bezier(.3,1.5,.5,1)]" style={{ transform: `scale(${scale})` }}>
      <span className="pizza-shadow" />
      <Slot paint={{ src: look.dough, mask: null }} fx="fx-fade" />
      <Slot paint={look.sauce} fx="fx-spread" /><Slot paint={look.sauce2} fx="fx-spread" />
      <Slot paint={look.cheese} fx="fx-melt" /><Slot paint={look.cheese2} fx="fx-melt" />
      <Slot paint={look.rim ? { src: look.rim, mask: null } : null} fx="fx-fade" />
      {pieces.map((p) => hidden?.has(partId(p.key, p.half, p.serving)) ? null
        : <PieceView key={p.id} p={p} asset={assetOf(menu, p.key)} z={menu.by.get(p.key)?.layer_order ?? 10} fresh={mounted.current} />)}
    </div>
  );
});
