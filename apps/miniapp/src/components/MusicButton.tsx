import { Music } from 'lucide-react';
import { toggleMusic, useSound } from '../lib/sound';
import { tap } from '../lib/telegram';
/** Fon musiqasi: yangrayotganda ustunchalar o'ynaydi, bir bosishda o'chadi */
export function MusicButton() {
  const playing = useSound((s) => s.playing);
  return (
    <button type="button" aria-label={playing ? 'Musiqani o‘chirish' : 'Musiqani yoqish'} aria-pressed={playing} onClick={() => { tap(); toggleMusic(); }} className="grid size-11 shrink-0 place-items-center rounded-full bg-dough/90">
      {playing ? <span className="eq" aria-hidden><i /><i /><i /><i /></span> : <Music size={20} className="text-cream/70" />}
    </button>
  );
}
