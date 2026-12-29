import { create } from 'zustand';

/**
 * Yengil rejim: video o'rniga surat, parvoz va aylanishlar o'chadi.
 * Telegram Android UA'da kuchsiz qurilmaga "LOW" sinfini yozadi; qolganlarini ishlash paytida o'lchaymiz.
 */
const net = (navigator as { connection?: { saveData?: boolean } }).connection;
const initial = /;\s*LOW\)/.test(navigator.userAgent) || (navigator.hardwareConcurrency ?? 8) <= 2 || !!net?.saveData
  || matchMedia('(prefers-reduced-motion: reduce)').matches || sessionStorage.getItem('lite') === '1';

export const usePerf = create<{ lite: boolean }>(() => ({ lite: initial }));
export const isLite = () => usePerf.getState().lite;
const mark = () => document.documentElement.classList.toggle('lite', isLite());
mark(); usePerf.subscribe(mark);

export const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 0;
let probed = false;
/** Video yurganda ~1.5 soniya kadrlarni o'lchaydi: 33 fps dan past bo'lsa yengil rejimga o'tadi. */
export function probeFps() {
  if (probed || isLite()) return;
  probed = true;
  const gaps: number[] = [];
  let last = 0;
  const tick = (t: number) => {
    // Ilova fonga o'tgan bo'lsa o'lchov yaroqsiz
    if (document.hidden) { probed = false; return; }
    if (last && t - last < 250) gaps.push(t - last);
    last = t;
    if (gaps.length < 90) return void requestAnimationFrame(tick);
    if (median(gaps) > 30) { sessionStorage.setItem('lite', '1'); usePerf.setState({ lite: true }); }
  };
  setTimeout(() => requestAnimationFrame(tick), 1200);
}
