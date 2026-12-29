import { describe, expect, it } from 'vitest';
import { CRUST, R_MAX, R_MIN, buildPieces, placeServing, removeServing, type Half, type Piece } from './placementEngine';

/** Butun yoki yarim porsiya qo'shadi; keyingi raqamni o'zi topadi */
const next = (ps: Piece[], key: string, h: Half) => ps.reduce((m, p) => (p.key === key && p.half === h ? Math.max(m, p.serving + 1) : m), 0);
const add = (ps: Piece[], key: string, halves: Half[] = ['left', 'right'], count = 6, pieceRadius = 0.1, seed = 's') =>
  [...ps, ...placeServing({ seed, key, count, pieceRadius, existing: ps, at: Object.fromEntries(halves.map((h) => [h, next(ps, key, h)])) })];
const keys = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], n = (ps: Piece[], h: Half) => ps.filter((p) => p.half === h).length;

describe('placementEngine', () => {
  it('deterministik', () => expect(add(add([], 'a'), 'b', ['left'])).toEqual(add(add([], 'a'), 'b', ['left'])));
  it('to‘la pizzada ham 0.15–0.78 oralig‘ida va chetga chiqmaydi', () => {
    for (let s = 0; s < 40; s++) {
      let ps: Piece[] = [];
      for (let k = 0; k < 3; k++) for (const key of keys) ps = add(ps, key, ['left', 'right'], 7, 0.13, `seed${s}`);
      for (const p of ps) { const r = Math.hypot(p.x, p.y); expect(r).toBeGreaterThanOrEqual(R_MIN - 1e-9); expect(r).toBeLessThanOrEqual(R_MAX + 1e-9); expect(r + p.r).toBeLessThanOrEqual(CRUST + 1e-9); }
    }
  });
  it('bitta masalliqning bo‘laklari ustma-ust tushmaydi', () => {
    for (let s = 0; s < 100; s++) {
      const ps = add(add([], 'a', undefined, 7, 0.13, `q${s}`), 'a', undefined, 7, 0.13, `q${s}`);
      for (const p of ps) for (const q of ps) if (p !== q) expect(Math.hypot(p.x - q.x, p.y - q.y) / (p.r + q.r)).toBeGreaterThan(0.72);
    }
  });
  it('butun porsiya ikki yarmiga teng tarqaladi, toq bo‘lak navbat bilan', () => {
    const one = add([], 'a', undefined, 7), two = add(one, 'a', undefined, 7);
    expect([n(one, 'left'), n(one, 'right'), n(two, 'left'), n(two, 'right')]).toEqual([4, 3, 7, 7]);
    for (const p of two) expect(Math.sign(p.x)).toBe(p.half === 'left' ? -1 : 1);
  });
  it('yarim porsiya faqat o‘z yarmida va chiziqdan oshmaydi', () => {
    for (let s = 0; s < 60; s++) {
      const ps = add([], 'a', ['right'], 7, 0.14, `h${s}`);
      expect(ps).toHaveLength(4);
      for (const p of ps) expect(p.x).toBeGreaterThan(p.r * 0.6);
    }
  });
  it('minus faqat ko‘rsatilgan yarmini oladi, boshqalar siljimaydi', () => {
    const before = add(add(add([], 'a'), 'b'), 'a');
    const whole = removeServing(before, 'a', { left: 1, right: 1 });
    expect(whole).toHaveLength(12);
    const half = removeServing(whole, 'a', { left: 0 });
    expect([n(half, 'left'), n(half, 'right')]).toEqual([3, 6]);
    for (const p of half) expect(before).toContain(p);
  });
  it('tarkibdan qurish: umumiy, chap va o‘ng porsiyalar', () => {
    const ps = buildPieces('s', [{ slug: 'olive', left: 2, right: 1 }, { slug: 'yoq', left: 1, right: 1 }], (s) => (s === 'olive' ? { asset: 'olive', piecesPerServing: 8 } : null));
    expect([n(ps, 'left'), n(ps, 'right')]).toEqual([8, 4]);
    expect(new Set(ps.map((p) => p.id)).size).toBe(ps.length);
  });
});
