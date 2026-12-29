import type { Quote, QuoteInput } from '@pizza-lab/shared';
import { useEffect, useState } from 'react';
import { api, ApiError } from './api';

/** Server hisobi. Kirish o'zgarsa eski natija "eskirgan" bo'ladi va tugma bloklanadi. */
export function useQuote(input: QuoteInput | null) {
  const key = input && JSON.stringify(input);
  const [s, set] = useState<{ key: string | null; quote: Quote | null; error: ApiError | null }>({ key: null, quote: null, error: null });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!key) return;
    let on = true;
    const t = setTimeout(() => api<Quote>('/quote', 'POST', JSON.parse(key)).then((quote) => on && set({ key, quote, error: null }), (error) => on && set({ key, quote: null, error })), 220);
    return () => { on = false; clearTimeout(t); };
  }, [key, tick]);
  return { quote: s.quote, error: s.error, fresh: s.key === key && !!s.quote, retry: () => setTick((x) => x + 1) };
}
