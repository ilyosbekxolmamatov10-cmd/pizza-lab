import type { OrderLine } from '@pizza-lab/shared';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Piece } from '../lib/placementEngine';
import { signature } from '../lib/pricing';

export interface CartItem { id: string; line: OrderLine; pieces?: Piece[] }
interface CartState {
  items: CartItem[]; promo: string;
  put: (line: OrderLine, pieces?: Piece[], id?: string) => void;
  setQty: (id: string, qty: number) => void; setPromo: (p: string) => void; clear: () => void;
}
/** 1-versiyada masalliq bitta `count` bilan turgan; bo'laklar yangi joylashuvda qayta quriladi */
type OldTopping = { slug: string; count?: number; left?: number; right?: number };
const upgrade = (i: CartItem): CartItem => i.line.type === 'product' ? i
  : { id: i.id, line: { ...i.line, half: null, toppings: (i.line.toppings as OldTopping[]).map((t) => ({ slug: t.slug, left: t.left ?? t.count ?? 1, right: t.right ?? t.count ?? 1 })) } };

export const useCart = create<CartState>()(persist((set) => ({
  items: [], promo: '',
  put: (line, pieces, id) => set((s) => {
    if (id && s.items.some((i) => i.id === id)) return { items: s.items.map((i) => (i.id === id ? { id, line, pieces } : i)) };
    const key = signature(line), same = s.items.find((i) => signature(i.line) === key);
    if (same) return { items: s.items.map((i) => (i === same ? { ...i, line: { ...i.line, qty: Math.min(20, i.line.qty + line.qty) } } : i)) };
    return { items: [...s.items, { id: crypto.randomUUID(), line, pieces }] };
  }),
  setQty: (id, qty) => set((s) => ({ items: qty < 1 ? s.items.filter((i) => i.id !== id) : s.items.map((i) => (i.id === id ? { ...i, line: { ...i.line, qty: Math.min(20, qty) } } : i)) })),
  setPromo: (promo) => set({ promo }), clear: () => set({ items: [], promo: '' }),
}), { name: 'pizza-lab-cart', version: 2, migrate: (old, v) => { const s = old as CartState; return v < 2 ? { ...s, items: s.items.map(upgrade) } : s; } }));
export const useCartCount = () => useCart((s) => s.items.reduce((n, i) => n + i.line.qty, 0));
