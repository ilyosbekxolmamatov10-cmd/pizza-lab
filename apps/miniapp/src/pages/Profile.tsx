import { type OrderView } from '@pizza-lab/shared';
import { ChevronRight, Heart } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PizzaPhoto } from '../components/PizzaPhoto';
import { Header } from '../components/ui';
import { api, signedIn } from '../lib/api';
import { orderPizza } from '../lib/orderPizza';
import { setPref, toggleMusic, useSound } from '../lib/sound';
import { tg } from '../lib/telegram';
import { useFavorites } from '../store/favorites';
import { useMenu } from '../store/menu';
import { useMe } from '../store/ui';

const row = 'flex min-h-14 items-center justify-between gap-4 border-b border-line text-[15.5px] last:border-0';
const Toggle = ({ on, label, onChange }: { on: boolean; label: string; onChange: () => void }) => <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={onChange} className={`relative h-8 w-13 shrink-0 rounded-full transition-colors ${on ? 'bg-ember' : 'bg-line'}`}><span className={`absolute top-1 left-1 size-6 rounded-full bg-cream transition-transform ${on ? 'translate-x-5' : ''}`} /></button>;
const card = 'rise rounded-3xl bg-dough/93 px-4';
export default function Profile() {
  const me = useMe((s) => s.me), menu = useMenu(), { store } = menu, [orders, setOrders] = useState<OrderView[]>([]);
  const favorites = useFavorites((s) => s.items.length), { fx, playing } = useSound();
  useEffect(() => { void useFavorites.getState().load(); if (signedIn) api<OrderView[]>('/orders').then(setOrders, () => {}); }, []);
  const photo = tg?.initDataUnsafe.user?.photo_url, last = orders[0], pizza = last && orderPizza(menu, last);
  return (
    <div className="page" style={{ paddingBottom: 'calc(var(--nav) + 20px)' }}><Header title="Profil" />
      <div className="space-y-3 px-4 pt-3">
        {signedIn ? <>
          <div className={`${card} flex items-center gap-4 py-4`}>
            {photo ? <img src={photo} alt="" className="size-16 rounded-full object-cover" /> : <span className="font-display grid size-16 shrink-0 place-items-center rounded-full bg-ember text-[24px] font-bold text-ink">{me?.full_name.slice(0, 1) ?? ''}</span>}
            <div className="min-w-0"><div className="truncate text-[18px] font-semibold">{me?.full_name ?? '…'}</div><div className="mt-0.5 text-[14.5px] text-ash tabular-nums">{me ? me.phone ?? 'Telefon buyurtmada kiritiladi' : ''}</div></div>
          </div>
          <div className={card} style={{ animationDelay: '60ms' }}>
            <Link to="/orders" className={row}><span className="flex items-center gap-3">{pizza && <PizzaPhoto className="w-[42px]" line={pizza.line} pieces={pizza.pieces} label="" />}Buyurtmalarim</span><span className="flex items-center gap-1 text-ash tabular-nums">{orders.length > 0 && orders.length}<ChevronRight size={20} /></span></Link>
            <Link to="/favorites" className={row}><span className="flex items-center gap-3"><span className="grid w-[42px] place-items-center"><Heart size={24} className="fill-ember text-ember" /></span>Sevimli pizzalarim</span><span className="flex items-center gap-1 text-ash tabular-nums">{favorites > 0 && favorites}<ChevronRight size={20} /></span></Link>
            {me && me.role !== 'customer' && <a href="/admin/" className={row}>Admin panel<ChevronRight size={20} className="text-ash" /></a>}
          </div></>
          : <p className={`${card} py-4 text-[15px]`}>Profil va buyurtmalar uchun ilovani Telegram orqali oching.</p>}
        <section className={card} style={{ animationDelay: '90ms' }}><h2 className="pt-4 pb-1 font-semibold">Ovoz</h2>
          <div className={row}>Fon musiqasi<Toggle on={playing} label="Fon musiqasi" onChange={toggleMusic} /></div>
          <div className={row}>Ovoz effektlari<Toggle on={fx} label="Ovoz effektlari" onChange={() => setPref({ fx: !fx })} /></div></section>
        {(store.phone || store.address || store.working_hours) && <section className={card} style={{ animationDelay: '120ms' }}><h2 className="pt-4 pb-1 font-semibold">Aloqa</h2>
          {store.phone && <a className={row} href={`tel:${store.phone.replace(/[^+\d]/g, '')}`}><span className="text-ash">Telefon</span>{store.phone}</a>}
          {store.address && <div className={row}><span className="text-ash">Manzil</span><span className="text-right">{store.address}</span></div>}
          {store.working_hours && <div className={row}><span className="text-ash">Ish vaqti</span>{store.working_hours}</div>}</section>}
      </div>
    </div>
  );
}
