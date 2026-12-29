import type { CSSProperties } from 'react';
/** Issiq pizza ustidan ko'tarilayotgan haqiqiy bug'. `once`: bir marta, bo'lmasa to'xtovsiz. */
const PUFFS = [[30, 1, 0, -14], [52, 2, 0.5, 8], [70, 3, 1.1, 18], [42, 4, 1.7, -8]] as const;
export function Steam({ once, className = '' }: { once?: boolean; className?: string }) {
  return (
    <span aria-hidden className={`steam-box pointer-events-none absolute inset-0 ${className}`}>
      {PUFFS.map(([left, n, delay, sx]) => <img key={n} src={`/media/steam-${n}.webp`} alt="" className={once ? 'steam' : 'steam steam-loop'} style={{ left: `${left}%`, '--d': `${once ? delay * 0.22 : delay}s`, '--sx': `${sx}px` } as CSSProperties} />)}
    </span>
  );
}
