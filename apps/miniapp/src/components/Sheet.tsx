import { X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { useBackButton } from '../lib/telegram';

/** Pastdan chiqadigan oyna. Fonni bosish, "Orqaga" va Esc yopadi. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current!.showModal(); }, []);
  useBackButton(() => ref.current?.close());
  return (
    <dialog ref={ref} aria-label={title} onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current.close(); }} className="sheet">
      <div className="p-5" style={{ paddingBottom: 'calc(20px + var(--bottom))' }}>
        <div className="mb-4 flex items-center justify-between gap-3"><h2 className="font-display text-[18px] leading-tight font-semibold text-balance">{title}</h2><button type="button" aria-label="Yopish" onClick={() => ref.current!.close()} className="grid size-10 shrink-0 place-items-center rounded-full bg-crust"><X size={18} /></button></div>
        {children}
      </div>
    </dialog>
  );
}
