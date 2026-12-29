import type { PizzaLine } from '@pizza-lab/shared';
import { BLEED, PIECE_PAD, assetOf, layerFallback, loadImage, loadSprite, lookOf, paints } from './art';
import type { Half, Piece } from './placementEngine';
import type { Menu } from './pricing';

const cache = new Map<string, Promise<string>>();
const LIMIT = 60;
type Painted = Pick<PizzaLine, 'dough' | 'sauce' | 'half'>;

/**
 * Butun pizzani bitta suratga "pishiradi". Ro'yxat, savat va kuzatuvda 30 ta alohida element o'rniga
 * bitta rasm turadi, shuning uchun kuchsiz telefonda ham silliq suriladi.
 */
export function bakePizza(menu: Menu, line: Painted, pieces: readonly Piece[], px = 480): Promise<string> {
  const key = [px, assetOf(menu, line.dough), assetOf(menu, line.sauce), line.half ? assetOf(menu, line.half.sauce) : '', ...pieces.map((p) => `${p.id}@${p.x.toFixed(3)},${p.y.toFixed(3)}`)].join('|');
  const ready = cache.get(key);
  if (ready) return ready;
  const job = draw(menu, line, pieces, px);
  cache.set(key, job);
  job.catch(() => cache.delete(key));
  if (cache.size > LIMIT) {
    const [old, url] = cache.entries().next().value!;
    cache.delete(old);
    void url.then((u) => setTimeout(() => URL.revokeObjectURL(u), 10_000), () => {});
  }
  return job;
}
const canvas = (px: number) => { const c = document.createElement('canvas'); c.width = c.height = px; const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; return { c, g }; };
function halfOf(im: HTMLImageElement, half: Half, px: number): HTMLCanvasElement {
  const { c, g } = canvas(px), fade = g.createLinearGradient(px * 0.488, 0, px * 0.512, 0);
  g.drawImage(im, 0, 0, px, px);
  fade.addColorStop(half === 'left' ? 0 : 1, '#000'); fade.addColorStop(half === 'left' ? 1 : 0, 'rgb(0 0 0 / 0)');
  g.globalCompositeOperation = 'destination-in'; g.fillStyle = fade; g.fillRect(0, 0, px, px);
  return c;
}

async function draw(menu: Menu, line: Painted, pieces: readonly Piece[], px: number): Promise<string> {
  const q = px > 520 ? 'hi' : 'sm', layers = paints(lookOf(menu, line, pieces, q)), keys = [...new Set(pieces.map((p) => p.key))];
  const [images, sprites] = await Promise.all([
    Promise.all(layers.map((l) => loadImage(l.src, layerFallback(l.src)))),
    Promise.all(keys.map(async (k) => [k, await loadSprite(assetOf(menu, k), q)] as const)),
  ]);
  const art = new Map(sprites), order = (k: string) => menu.by.get(k)?.layer_order ?? 10, { c, g } = canvas(px);
  layers.forEach((l, i) => g.drawImage(l.mask ? halfOf(images[i]!, l.mask, px) : images[i]!, 0, 0, px, px));
  const R = px / 2 / BLEED;
  for (const p of [...pieces].sort((a, b) => order(a.key) - order(b.key))) {
    const { img, n } = art.get(p.key)!, s = img.naturalHeight, w = p.r * 2 * R * PIECE_PAD;
    g.setTransform(1, 0, 0, 1, px / 2 + p.x * R, px / 2 + p.y * R);
    g.rotate((p.rot * Math.PI) / 180);
    g.drawImage(img, (p.variant % n) * s, 0, s, s, -w / 2, -w / 2, w, w);
  }
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/webp', 0.9));
  if (!blob) throw new Error('Rasm tayyorlanmadi');
  return URL.createObjectURL(blob);
}
