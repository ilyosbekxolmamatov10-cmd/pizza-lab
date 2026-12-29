import { tg } from './telegram';

export class ApiError extends Error { constructor(public status: number, public code: string, message: string, public details?: any) { super(message); } }
/** Oddiy brauzerda sinash: faqat `vite dev` + serverda DEV_AUTH=true. */
const auth: Record<string, string> = tg ? { authorization: `tma ${tg.initData}` } : import.meta.env.DEV ? { 'x-dev-user': '1001' } : {};
export const signedIn = Object.keys(auth).length > 0;

export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`/api${path}`, { method, headers: { ...auth, ...(body !== undefined && { 'content-type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch { throw new ApiError(0, 'NETWORK', 'Internet aloqasi yo‘q. Qayta urinib ko‘ring.'); }
  const data = await r.json().catch(() => null);
  if (!r.ok) throw new ApiError(r.status, data?.code ?? 'ERROR', data?.message ?? 'Server javob bermadi. Qayta urinib ko‘ring.', data?.details);
  return data as T;
}
