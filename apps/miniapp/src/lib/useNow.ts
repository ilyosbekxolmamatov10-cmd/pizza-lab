import { useEffect, useState } from 'react';
/** Taxminiy vaqtni sanash uchun; ilova fonda bo'lsa yangilanmaydi */
export function useNow(everyMs = 15_000): number {
  const [now, set] = useState(Date.now);
  useEffect(() => {
    const tick = () => { if (!document.hidden) set(Date.now()); }, t = setInterval(tick, everyMs);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick); };
  }, [everyMs]);
  return now;
}
export const minutesLeft = (eta: string, now: number) => Math.ceil((new Date(eta).getTime() - now) / 60_000);
