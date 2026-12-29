import type { PizzaLine } from '@pizza-lab/shared';
import { useEffect, useState } from 'react';
import { PIECE_R, fnv1a, partId, type Half, type Piece } from './placementEngine';
import type { Menu } from './pricing';

/**
 * Suratlar public/ papkasida:
 *   pizza/dough-<xamir>.webp, sauce-<sous>.webp, cheese-<sous>.webp (sous ustidagi erigan pishloq), rim-<xamir>.webp (sous ustida turadigan chet)
 *   toppings/<kalit>.webp: yonma-yon bir nechta kvadrat ko'rinish yoki bitta kvadrat rasm
 * Har birining sm/ papkasida ro'yxatlar uchun kichik nusxasi bor.
 */
export type Quality = 'hi' | 'sm';
/** Qatlam surati pizza diametridan shuncha marta keng: oqib chiqqan pishloq kesilmaydi */
export const BLEED = 1.03;
/** Bo'lak surati atrofidagi soya uchun joy */
export const PIECE_PAD = 1.16;

export const assetOf = (menu: Menu, slug: string) => menu.by.get(slug)?.asset_key || slug;

const images = new Map<string, Promise<HTMLImageElement>>();
export function loadImage(src: string, fallback?: string): Promise<HTMLImageElement> {
  const known = images.get(src);
  if (known) return known;
  let p = new Promise<HTMLImageElement>((ok, fail) => {
    const im = new Image();
    im.onload = () => ok(im); im.onerror = () => fail(new Error(`Rasm yuklanmadi: ${src}`)); im.src = src;
  });
  if (fallback && fallback !== src) p = p.catch(() => loadImage(fallback));
  images.set(src, p);
  p.catch(() => images.delete(src)); // aloqa uzilgan bo'lsa keyin yana urinib ko'riladi
  return p;
}

export const layerUrl = (kind: 'dough' | 'sauce' | 'cheese' | 'rim', key: string, q: Quality) => `/pizza/${q === 'sm' ? 'sm/' : ''}${kind}-${key}.webp`;
/** mask: qatlamning faqat shu yarmi ko'rinadi */
export interface Paint { src: string; mask: Half | null }
export interface Look { dough: string; rim: string | null; sauce: Paint; sauce2: Paint | null; cheese: Paint | null; cheese2: Paint | null }
/**
 * Pizza qatlamlari. Chap yarmining sousi butun pizzaga yotadi, o'ngi boshqacha bo'lsa ustidan yarim qatlam tushadi:
 * shunda oddiy pizzada o'rtada chok ko'rinmaydi.
 */
export function lookOf(menu: Menu, l: Pick<PizzaLine, 'dough' | 'sauce' | 'half'>, pieces: readonly Piece[], q: Quality, hidden?: ReadonlySet<string>): Look {
  const dough = assetOf(menu, l.dough), left = assetOf(menu, l.sauce), right = assetOf(menu, l.half?.sauce ?? l.sauce), two = left !== right;
  const has = (h: Half) => pieces.some((p) => p.key === 'mozzarella' && p.half === h && !hidden?.has(partId(p.key, h, p.serving)));
  const L = has('left'), R = has('right'), cheese = (key: string, mask: Half | null): Paint => ({ src: layerUrl('cheese', key, q), mask });
  return {
    dough: layerUrl('dough', dough, q), rim: dough === 'cheese_crust' ? layerUrl('rim', 'cheese_crust', q) : null,
    sauce: { src: layerUrl('sauce', left, q), mask: null }, sauce2: two ? { src: layerUrl('sauce', right, q), mask: 'right' } : null,
    cheese: L ? cheese(left, R ? null : 'left') : null, cheese2: R && (two || !L) ? cheese(right, 'right') : null,
  };
}
export const paints = (k: Look): Paint[] => [{ src: k.dough, mask: null }, k.sauce, k.sauce2, k.cheese, k.cheese2, k.rim ? { src: k.rim, mask: null } : null].filter((p) => p !== null);
/** Admin yangi xamir yoki sous qo'shib, surat bermagan bo'lsa shular chiqadi */
export const layerFallback = (src: string) => src.replace(/dough-\w+/, 'dough-classic').replace(/(sauce|cheese)-\w+/, '$1-tomato');

export interface Sprite { url: string; n: number }
const BUILT_IN = new Set(Object.keys(PIECE_R));
const custom = new Map<string, Sprite>();
/** Surati yo'q yangi masalliq uchun rangli bo'lak */
function generic(key: string): Sprite {
  const h = fnv1a(key) % 360;
  return { n: 1, url: `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100"><path d="M50 13C70 11 88 28 86 50C89 70 70 88 50 86C29 89 12 71 14 50C11 29 30 12 50 13Z" fill="hsl(${h} 50% 52%)" stroke="hsl(${h} 55% 30%)" stroke-width="4"/><path d="M30 38C36 27 48 24 58 27" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="5" stroke-linecap="round"/></svg>`)}` };
}
export const isBuiltIn = (key: string) => BUILT_IN.has(key);
export const spriteNow = (key: string, q: Quality): Sprite => (BUILT_IN.has(key) ? { url: `/toppings/${q === 'sm' ? 'sm/' : ''}${key}.webp`, n: 6 } : custom.get(key) ?? generic(key));

export async function loadSprite(key: string, q: Quality): Promise<{ img: HTMLImageElement; n: number }> {
  if (!BUILT_IN.has(key) && !custom.has(key)) {
    const url = `/toppings/${key}.webp`;
    // Kvadratlar soni rasmning eni va bo'yidan bilinadi
    custom.set(key, await loadImage(url).then((im) => ({ url, n: Math.max(1, Math.round(im.naturalWidth / im.naturalHeight)) }), () => generic(key)));
  }
  const s = spriteNow(key, q);
  return { img: await loadImage(s.url), n: s.n };
}
export function useSprite(key: string, q: Quality = 'hi'): Sprite {
  const [, refresh] = useState(0);
  useEffect(() => {
    if (BUILT_IN.has(key) || custom.has(key)) return;
    let on = true;
    void loadSprite(key, q).then(() => { if (on) refresh((n) => n + 1); }, () => {});
    return () => { on = false; };
  }, [key, q]);
  return spriteNow(key, q);
}
export const spriteStyle = (s: Sprite, variant = 0) => ({
  backgroundImage: `url("${s.url}")`, backgroundSize: `${s.n * 100}% 100%`, backgroundPosition: `${s.n > 1 ? ((variant % s.n) / (s.n - 1)) * 100 : 0}% 0`,
});
