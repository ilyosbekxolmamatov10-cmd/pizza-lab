import { X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';

export const Title = ({ children, action }: { children: ReactNode; action?: ReactNode }) => <div className="mb-5 flex min-h-11 flex-wrap items-center justify-between gap-3"><h1 className="font-display text-[20px] font-semibold">{children}</h1>{action}</div>;
export const Note = ({ children }: { children: ReactNode }) => <p role="status" className="rounded-xl bg-dough px-4 py-3 text-ash">{children}</p>;
export const Field = ({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) => <label className="block"><span className="mb-1.5 block text-[14px] text-ash">{label}</span>{children}{hint && <span className="mt-1 block text-[13px] text-ash">{hint}</span>}</label>;
export function Toggle({ on, label, onChange, disabled }: { on: boolean; label: string; onChange: (v: boolean) => void; disabled?: boolean }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-40 ${on ? 'bg-ember' : 'bg-line'}`}><span className={`absolute top-1 left-1 size-5 rounded-full bg-cream transition-transform ${on ? 'translate-x-5' : ''}`} /></button>;
}
export const Check = ({ on, label, onChange }: { on: boolean; label: string; onChange: (v: boolean) => void }) => <div className="flex items-center justify-between gap-4 py-1"><span>{label}</span><Toggle on={on} label={label} onChange={onChange} /></div>;

/** Tahrirlash oynasi: xatoni o'zi ko'rsatadi, muvaffaqiyatda yopiladi. */
export function Editor({ title, children, onSave, onClose, saveLabel = 'Saqlash', danger }: { title: string; children: ReactNode; onSave: () => Promise<unknown>; onClose: () => void; saveLabel?: string; danger?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  useEffect(() => { ref.current!.showModal(); }, []);
  const submit = async (e: FormEvent) => { e.preventDefault(); setBusy(true); setError(''); try { await onSave(); onClose(); } catch (x) { setError((x as Error).message); setBusy(false); } };
  return (
    <dialog ref={ref} onClose={onClose} aria-label={title} className="m-auto max-h-[92dvh] w-[min(560px,calc(100vw-24px))] rounded-2xl bg-dough text-cream backdrop:bg-black/70">
      <form onSubmit={submit} className="space-y-4 p-5">
        <div className="flex items-center justify-between gap-3"><h2 className="font-display text-[17px] font-semibold">{title}</h2><button type="button" aria-label="Yopish" onClick={onClose} className="grid size-10 place-items-center rounded-full bg-crust"><X size={18} /></button></div>
        {children}
        {error && <p role="alert" className="text-gold">{error}</p>}
        <div className="flex items-center justify-between gap-3 pt-1"><span>{danger}</span><button className="btn" disabled={busy}>{busy ? 'Saqlanmoqda…' : saveLabel}</button></div>
      </form>
    </dialog>
  );
}
export const num = (s: string) => Math.max(0, Math.round(Number(s.replace(/\D/g, '')) || 0));
export const NumInput = ({ value, onChange, ...p }: { value: number; onChange: (n: number) => void; required?: boolean }) => <input {...p} className="field tabular-nums" inputMode="numeric" value={value.toString()} onChange={(e) => onChange(num(e.target.value))} />;
