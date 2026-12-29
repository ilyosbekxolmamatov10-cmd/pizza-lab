import { useCallback, useEffect, useState } from 'react';
import type { Me } from '@pizza-lab/shared';

const wa = (window as any).Telegram?.WebApp;
export const inTelegram = !!wa?.initData;
if (inTelegram) { wa.ready(); wa.expand(); if (wa.isVersionAtLeast('7.7')) wa.disableVerticalSwipes(); }
export const DEV = import.meta.env.DEV && !inTelegram;
export const devUser = { get: () => localStorage.getItem('dev-user') ?? '9001', set: (v: string) => { localStorage.setItem('dev-user', v); location.reload(); } };

export async function api<T = any>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const auth: Record<string, string> = inTelegram ? { authorization: `tma ${wa.initData}` } : DEV ? { 'x-dev-user': devUser.get() } : {};
  const r = await fetch(`/api${path}`, { method, headers: { ...auth, ...(body !== undefined && { 'content-type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body) })
    .catch(() => { throw new Error('Server bilan aloqa yo‘q'); });
  const d = await r.json().catch(() => null);
  if (!r.ok) throw new Error(d?.message ?? `Xatolik (${r.status})`);
  return d;
}
export function useLoad<T>(path: string, pollMs = 0) {
  const [s, set] = useState<{ path: string; data: T | null; error: string }>({ path, data: null, error: '' });
  const reload = useCallback(() => api<T>(path).then((data) => set({ path, data, error: '' }), (e) => set((p) => ({ path, data: p.path === path ? p.data : null, error: e.message }))), [path]);
  useEffect(() => { void reload(); if (!pollMs) return; const t = setInterval(() => { if (!document.hidden) void reload(); }, pollMs); return () => clearInterval(t); }, [reload, pollMs]);
  return { data: s.path === path ? s.data : null, error: s.error, reload };
}
export type Page = { me: Me; canEdit: boolean };
