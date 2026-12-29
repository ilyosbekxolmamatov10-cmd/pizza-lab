import type { Favorite, PizzaLine } from '@pizza-lab/shared';
import { create } from 'zustand';
import { api, signedIn } from '../lib/api';
import { signature } from '../lib/pricing';

interface FavoritesState { items: Favorite[]; loaded: boolean; load: () => Promise<void>; save: (name: string, line: PizzaLine) => Promise<void>; remove: (id: number) => Promise<void> }
export const useFavorites = create<FavoritesState>((set, get) => ({
  items: [], loaded: false,
  load: async () => { if (!signedIn || get().loaded) return; try { set({ items: await api<Favorite[]>('/favorites'), loaded: true }); } catch { /* bosh sahifa sevimlilarsiz ham ishlaydi */ } },
  save: async (name, line) => { const f = await api<Favorite>('/favorites', 'POST', { name, line }); set((s) => ({ items: [f, ...s.items] })); },
  remove: async (id) => { await api(`/favorites/${id}`, 'DELETE'); set((s) => ({ items: s.items.filter((f) => f.id !== id) })); },
}));
export const useFavoriteOf = (line: PizzaLine) => useFavorites((s) => { const key = signature(line); return s.items.find((f) => signature(f.line) === key) ?? null; });
