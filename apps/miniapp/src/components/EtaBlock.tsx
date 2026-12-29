import { tashkentTime, type OrderView } from '@pizza-lab/shared';
import { minutesLeft, useNow } from '../lib/useNow';

/** Kutish vaqti: katta raqam va yo'lning qancha qismi o'tgani */
export function EtaBlock({ order }: { order: OrderView }) {
  const now = useNow();
  if (!order.eta_at) return null;
  const left = minutesLeft(order.eta_at, now), start = new Date(order.created_at).getTime(), end = new Date(order.eta_at).getTime();
  const done = Math.min(0.97, Math.max(0.04, (now - start) / (end - start))), late = left <= 0;
  return (
    <div className="mt-5 rounded-3xl bg-dough p-4">
      <div className="flex items-end justify-between gap-4">
        <div className="text-[14.5px] leading-snug"><span className="text-ash">{order.fulfillment === 'pickup' ? 'Taxminan tayyor bo‘ladi' : 'Taxminan yetkazamiz'}</span><br /><b className="text-[17px] tabular-nums">{tashkentTime(new Date(order.eta_at).toISOString()).time}</b></div>
        {late ? <span className="max-w-[48%] text-right text-[14.5px] text-gold">Biroz kechikyapmiz, uzr</span>
          : <span className="text-right whitespace-nowrap"><b className="font-display text-[34px] leading-none font-bold text-gold tabular-nums">{left}</b><span className="ml-1.5 text-[14.5px] text-ash">daqiqa</span></span>}
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-crust"><div className="h-full origin-left rounded-full bg-ember transition-transform duration-1000" style={{ transform: `scaleX(${late ? 1 : done})` }} /></div>
    </div>
  );
}
