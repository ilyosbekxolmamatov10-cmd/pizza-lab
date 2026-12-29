/**
 * Masalliq joylashuvi: deterministik (FNV-1a + mulberry32), polar koordinatada oltin burchak spirali.
 * Koordinatalar pizza radiusiga nisbatan: markaz (0,0), chet 1.
 * Yangi porsiya mavjud bo'laklarga qarab joy topadi va ularni hech qachon siljitmaydi.
 * Har bir porsiya ikki yarmidan iborat: chap (x < 0) va o'ng (x > 0). Shuning uchun yarmini olib tashlaganda ikkinchisi joyida qoladi.
 * Mijoz ilovasi ham, serverdagi surat ham shu bitta algoritmdan foydalanadi.
 */
export type Half = 'left' | 'right';
export interface Piece { id: string; key: string; half: Half; serving: number; x: number; y: number; rot: number; r: number; variant: number; delay: number }

export const R_MIN = 0.15, R_MAX = 0.78, CRUST = 0.85;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

export function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
export function mulberry32(a: number): () => number {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface PlaceOptions {
  seed: string; key: string; pieceRadius: number; existing: readonly Piece[];
  /** Butun pizzaga bir porsiyadagi bo'laklar soni */
  count: number;
  /** Qaysi yarmiga nechanchi porsiya qo'yiladi. Ikkalasi berilsa butun pizzaga tarqaladi. */
  at: Partial<Record<Half, number>>;
}

export function placeServing({ seed, key, pieceRadius, existing, count, at }: PlaceOptions): Piece[] {
  const halves = (['left', 'right'] as const).filter((h) => at[h] !== undefined), whole = halves.length === 2;
  const rnd = mulberry32(fnv1a(`${seed}|${key}|${halves.map((h) => `${h}${at[h]}`).join('|')}`));
  const rMax = Math.min(R_MAX, CRUST - pieceRadius), offset = rnd() * Math.PI * 2;
  // Toq sonda ortiqcha bo'lak navbat bilan goh chapga, goh o'ngga tushadi
  const parity = (at.left ?? at.right ?? 0) % 2, order: Half[] = parity ? ['right', 'left'] : ['left', 'right'];
  const total = whole ? Math.max(2, count) : Math.max(1, Math.ceil(count / 2));
  const placed: Piece[] = [], made = { left: 0, right: 0 }, TRIES = 48;

  for (let i = 0; i < total; i++) {
    const half = whole ? order[i % 2]! : halves[0]!, sign = half === 'left' ? -1 : 1;
    let best = { x: 0, y: 0, score: -Infinity };
    for (let k = 0; k < TRIES; k++) {
      // Teng yuzali halqa: i-bo'lak o'z halqasidan boshlaydi, topilmasa butun spiral bo'ylab yuradi
      const slot = ((i + 0.5) / total + k * 0.618034) % 1;
      const r = Math.min(rMax, Math.max(R_MIN, Math.sqrt(R_MIN ** 2 + slot * (rMax ** 2 - R_MIN ** 2)) + (rnd() - 0.5) * 0.06));
      const a = offset + (i + k * total) * GOLDEN + (rnd() - 0.5) * 0.35;
      // Boshqa yarimga tushsa oynadagi aksi olinadi: radius o'zgarmaydi
      const x = sign * Math.abs(r * Math.cos(a)), y = r * Math.sin(a);
      // 1 dan katta: hech kimga tegmaydi. Bir xil masalliqlar orasi kengroq, turli qatlamlar biroz ustma-ust tushishi mumkin.
      let score = Infinity;
      for (const p of existing) score = Math.min(score, Math.hypot(p.x - x, p.y - y) / ((p.r + pieceRadius) * (p.key === key ? 1.05 : 0.8)));
      for (const p of placed) score = Math.min(score, Math.hypot(p.x - x, p.y - y) / (pieceRadius * 2 * 1.25));
      // Yarimga qo'yilgan bo'lak qo'shni yarimga oshib o'tmasin
      if (!whole) score = Math.min(score, Math.abs(x) / (pieceRadius * 0.8));
      if (score > best.score) best = { x, y, score };
      if (score >= 1) break;
    }
    placed.push({ id: `${key}:${half}:${at[half]}:${made[half]++}`, key, half, serving: at[half]!, x: best.x, y: best.y, rot: Math.round(rnd() * 360), r: pieceRadius, variant: Math.floor(rnd() * 6), delay: i * 22 });
  }
  return placed;
}

/** Bir porsiyaning bir yarmi: parvoz va animatsiyada shu belgi bilan ajratiladi */
export const partId = (key: string, half: Half, serving: number) => `${key}:${half}:${serving}`;

/** Faqat ko'rsatilgan porsiya yarimlari olinadi; qolgan bo'laklar o'z obyektlari bilan qoladi. */
export function removeServing(pieces: readonly Piece[], key: string, at: Partial<Record<Half, number>>): Piece[] {
  return pieces.filter((p) => p.key !== key || p.serving !== at[p.half]);
}

/** Bo'lak radiusi (pizza radiusiga nisbatan) */
export const PIECE_R: Record<string, number> = { mozzarella: 0.15, pepperoni: 0.145, chicken: 0.135, mushroom: 0.125, olive: 0.066, tomato_slice: 0.15, bell_pepper: 0.13, onion: 0.145 };

export interface ToppingInfo { asset: string; piecesPerServing: number }
/** Tayyor tarkibdan (retsept, savat, buyurtma) hamma bo'laklarni quradi */
export function buildPieces(seed: string, toppings: readonly { slug: string; left: number; right: number }[], info: (slug: string) => ToppingInfo | null): Piece[] {
  let pieces: Piece[] = [];
  for (const t of toppings) {
    const it = info(t.slug);
    if (!it) continue;
    const add = (at: PlaceOptions['at']) => { pieces = [...pieces, ...placeServing({ seed, key: t.slug, at, count: it.piecesPerServing, pieceRadius: PIECE_R[it.asset] ?? 0.1, existing: pieces })]; };
    const both = Math.min(t.left, t.right);
    for (let i = 0; i < both; i++) add({ left: i, right: i });
    for (let i = both; i < t.left; i++) add({ left: i });
    for (let i = both; i < t.right; i++) add({ right: i });
  }
  return pieces;
}
