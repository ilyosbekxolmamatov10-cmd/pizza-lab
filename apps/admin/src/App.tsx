import type { Me, Role } from '@pizza-lab/shared';
import { ROLE_LABELS } from '@pizza-lab/shared';
import { ChartNoAxesColumn, ClipboardList, Map as MapIcon, Newspaper, Pizza, Settings as Cog, TicketPercent, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DEV, devUser, inTelegram, useLoad } from './api';
import { Settings, Staff, Stats } from './pages/Manage';
import { News, Promos } from './pages/Marketing';
import Menu from './pages/Menu';
import Orders from './pages/Orders';
import Zones from './pages/Zones';
import { Note } from './ui';

const OP: Role[] = ['admin', 'operator'];
const PAGES = [
  { id: 'orders', label: 'Buyurtmalar', Icon: ClipboardList, C: Orders, roles: [...OP, 'kitchen', 'courier'] as Role[] },
  { id: 'menu', label: 'Menyu', Icon: Pizza, C: Menu, roles: OP }, { id: 'zones', label: 'Hududlar', Icon: MapIcon, C: Zones, roles: OP },
  { id: 'promos', label: 'Promo', Icon: TicketPercent, C: Promos, roles: OP }, { id: 'news', label: 'Yangiliklar', Icon: Newspaper, C: News, roles: OP },
  { id: 'stats', label: 'Statistika', Icon: ChartNoAxesColumn, C: Stats, roles: OP }, { id: 'staff', label: 'Xodimlar', Icon: Users, C: Staff, roles: ['admin'] as Role[] },
  { id: 'settings', label: 'Sozlamalar', Icon: Cog, C: Settings, roles: OP },
];
/** Bo'limlarni yashirish faqat qulaylik uchun: ruxsatni server tekshiradi. */
export default function App() {
  const { data: me, error } = useLoad<Me>('/me');
  const [page, setPage] = useState(() => sessionStorage.getItem('page') ?? 'orders');
  useEffect(() => sessionStorage.setItem('page', page), [page]);
  if (!me) return <main className="mx-auto max-w-md p-6"><Note>{!inTelegram && !DEV ? 'Admin panelni Telegram orqali oching: botga /admin deb yozing.' : error || 'Yuklanmoqda…'}</Note></main>;
  const pages = PAGES.filter((p) => p.roles.includes(me.role));
  if (!pages.length) return <main className="mx-auto max-w-md p-6"><Note>Bu bo‘lim faqat xodimlar uchun.</Note>{DEV && <DevRole />}</main>;
  const cur = pages.find((p) => p.id === page) ?? pages[0]!;
  return (
    <div className="lg:grid lg:min-h-dvh lg:grid-cols-[230px_1fr]" style={{ paddingTop: 'calc(var(--tg-safe-area-inset-top, 0px) + var(--tg-content-safe-area-inset-top, 0px))' }}>
      <aside className="sticky top-0 z-20 border-b border-line bg-ink lg:h-dvh lg:border-r lg:border-b-0 lg:p-4">
        <div className="flex items-center justify-between gap-3 px-4 pt-3 lg:block lg:px-3 lg:pt-1 lg:pb-5"><span className="font-display text-[16px] font-bold">PIZZA <span className="text-ember">LAB</span></span><span className="text-[13.5px] text-ash lg:mt-1 lg:block">{me.full_name}, {ROLE_LABELS[me.role].toLowerCase()}</span></div>
        <nav className="no-bar flex gap-1 overflow-x-auto px-3 py-2 lg:flex-col lg:p-0">{pages.map(({ id, label, Icon }) => <button key={id} aria-current={cur.id === id ? 'page' : undefined} onClick={() => setPage(id)} className={`flex min-h-10 shrink-0 items-center gap-2.5 rounded-xl px-3 lg:min-h-11 ${cur.id === id ? 'bg-crust text-cream' : 'text-ash'}`}><Icon size={18} />{label}</button>)}</nav>
        {DEV && <DevRole />}
      </aside>
      <main className="mx-auto w-full max-w-6xl min-w-0 px-4 py-5 lg:px-8 lg:py-7"><cur.C me={me} canEdit={me.role === 'admin'} /></main>
    </div>
  );
}
const DevRole = () => <label className="block px-3 py-2 text-[13px] text-ash lg:pt-5">Dev: rol<select className="field mt-1" value={devUser.get()} onChange={(e) => devUser.set(e.target.value)}><option value="9001">Admin</option><option value="9002">Operator</option><option value="9003">Oshxona</option><option value="9004">Kuryer</option></select></label>;
