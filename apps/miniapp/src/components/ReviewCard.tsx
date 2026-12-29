import type { OrderView, Review } from '@pizza-lab/shared';
import { Star } from 'lucide-react';
import { useState } from 'react';
import { api } from '../lib/api';
import { play } from '../lib/sound';
import { tap } from '../lib/telegram';
import { toast } from '../store/ui';
import { Stars } from './Stars';

const WORD = ['', 'Yomon', 'Yaxshi emas', 'O‘rtacha', 'Yaxshi', 'A’lo!'];
/** Topshirilgan buyurtmani baholash: yulduzcha tanlangach izoh maydoni ochiladi */
export function ReviewCard({ order, onDone }: { order: OrderView; onDone: (r: Review) => void }) {
  const [stars, setStars] = useState(0), [comment, setComment] = useState(''), [busy, setBusy] = useState(false);
  if (order.review) return (
    <section className="mt-5 rounded-3xl bg-dough p-4"><div className="flex items-center justify-between gap-3"><h3 className="font-semibold">Sizning bahoyingiz</h3><Stars value={order.review.stars} /></div>{order.review.comment && <p className="mt-2 text-[14.5px] text-ash">{order.review.comment}</p>}</section>
  );
  const send = async () => {
    setBusy(true);
    try { onDone(await api<Review>(`/orders/${order.id}/review`, 'POST', { stars, comment })); play('success', 0.4); toast(stars >= 4 ? 'Rahmat! Yana kutib qolamiz.' : 'Rahmat. Xatoni tuzatamiz.'); }
    catch (e) { toast((e as Error).message, 'error'); setBusy(false); }
  };
  return (
    <section className="mt-5 rounded-3xl bg-dough p-4 text-center">
      <h3 className="font-display text-[17px] font-semibold text-balance">Pizza qanday bo‘ldi?</h3>
      <div role="radiogroup" aria-label="Baho" className="mt-3 flex justify-center">
        {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={`${n} yulduz`} onClick={() => { tap(n === 5 ? 'medium' : 'light'); play('drop', 0.3, n * 2); setStars(n); }} className="grid size-13 place-items-center transition-transform active:scale-75"><Star size={34} strokeWidth={1.6} className={`transition-colors ${n <= stars ? 'fill-gold text-gold' : 'text-ash'} ${n === stars ? 'star-pop' : ''}`} /></button>)}
      </div>
      {stars > 0 && <div className="rise">
        <p className="mt-1 text-[14.5px] text-gold">{WORD[stars]}</p>
        <textarea aria-label="Izoh" className="field mt-3" rows={2} maxLength={500} placeholder={stars >= 4 ? 'Nimasi yoqdi? (ixtiyoriy)' : 'Nimani yaxshilaylik?'} value={comment} onChange={(e) => setComment(e.target.value)} />
        <button type="button" className="btn mt-3 w-full" disabled={busy} onClick={send}>{busy ? 'Yuborilmoqda…' : 'Bahoni yuborish'}</button>
      </div>}
    </section>
  );
}
