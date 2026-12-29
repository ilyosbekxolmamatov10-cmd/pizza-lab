import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { probeFps, usePerf } from '../lib/perf';
import { onActiveChange } from '../lib/telegram';

type Scene = 'home' | 'table' | 'oven';
interface Look { scene: Scene; live: boolean; dim: number }
/** Har bo'limga o'z foni. Matn ko'p sahifalarda video emas, xiralashtirilgan surat: o'qish oson, batareya tejaladi. */
function lookFor(path: string): Look {
  if (path === '/') return { scene: 'home', live: true, dim: 0 };
  if (path.startsWith('/builder') || path.startsWith('/p/')) return { scene: 'table', live: true, dim: 0 };
  if (/^\/orders\/\d+/.test(path)) return { scene: 'oven', live: true, dim: 0 };
  if (path === '/orders') return { scene: 'oven', live: false, dim: 0.45 };
  if (path === '/news' || path === '/profile') return { scene: 'home', live: false, dim: 0.52 };
  return { scene: 'table', live: false, dim: 0.42 };
}
/** Surat 9:16 va kenglik bo'yicha to'ladi. Siljish: stol markazi pizza ostiga, pech og'zi ekran tepasiga to'g'ri kelsin. */
export const SHIFT: Record<Scene, string> = { home: 'none', table: 'translateY(-10%)', oven: 'translateY(-16%)' };

let scrim: HTMLDivElement | null = null;
/** Sahifa surilganda fonni qoraytirish: faqat opacity, qayta chizishsiz */
export const setScrim = (v: number) => { if (scrim) scrim.style.opacity = v.toFixed(3); };

let loop: HTMLVideoElement | null = null, held = false;
/**
 * Pech sahnasi ochiq paytda fon videosi yashirinadi, o'rnida surati qoladi. O'lchangan: ekranda ikkita video tursa
 * (biri to'xtatilgan bo'lsa ham) Chrome butun ilovani 30 kadrga tushiradi va sahnadan keyin ham qaytarmaydi.
 */
export function holdBackdrop(on: boolean) {
  held = on;
  if (!loop) return;
  loop.style.display = on ? 'none' : '';
  if (on) loop.pause(); else void loop.play().catch(() => {});
}

export function Backdrop() {
  const { pathname } = useLocation(), look = lookFor(pathname), lite = usePerf((s) => s.lite);
  // Yangi fon eskisining ustida ochiladi, keyin eskisi olib tashlanadi
  const [scenes, setScenes] = useState<Scene[]>([look.scene]);
  if (scenes.at(-1) !== look.scene) setScenes([...scenes.filter((s) => s !== look.scene).slice(-1), look.scene]);
  useEffect(() => {
    const t = setTimeout(() => setScenes((s) => s.slice(-1)), 700);
    return () => clearTimeout(t);
  }, [look.scene]);
  useEffect(() => { setScrim(look.dim); }, [pathname, look.dim]);
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden bg-ink">
      {scenes.map((s) => (
        // Jonli fon joyi pizzaga moslangan; matnli sahifalarda surat butun ekranni qoplaydi
        <div key={s} className={`fx-fade absolute inset-x-0 top-0 ${look.live || s !== look.scene ? 'aspect-[9/16]' : 'h-full'}`} style={{ transform: look.live || s !== look.scene ? SHIFT[s] : 'none' }}>
          <img src={`/media/scene-${s}.webp`} alt="" className="absolute inset-0 size-full object-cover" />
          {!lite && look.live && s === look.scene && <Loop scene={s} />}
          {look.live && <div className="absolute inset-x-0 -bottom-px h-[30%] bg-linear-to-t from-ink to-transparent" />}
        </div>
      ))}
      <div ref={(el) => { scrim = el; }} className="absolute inset-0 bg-ink transition-opacity duration-300" style={{ opacity: look.dim }} />
    </div>
  );
}

function Loop({ scene }: { scene: Scene }) {
  const ref = useRef<HTMLVideoElement>(null), [on, setOn] = useState(false);
  useEffect(() => {
    const v = ref.current!;
    loop = v; v.muted = true; // iOS ovozsiz bo'lmasa o'zi boshlamaydi
    const play = () => { if (!document.hidden && !held) v.play().catch(() => {}); };
    play();
    const forget = onActiveChange((active) => { if (active) play(); else v.pause(); });
    // Quvvat tejash rejimida avtomatik boshlanmasa, birinchi teginishda boshlanadi
    document.addEventListener('touchend', play, { once: true, passive: true });
    return () => { if (loop === v) loop = null; forget(); document.removeEventListener('touchend', play); v.pause(); v.removeAttribute('src'); v.load(); };
  }, []);
  return <video ref={ref} src={`/media/scene-${scene}.mp4`} muted loop playsInline autoPlay preload="auto" disableRemotePlayback tabIndex={-1}
    onPlaying={() => { setOn(true); probeFps(); }} className={`absolute inset-0 size-full transition-opacity duration-500 ${on ? 'opacity-100' : 'opacity-0'}`} />;
}
