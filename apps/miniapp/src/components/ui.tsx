import { AnimatePresence, m } from 'framer-motion';
import { ArrowLeft, House, Newspaper, Pizza, ShoppingBag, UserRound } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { tap, tg, useBackButton } from '../lib/telegram';
import { useCartCount } from '../store/cart';
import { hideToast, useToast } from '../store/ui';

export function Badge({ n }: { n: number }) {
  return (
    <AnimatePresence initial={false}>
      {n > 0 && <m.span key={n} initial={{ scale: 0.4 }} animate={{ scale: 1 }} exit={{ opacity: 0, transition: { duration: 0 } }} transition={{ type: 'spring', stiffness: 520, damping: 16 }}
        className="absolute -top-1.5 -right-2 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-gold px-1 text-[11px] font-bold text-ink tabular-nums">{n}</m.span>}
    </AnimatePresence>
  );
}
const TABS = [['/', 'Bosh sahifa', House], ['/builder/custom', 'Pizza yig‘ish', Pizza], ['/cart', 'Savat', ShoppingBag], ['/news', 'Yangiliklar', Newspaper], ['/profile', 'Profil', UserRound]] as const;
export function BottomNav() {
  const n = useCartCount();
  return (
    <nav className="absolute inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-ink" style={{ height: 'var(--nav)', paddingBottom: 'var(--bottom)' }}>
      {TABS.map(([to, label, Icon]) => (
        <NavLink key={to} to={to} end={to === '/'} onClick={() => tap()} className={({ isActive }) => `flex flex-col items-center justify-center gap-1 text-[10.5px] whitespace-nowrap ${isActive ? 'text-ember' : 'text-ash'}`}>
          <span className="relative" {...(to === '/cart' && { 'data-cart': true })}><Icon size={22} />{to === '/cart' && <Badge n={n} />}</span>{label}
        </NavLink>
      ))}
    </nav>
  );
}
export function Toast() {
  const { text, n, photo, to, label } = useToast(), nav = useNavigate(), { pathname } = useLocation();
  useEffect(() => { if (to && to === pathname) hideToast(); }, [to, pathname]);
  return (
    <div role="status" className="pointer-events-none fixed inset-x-4 z-[60] mx-auto flex max-w-[488px] justify-center" style={{ top: 'calc(var(--top) + 12px)' }}>
      <AnimatePresence>{text && (
        <m.div key={n} initial={{ y: -28, opacity: 0, scale: 0.94 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: -18, opacity: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 30 }}
          className={`pointer-events-auto flex max-w-[440px] items-center gap-3 rounded-[20px] bg-cream text-[14px] font-medium text-ink ${photo || to ? 'w-full py-2 pr-2 pl-2.5' : 'px-4 py-3'}`}>
          {photo && <img src={photo} alt="" className="size-12 shrink-0" />}<span className={`line-clamp-2 flex-1 ${photo || !to ? '' : 'pl-2'}`}>{text}</span>
          {to && <button type="button" onClick={() => { hideToast(); nav(to); }} className="min-h-11 shrink-0 rounded-[14px] bg-ink px-4 font-semibold text-cream">{label}</button>}
        </m.div>)}</AnimatePresence>
    </div>
  );
}
/** Telegram ichida tizim "Orqaga" tugmasi, brauzerda o'zimizniki */
export function Header({ title, back }: { title: string; back?: string }) {
  return <header className="on-photo flex min-h-14 items-center gap-3 px-4 pt-2">{back && <Back to={back} />}<h1 className="font-display text-[19px] font-semibold text-balance">{title}</h1></header>;
}
export function Back({ to, onBack }: { to: string; onBack?: () => void }) {
  const nav = useNavigate(), go = onBack ?? (() => nav(to));
  useBackButton(go);
  return tg ? null : <button type="button" aria-label="Orqaga" onClick={go} className="grid size-10 shrink-0 place-items-center rounded-full bg-dough/90"><ArrowLeft size={20} /></button>;
}
export function Empty({ title, text, action, photo }: { title: string; text: string; action?: ReactNode; photo?: ReactNode }) {
  return <div className="rise mx-auto flex max-w-[300px] flex-col items-center gap-2 py-12 text-center">{photo}<h2 className="font-display text-[17px] font-semibold text-balance">{title}</h2><p className="text-[15px] text-ash">{text}</p>{action && <div className="mt-4 w-full">{action}</div>}</div>;
}
export const Skeleton = ({ rows = 3 }) => <div aria-label="Yuklanmoqda" className="space-y-3 px-4 pt-3">{Array.from({ length: rows }, (_, i) => <div key={i} className="pulse-dot h-24 rounded-2xl bg-dough" />)}</div>;
export function Segmented<T extends string | number>({ value, options, onChange, label }: { value: T; label: string; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid auto-cols-fr grid-flow-col rounded-2xl bg-dough/95 p-1">
      {options.map((o) => <button key={o.value} type="button" role="radio" aria-checked={o.value === value} onClick={() => { tap(); onChange(o.value); }}
        className={`min-h-10 rounded-xl px-1 text-[14px] font-semibold whitespace-nowrap max-[359px]:text-[13px] transition-colors ${o.value === value ? 'bg-cream text-ink' : 'text-ash'}`}>{o.label}</button>)}
    </div>
  );
}
