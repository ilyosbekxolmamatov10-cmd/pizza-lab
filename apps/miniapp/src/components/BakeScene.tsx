import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { duckMusic, play } from '../lib/sound';
import { buzz, tap, useBackButton } from '../lib/telegram';
import { holdBackdrop } from './Backdrop';
import { Steam } from './Steam';

const TOTAL = 2900, READY = 0.76;
const SPARKS = Array.from({ length: 11 }, (_, i) => ({ left: 12 + ((i * 37) % 74), top: 30 + ((i * 23) % 16), '--t': `${1.3 + ((i * 7) % 9) / 10}s`, '--d': `${(i * 0.17).toFixed(2)}s`, '--sx': `${((i * 29) % 60) - 26}px` }));

/**
 * Yig'ilgan pizza haqiqiy pechda pishadi: yassilanib olov yoniga kiradi, qizaradi, bug'lanib qaytib chiqadi.
 * Pizza savatga allaqachon qo'shilgan, shuning uchun sahnani istalgan payt bosib o'tkazib yuborsa bo'ladi.
 */
export function BakeScene({ photo, from, onDone }: { photo: string; from: DOMRect; onDone: (at: DOMRect) => void }) {
  const pizza = useRef<HTMLImageElement>(null), left = useRef(false), [ready, setReady] = useState(false);
  const finish = useCallback(() => {
    if (left.current) return;
    left.current = true;
    onDone(pizza.current!.getBoundingClientRect());
  }, [onDone]);
  useBackButton(finish);
  useLayoutEffect(() => {
    const el = pizza.current!, at = el.getBoundingClientRect(), size = at.width;
    // Birinchi kadr: pizza stolda qanday tursa, aynan o'sha joyda va o'lchamda
    const flat = `translate(${from.left + from.width / 2 - at.left - size / 2}px,${from.top + from.width / 2 - at.top - size / 2}px) perspective(1100px) rotateX(0deg) scale(${from.width / size})`;
    const inside = 'translate(0px,0px) perspective(1100px) rotateX(56deg) scale(1)', out = `translate(0px,${-size * 0.16}px) perspective(1100px) rotateX(0deg) scale(.96)`;
    // Xom ko'rinishdan tillarang pishgan ko'rinishga
    const raw = 'saturate(.7) brightness(1.07) contrast(.95)', hot = 'saturate(.95) brightness(.9) contrast(1)', done = 'saturate(1.14) brightness(1.03) contrast(1.04)';
    const a = el.animate([
      { transform: flat, filter: raw, easing: 'cubic-bezier(.4,0,.2,1)' }, { transform: inside, filter: raw, offset: 0.2 }, { transform: inside, filter: hot, offset: 0.45 },
      { transform: inside, filter: done, offset: READY - 0.04, easing: 'cubic-bezier(.3,0,.2,1.1)' }, { transform: out, filter: done, offset: 0.92 }, { transform: out, filter: done },
    ], { duration: TOTAL, fill: 'both' });
    a.onfinish = finish;
    return () => { a.onfinish = null; a.cancel(); };
  }, []);
  useLayoutEffect(() => { holdBackdrop(true); return () => holdBackdrop(false); }, []);
  useEffect(() => {
    const stop = play('sizzle', 0.7);
    duckMusic(TOTAL / 1000);
    const beats = [600, 1050, 1500].map((ms) => setTimeout(() => tap('light'), ms));
    const t = setTimeout(() => { setReady(true); play('ding', 0.5); buzz('success'); }, TOTAL * READY);
    return () => { stop(); clearTimeout(t); beats.forEach(clearTimeout); };
  }, []);
  return (
    <div role="button" tabIndex={0} aria-label="Pizza pishmoqda, o‘tkazib yuborish uchun bosing" onClick={finish} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') finish(); }} className="fx-fade absolute inset-0 z-50 overflow-hidden bg-ink">
      {/* Ekran past va keng bo'lsa (planshet, kompyuter) sahna tepaga suriladi: pizza yozuv ustiga tushmaydi */}
      <div aria-hidden className="absolute inset-x-0 aspect-[9/16]" style={{ top: 'min(0px, calc((100dvh - min(100vw, 520px) * 16 / 9) * .8))' }}>
        <img src="/media/scene-fire.webp" alt="" className="absolute inset-0 size-full" />
        <video src="/media/scene-fire.mp4" muted autoPlay loop playsInline preload="auto" disableRemotePlayback tabIndex={-1} className="absolute inset-0 size-full" />
        {SPARKS.map(({ left: l, top, ...v }, i) => <i key={i} className="spark" style={{ left: `${l}%`, top: `${top}%`, ...v } as CSSProperties} />)}
        <div className="absolute inset-x-0 -bottom-px h-[26%] bg-linear-to-t from-ink to-transparent" />
        <span className={`fire-glow transition-opacity duration-500 ${ready ? 'opacity-0!' : ''}`} />
        {/* Pol markazi suratning 57 foizida */}
        <div className="absolute top-[57%] left-1/2 aspect-square w-[80%] -translate-x-1/2 -translate-y-1/2">
          <span className="oven-shadow" style={{ animationDuration: `${TOTAL}ms` }} />
          <img ref={pizza} src={photo} alt="" className="absolute inset-0 size-full will-change-transform" />
          {ready && <Steam once className="-translate-y-[20%]" />}
        </div>
      </div>
      <div className="absolute inset-x-0 bottom-0 px-6 text-center" style={{ paddingBottom: 'calc(34px + var(--bottom))' }}>
        <p role="status" key={String(ready)} className="font-display rise on-photo text-[34px] leading-none font-bold">{ready ? 'Tayyor!' : 'Pishmoqda'}</p>
        <div className="mx-auto mt-5 h-1 w-44 overflow-hidden rounded-full bg-cream/20"><div className="bake-bar h-full rounded-full bg-gold" style={{ animationDuration: `${TOTAL * READY}ms` }} /></div>
        <p className="mt-4 text-[13.5px] text-cream/70">O‘tkazib yuborish uchun bosing</p>
      </div>
    </div>
  );
}
