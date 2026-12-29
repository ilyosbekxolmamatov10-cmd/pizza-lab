import { forwardRef, useImperativeHandle, useRef } from 'react';
import { spriteStyle, type Sprite } from '../lib/art';
import { isLite } from '../lib/perf';

export interface FlightHandle { fly: (sprite: Sprite, from: DOMRect, to: DOMRect, onLand: () => void) => void }
/** Kartadan pizza markaziga parvoz. React holatidan tashqarida, faqat GPU transform. */
export const FlightLayer = forwardRef<FlightHandle>(function FlightLayer(_p, ref) {
  const box = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => ({
    fly(sprite, from, to, onLand) {
      const host = box.current;
      if (isLite() || !host || host.childElementCount > 14) return onLand();
      const size = Math.min(from.width * 0.72, 66), o = host.getBoundingClientRect();
      const x0 = from.left + from.width / 2 - size / 2 - o.left, y0 = from.top + from.height / 2 - size / 2 - o.top;
      const dx = to.left + to.width / 2 - (from.left + from.width / 2), dy = to.top + to.height / 2 - (from.top + from.height / 2);
      let left = 4;
      [-1.4, -0.4, 0.5, 1.3].forEach((k, i) => {
        const el = document.createElement('i');
        Object.assign(el.style, spriteStyle(sprite, i), { position: 'absolute', left: `${x0}px`, top: `${y0}px`, width: `${size}px`, height: `${size}px`, willChange: 'transform' });
        host.appendChild(el);
        const a = el.animate([
          { transform: `translate(${k * 12}px,0) rotate(${k * 20}deg) scale(.8)`, opacity: 1, easing: 'cubic-bezier(.2,.7,.4,1)' },
          { transform: `translate(${dx * 0.5 + k * 34}px,${dy * 0.8 - 54}px) rotate(${150 + k * 60}deg) scale(1.35)`, opacity: 1, offset: 0.58, easing: 'cubic-bezier(.5,0,.8,.5)' },
          { transform: `translate(${dx + k * 9}px,${dy}px) rotate(${290 + k * 70}deg) scale(.8)`, opacity: 0.95 },
        ], { duration: 430, delay: i * 32, fill: 'both' });
        const done = () => { el.remove(); if (--left === 0) onLand(); };
        a.onfinish = done; a.oncancel = done;
      });
    },
  }), []);
  return <div ref={box} aria-hidden className="pointer-events-none fixed inset-0 z-50 overflow-hidden" />;
});
