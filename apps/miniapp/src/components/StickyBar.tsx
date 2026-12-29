import type { ReactNode } from 'react';
import { Price } from './Price';
interface P { flush?: boolean; label: string; total: number | null; children: ReactNode; disabled?: boolean; onClick: () => void }
export function StickyBar({ flush, label, total, children, disabled, onClick }: P) {
  return (
    <div className="relative z-30 flex shrink-0 items-center gap-4 border-t max-[359px]:gap-3 border-line bg-ink px-4 pt-3" style={{ paddingBottom: `calc(12px + ${flush ? '0px' : 'var(--bottom)'})` }}>
      <div className="min-w-0 shrink-0">
        <div className="text-[12px] text-ash">{label}</div>
        <div className="font-display text-[17px] font-semibold whitespace-nowrap text-gold tabular-nums">{total === null ? '…' : <Price value={total} />}</div>
      </div>
      <button type="button" className="btn min-w-0 flex-1 px-3! whitespace-nowrap max-[359px]:px-1.5! max-[359px]:text-[14.5px]" disabled={disabled} onClick={onClick}>{children}</button>
    </div>
  );
}
