import type { Bootstrap } from '@pizza-lab/shared';
import { create } from 'zustand';
import { api } from '../lib/api';
import type { Menu } from '../lib/pricing';

export const useMenuStore = create<{ menu: Menu | null; error: string | null; load: () => Promise<void> }>((set) => ({
  menu: null, error: null,
  load: async () => {
    set({ error: null });
    for (let i = 0; ; i++) {
      try { const b = await api<Bootstrap>('/bootstrap'); return set({ menu: { ...b, by: new Map(b.catalog.map((c) => [c.slug, c])) } }); }
      catch (e) { if (i === 2) return set({ error: (e as Error).message }); await new Promise((r) => setTimeout(r, 800 * (i + 1))); }
    }
  },
}));
/** App menyu yuklanmaguncha sahifalarni ko'rsatmaydi, shuning uchun null bo'lmaydi. */
export const useMenu = () => useMenuStore((s) => s.menu)!;
