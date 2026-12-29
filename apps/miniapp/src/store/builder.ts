import type { PizzaLine } from '@pizza-lab/shared';
import { create } from 'zustand';
import { assetOf } from '../lib/art';
import { PIECE_R, buildPieces, partId, placeServing, removeServing, type Half, type Piece, type PlaceOptions } from '../lib/placementEngine';
import { defaultPizza, tidy, type Menu } from '../lib/pricing';

export type Side = 'whole' | Half;
/** Retsept, savat yoki buyurtmadan bo'laklarni qurish */
export const piecesFor = (menu: Menu, l: PizzaLine): Piece[] =>
  buildPieces(l.base, l.toppings, (slug) => { const it = menu.by.get(slug); return it ? { asset: assetOf(menu, slug), piecesPerServing: it.pieces_per_serving } : null; });
export const countsOf = (l: PizzaLine, slug: string) => l.toppings.find((t) => t.slug === slug) ?? { slug, left: 0, right: 0 };

/** Boshqa sahifadan tayyor pizzani konstruktorga uzatish: sevimlilar, do'st yuborgan pizza */
let handoff: PizzaLine | null = null;
export const sendToBuilder = (l: PizzaLine) => { handoff = l; };
export const takeHandoff = () => { const l = handoff; handoff = null; return l; };

interface BuilderState {
  line: PizzaLine | null; pieces: Piece[]; editId?: string; side: Side;
  open: (line: PizzaLine, pieces: Piece[], editId?: string) => void;
  setSide: (side: Side) => void;
  patch: (p: Partial<Pick<PizzaLine, 'size_cm' | 'dough'>>) => void;
  setSauce: (sauce: string) => void;
  /** Qo'yilgan porsiya yarimlarining belgilari; joy bo'lmasa null */
  add: (menu: Menu, slug: string) => string[] | null;
  remove: (slug: string) => void;
  /** Tanlangan yarmiga tayyor pizza retseptini qo'yadi */
  fillHalf: (menu: Menu, base: string) => void;
}
const withCount = (l: PizzaLine, slug: string, left: number, right: number): PizzaLine => tidy({
  ...l, toppings: l.toppings.some((t) => t.slug === slug) ? l.toppings.map((t) => (t.slug === slug ? { slug, left, right } : t)) : [...l.toppings, { slug, left, right }],
});

export const useBuilder = create<BuilderState>((set, get) => ({
  line: null, pieces: [], side: 'whole',
  open: (line, pieces, editId) => set({ line, pieces, editId, side: 'whole' }),
  setSide: (side) => set({ side }),
  patch: (p) => set((s) => ({ line: s.line && { ...s.line, ...p } })),
  setSauce: (sauce) => set(({ line, side }) => {
    if (!line) return {};
    const other = line.half ?? { base: line.base, sauce: line.sauce };
    if (side === 'whole') return { line: tidy({ ...line, sauce, half: line.half && { ...line.half, sauce } }) };
    return { line: tidy(side === 'left' ? { ...line, sauce, half: other } : { ...line, half: { ...other, sauce } }) };
  }),
  add: (menu, slug) => {
    const { line, pieces, side } = get(), it = menu.by.get(slug);
    if (!line || !it?.is_available) return null;
    const n = countsOf(line, slug), at: PlaceOptions['at'] = {};
    if (side !== 'right' && n.left < it.max_count) at.left = n.left;
    if (side !== 'left' && n.right < it.max_count) at.right = n.right;
    const halves = Object.entries(at) as [Half, number][];
    if (!halves.length) return null;
    const fresh = placeServing({ seed: line.base, key: slug, at, count: it.pieces_per_serving, pieceRadius: PIECE_R[assetOf(menu, slug)] ?? 0.1, existing: pieces });
    set({ pieces: [...pieces, ...fresh], line: withCount(line, slug, n.left + (at.left === undefined ? 0 : 1), n.right + (at.right === undefined ? 0 : 1)) });
    return halves.map(([h, serving]) => partId(slug, h, serving));
  },
  remove: (slug) => set(({ line, pieces, side }) => {
    if (!line) return {};
    const n = countsOf(line, slug), at: PlaceOptions['at'] = {};
    if (side !== 'right' && n.left > 0) at.left = n.left - 1;
    if (side !== 'left' && n.right > 0) at.right = n.right - 1;
    return { pieces: removeServing(pieces, slug, at), line: withCount(line, slug, at.left ?? n.left, at.right ?? n.right) };
  }),
  fillHalf: (menu, base) => set(({ line, pieces, side }) => {
    const r = defaultPizza(menu, base);
    if (!line || !r || side === 'whole') return {};
    let next = pieces.filter((p) => p.half !== side), l: PizzaLine = { ...line, toppings: line.toppings.map((t) => ({ ...t, [side]: 0 })) };
    for (const t of r.toppings) {
      for (let i = 0; i < t[side]; i++) next = [...next, ...placeServing({ seed: `${line.base}|${base}`, key: t.slug, at: { [side]: i }, count: menu.by.get(t.slug)!.pieces_per_serving, pieceRadius: PIECE_R[assetOf(menu, t.slug)] ?? 0.1, existing: next })];
      const was = countsOf(l, t.slug), now = { ...was, [side]: t[side] };
      l = { ...l, toppings: l.toppings.some((x) => x.slug === t.slug) ? l.toppings.map((x) => (x.slug === t.slug ? now : x)) : [...l.toppings, now] };
    }
    const other = line.half ?? { base: line.base, sauce: line.sauce };
    return { pieces: next, line: tidy(side === 'left' ? { ...l, base, sauce: r.sauce, half: other } : { ...l, half: { base, sauce: r.sauce } }) };
  }),
}));
