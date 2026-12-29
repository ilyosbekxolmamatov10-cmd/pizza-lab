import type { Me } from '@pizza-lab/shared';
import { create } from 'zustand';
import { api, signedIn } from '../lib/api';
import { buzz } from '../lib/telegram';

interface ToastExtra { photo?: string | null; to?: string; label?: string }
export const useToast = create<ToastExtra & { text: string | null; n: number }>(() => ({ text: null, n: 0 }));
let timer = 0;
export function toast(text: string, kind: 'ok' | 'error' = 'ok', extra: ToastExtra = {}) {
  buzz(kind === 'ok' ? 'success' : 'error');
  clearTimeout(timer); useToast.setState((s) => ({ text, n: s.n + 1, photo: null, to: undefined, label: undefined, ...extra }));
  timer = window.setTimeout(hideToast, extra.to ? 4200 : 2800);
}
export const hideToast = () => useToast.setState({ text: null });
export const useMe = create<{ me: Me | null; load: () => Promise<void> }>((set) => ({
  me: null, load: async () => { if (signedIn) try { set({ me: await api<Me>('/me') }); } catch (e) { toast((e as Error).message, 'error'); } },
}));
/** Stories doirasidan konstruktorga o'tish uchun boshlang'ich joy */
let origin: DOMRect | null = null;
export const setOrigin = (el: Element) => { origin = el.getBoundingClientRect(); };
export const takeOrigin = () => { const o = origin; origin = null; return o; };
