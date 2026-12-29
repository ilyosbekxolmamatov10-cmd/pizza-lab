import { Minus, Plus } from 'lucide-react';
interface P { text: string | number; minus: boolean; plus: boolean; name: string; onMinus: () => void; onPlus: () => void }
export function Stepper({ text, minus, plus, name, onMinus, onPlus }: P) {
  const b = 'grid size-10 shrink-0 place-items-center rounded-full transition-transform active:scale-90 disabled:opacity-30';
  return (
    <div className="flex items-center justify-between">
      <button type="button" aria-label={`${name}: kamaytirish`} disabled={!minus} onClick={onMinus} className={`${b} bg-ink/70`}><Minus size={18} /></button>
      <span aria-live="polite" className={`min-w-7 text-center font-semibold whitespace-nowrap tabular-nums ${typeof text === 'string' ? 'text-[13px]' : 'text-[16px]'}`}>{text}</span>
      <button type="button" aria-label={`${name}: qo‘shish`} disabled={!plus} onClick={onPlus} className={`${b} bg-ember text-ink`}><Plus size={18} strokeWidth={2.6} /></button>
    </div>
  );
}
