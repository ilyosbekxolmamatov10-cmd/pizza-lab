import { formatUzs } from '@pizza-lab/shared';
import { useEffect, useRef, useState } from 'react';
import { isLite } from '../lib/perf';

/** Narx darhol yangi qiymatga "sanab" o'tadi. Matnni React emas, animatsiya yozadi. */
export function Price({ value, className = '' }: { value: number; className?: string }) {
  const el = useRef<HTMLSpanElement>(null), shown = useRef(value), [first] = useState(() => formatUzs(value));
  useEffect(() => {
    const from = shown.current, set = (v: number) => { shown.current = v; if (el.current) el.current.textContent = formatUzs(v); };
    if (from === value || isLite()) return set(value);
    let raf = 0;
    const t0 = performance.now(), step = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0) / 300)), e = 1 - (1 - k) ** 3;
      set(k === 1 ? value : Math.round((from + (value - from) * e) / 100) * 100);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <><span ref={el} aria-hidden className={className}>{first}</span><span className="sr-only" aria-live="polite">{formatUzs(value)}</span></>;
}
