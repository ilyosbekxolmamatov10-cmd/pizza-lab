import { formatUzs, type Quote } from '@pizza-lab/shared';
export function Totals({ q, delivery }: { q: Pick<Quote, 'subtotal_uzs' | 'delivery_fee_uzs' | 'discount_uzs' | 'total_uzs'>; delivery: string | null }) {
  const row = (k: string, v: string, c = '') => <div className={`flex justify-between gap-3 ${c}`}><dt>{k}</dt><dd className="whitespace-nowrap tabular-nums">{v}</dd></div>;
  return (
    <dl className="space-y-2 text-[15px]">
      {row('Mahsulotlar', formatUzs(q.subtotal_uzs))}
      {row('Yetkazish', delivery ?? formatUzs(q.delivery_fee_uzs))}
      {row('Chegirma', q.discount_uzs ? `−${formatUzs(q.discount_uzs)}` : formatUzs(0), q.discount_uzs ? 'text-gold' : '')}
      {row('Jami', formatUzs(q.total_uzs), 'border-t border-line pt-2.5 text-[17px] font-bold')}
    </dl>
  );
}
