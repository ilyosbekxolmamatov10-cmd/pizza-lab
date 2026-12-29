import { existsSync } from 'node:fs';
import sharp, { type OverlayOptions } from 'sharp';
import type { CatalogItem, PizzaLine } from '@pizza-lab/shared';
import { buildPieces } from '@pizza-lab/shared/placement';
import type { Q } from '../db';
import { ROOT } from '../env';

/** Mijoz yig'gan pizzaning surati: ilovadagi qatlamlar va o'sha joylashuv algoritmi bilan, stol ustida. */
const PUB = `${ROOT}apps/miniapp/public`;
const SIZE = 1080, R = 462, LAYER = Math.round(2 * R * 1.03), AT = Math.round((SIZE - LAYER) / 2), PAD = 1.16;
type Line = Pick<PizzaLine, 'base' | 'dough' | 'sauce' | 'half' | 'toppings'>;

const files = new Map<string, Promise<Buffer>>();
const once = (key: string, make: () => Promise<Buffer>) => {
  let p = files.get(key);
  if (!p) { p = make(); files.set(key, p); p.catch(() => files.delete(key)); }
  return p;
};
const file = (rel: string, fallback: string) => (existsSync(`${PUB}/${rel}`) ? `${PUB}/${rel}` : `${PUB}/${fallback}`);
const layer = (kind: string, key: string, fallback: string) => { const f = file(`pizza/${kind}-${key}.webp`, `pizza/${kind}-${fallback}.webp`); return once(`layer:${f}`, () => sharp(f).resize(LAYER, LAYER).png({ compressionLevel: 1 }).toBuffer()); };
/** Stol suratidan un halqasi markazda turgan kvadrat va pizza soyasi */
const table = () => once('table', () => sharp(`${PUB}/media/scene-table.webp`).extract({ left: 0, top: 126, width: 720, height: 720 }).resize(SIZE, SIZE)
  .composite([{ input: Buffer.from(`<svg width="${SIZE}" height="${SIZE}"><defs><radialGradient id="s"><stop offset=".84" stop-opacity=".85"/><stop offset="1" stop-opacity="0"/></radialGradient></defs><circle cx="${SIZE / 2}" cy="${SIZE / 2 + 12}" r="${R * 1.12}" fill="url(#s)"/></svg>`) }]).png({ compressionLevel: 1 }).toBuffer());
/** Yarim-yarimda qatlamning faqat bir yarmi: chegarasi yumshoq */
const cut = async (img: Buffer, half: 'left' | 'right') => sharp(img).composite([{ blend: 'dest-in', input: Buffer.from(`<svg width="${LAYER}" height="${LAYER}"><defs><linearGradient id="g"><stop offset=".488" stop-color="#fff" stop-opacity="${half === 'left' ? 1 : 0}"/><stop offset=".512" stop-color="#fff" stop-opacity="${half === 'left' ? 0 : 1}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`) }]).png({ compressionLevel: 1 }).toBuffer();
const cell = (key: string, variant: number, w: number) => once(`cell:${key}:${variant}:${w}`, async () => {
  const f = `${PUB}/toppings/${key}.webp`, { width = 0, height = 1 } = await sharp(f).metadata(), n = Math.max(1, Math.round(width / height));
  return sharp(f).extract({ left: (variant % n) * height, top: 0, width: height, height }).resize(w, w).png({ compressionLevel: 1 }).toBuffer();
});

const ready = new Map<string, Promise<Buffer>>();
export function pizzaPhoto(q: Q, line: Line): Promise<Buffer> {
  const key = JSON.stringify([line.base, line.dough, line.sauce, line.half ?? null, line.toppings]);
  let p = ready.get(key);
  if (!p) {
    p = draw(q, line);
    ready.set(key, p);
    p.catch(() => ready.delete(key));
    if (ready.size > 40) ready.delete(ready.keys().next().value!);
  }
  return p;
}

async function draw(q: Q, line: Line): Promise<Buffer> {
  const slugs = [line.dough, line.sauce, line.half?.sauce ?? line.sauce, ...line.toppings.map((t) => t.slug)];
  const items = new Map((await q.query<CatalogItem>('SELECT slug,asset_key,pieces_per_serving,layer_order FROM catalog_items WHERE slug = ANY($1)', [slugs])).map((i) => [i.slug, i]));
  const asset = (s: string) => items.get(s)?.asset_key || s;
  const cheese = line.toppings.find((t) => t.slug === 'mozzarella') ?? { left: 0, right: 0 };
  const sauce = { left: asset(line.sauce), right: asset(line.half?.sauce ?? line.sauce) }, dough = asset(line.dough);

  const layers: Buffer[] = [await layer('dough', dough, 'classic')];
  const put = async (kind: 'sauce' | 'cheese', left: boolean, right: boolean) => {
    if (left && right && sauce.left === sauce.right) return void layers.push(await layer(kind, sauce.left, 'tomato'));
    if (left) layers.push(await cut(await layer(kind, sauce.left, 'tomato'), 'left'));
    if (right) layers.push(await cut(await layer(kind, sauce.right, 'tomato'), 'right'));
  };
  await put('sauce', true, true);
  await put('cheese', cheese.left > 0, cheese.right > 0);
  if (dough === 'cheese_crust') layers.push(await layer('rim', 'cheese_crust', 'cheese_crust'));

  const pieces = buildPieces(line.base, line.toppings, (s) => { const it = items.get(s); return it ? { asset: asset(s), piecesPerServing: it.pieces_per_serving } : null; })
    .filter((p) => existsSync(`${PUB}/toppings/${asset(p.key)}.webp`))
    .sort((a, b) => (items.get(a.key)?.layer_order ?? 0) - (items.get(b.key)?.layer_order ?? 0));
  const placed = await Promise.all(pieces.map(async (p): Promise<OverlayOptions> => {
    const { data, info } = await sharp(await cell(asset(p.key), p.variant, Math.round(p.r * 2 * R * PAD))).rotate(p.rot, { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png({ compressionLevel: 1 }).toBuffer({ resolveWithObject: true });
    return { input: data, left: Math.round(SIZE / 2 + p.x * R - info.width / 2), top: Math.round(SIZE / 2 + p.y * R - info.height / 2) };
  }));
  return sharp(await table()).composite([...layers.map((input) => ({ input, left: AT, top: AT })), ...placed]).jpeg({ quality: 84, progressive: true }).toBuffer();
}
