import { ROLES, ROLE_LABELS, formatUzs, tashkentTime, type Me, type Role, type StoreSettings } from '@pizza-lab/shared';
import { useEffect, useState } from 'react';
import { api, useLoad, type Page } from '../api';
import { Check, Field, Note, Title } from '../ui';

interface S { days: { day: string; orders: number; delivered: number; cancelled: number; revenue_uzs: number }[]; toppings: { name_uz: string; servings: number }[]; rating: { average: number; count: number }; reviews: { order_id: number; order_number: string; full_name: string; stars: number; comment: string; created_at: string }[] }
export function Stats(_: Page) {
  const { data, error } = useLoad<S>('/admin/stats', 30000);
  if (!data) return <><Title>Statistika</Title><Note>{error || 'Yuklanmoqda…'}</Note></>;
  const t = data.days[0]!, avg = t.delivered ? t.revenue_uzs / t.delivered : 0, c = 'py-2.5 text-right tabular-nums whitespace-nowrap';
  return (
    <>
      <Title>Statistika</Title>
      <dl className="mb-8 grid grid-cols-2 gap-x-6 gap-y-5 lg:grid-cols-5">{([['Bugungi tushum', formatUzs(t.revenue_uzs)], ['Bugungi buyurtmalar', t.orders], ['Yetkazilgan', t.delivered], ['O‘rtacha chek', formatUzs(avg)], ['30 kunlik baho', data.rating.count ? `${data.rating.average.toFixed(1)} ★` : '–']] as const).map(([k, v]) => <div key={k} className="flex flex-col-reverse justify-end border-t border-line pt-3"><dt className="text-[14px] text-ash">{k}</dt><dd className="font-display text-[19px] font-semibold whitespace-nowrap text-gold tabular-nums">{v}</dd></div>)}</dl>
      <div className="grid gap-8 lg:grid-cols-[2fr_1fr]">
        <section className="min-w-0"><h2 className="mb-1 text-[17px] font-semibold">Oxirgi 14 kun</h2><p className="text-[14px] text-ash">Tushumga faqat yetkazilgan buyurtmalar kiradi.</p>
          <div className="overflow-x-auto"><table className="mt-2 w-full text-[14.5px]"><thead className="text-ash"><tr className="border-b border-line"><th className="py-2 text-left font-medium">Kun</th>{['Buyurtma', 'Yetkazildi', 'Bekor', 'Tushum'].map((h) => <th key={h} className="py-2 pl-3 text-right font-medium">{h}</th>)}</tr></thead><tbody>{data.days.map((d) => <tr key={d.day} className={`border-b border-line ${d.orders ? '' : 'text-ash'}`}><td className="py-2.5 whitespace-nowrap tabular-nums">{d.day.split('-').reverse().slice(0, 2).join('.')}</td><td className={c}>{d.orders}</td><td className={c}>{d.delivered}</td><td className={c}>{d.cancelled}</td><td className={`${c} pl-3`}>{formatUzs(d.revenue_uzs)}</td></tr>)}</tbody></table></div></section>
        <section><h2 className="mb-2 text-[17px] font-semibold">Ko‘p tanlangan masalliqlar</h2>{data.toppings.length ? <ol>{data.toppings.map((x) => <li key={x.name_uz} className="flex justify-between border-b border-line py-2.5"><span>{x.name_uz}</span><span className="tabular-nums">{String(x.servings).replace('.', ',')} porsiya</span></li>)}</ol> : <Note>Hali buyurtma yo‘q.</Note>}
          <h2 className="mt-8 mb-2 text-[17px] font-semibold">So‘nggi baholar{data.rating.count > 0 && <span className="font-normal text-ash"> (30 kunda {data.rating.count} ta)</span>}</h2>{data.reviews.length ? <ul>{data.reviews.map((r) => <li key={r.order_id} className="border-b border-line py-2.5"><div className="flex justify-between gap-3"><span className="text-gold" aria-label={`5 dan ${r.stars}`}>{'★'.repeat(r.stars)}<span className="text-line">{'★'.repeat(5 - r.stars)}</span></span><span className="text-[13.5px] whitespace-nowrap text-ash tabular-nums">{r.order_number}, {tashkentTime(r.created_at).day.slice(0, 5)}</span></div>{r.comment && <p className="mt-0.5 text-[14.5px]">{r.comment}</p>}<p className="text-[13.5px] text-ash">{r.full_name}</p></li>)}</ul> : <Note>Hali baho yo‘q.</Note>}</section>
      </div>
    </>
  );
}

export function Staff({ me }: Page) {
  const [q, setQ] = useState(''), [dq, setDq] = useState(''), [msg, setMsg] = useState('');
  useEffect(() => { const t = setTimeout(() => setDq(q), 300); return () => clearTimeout(t); }, [q]);
  const { data, error, reload } = useLoad<Me[]>(`/admin/users?${new URLSearchParams({ q: dq })}`);
  const change = (u: Me, role: Role) => api(`/admin/users/${u.id}/role`, 'PATCH', { role }).then(() => setMsg(`${u.full_name}: ${ROLE_LABELS[role]}`), (e) => setMsg(e.message)).then(reload);
  return (
    <>
      <Title>Xodimlar</Title>
      <Field label="Foydalanuvchini topish" hint="Yangi xodim avval botni ochib, Mini App’ga bir marta kirsin. Keyin uni shu yerda topib, rol bering."><input className="field max-w-md" placeholder="Ism, telefon yoki Telegram ID" value={q} onChange={(e) => setQ(e.target.value)} /></Field>
      <div className="mt-4">{msg && <Note>{msg}</Note>}{!data ? <Note>{error || 'Yuklanmoqda…'}</Note> : !data.length ? <Note>Topilmadi.</Note> : <ul>{data.map((u) => <li key={u.id} className="flex min-h-16 items-center gap-3 border-b border-line py-2"><span className="min-w-0 flex-1 truncate">{u.full_name}<span className="block text-[13.5px] text-ash tabular-nums">{[u.phone, `ID ${u.tg_id}`].filter(Boolean).join(', ')}</span></span><span className="w-36"><select aria-label={`${u.full_name}: rol`} className="field" disabled={u.id === me.id} value={u.role} onChange={(e) => change(u, e.target.value as Role)}>{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</select></span></li>)}</ul>}</div>
    </>
  );
}

export function Settings({ canEdit }: Page) {
  const { data, error } = useLoad<StoreSettings>('/admin/settings'), [v, setV] = useState<StoreSettings | null>(null), [msg, setMsg] = useState('');
  useEffect(() => { if (data) setV(data); }, [data]);
  if (!v) return <><Title>Sozlamalar</Title><Note>{error || 'Yuklanmoqda…'}</Note></>;
  const input = (k: 'brand_name' | 'phone' | 'address' | 'working_hours', label: string, hint?: string) => <Field label={label} hint={hint}><input className="field" disabled={!canEdit} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></Field>;
  return (
    <>
      <Title>Sozlamalar</Title>
      <form className="max-w-lg space-y-4" onSubmit={async (e) => { e.preventDefault(); try { setV(await api('/admin/settings', 'PUT', v)); setMsg('Saqlandi'); } catch (x) { setMsg((x as Error).message); } }}>
        <Check label="Buyurtma qabul qilinmoqda" on={v.accepting_orders} onChange={(accepting_orders) => canEdit && setV({ ...v, accepting_orders })} />
        {input('brand_name', 'Brend nomi')}{input('phone', 'Telefon')}{input('address', 'Olib ketish manzili')}{input('working_hours', 'Ish vaqti', 'Masalan: 10:00 – 23:00')}
        <Field label="Tayyorlash vaqti, daqiqa" hint="Mijozga ko‘rsatiladigan kutish vaqti shundan hisoblanadi (5–240). Yo‘l vaqti hududda kiritiladi."><input className="field tabular-nums" inputMode="numeric" disabled={!canEdit} value={v.prep_minutes} onChange={(e) => setV({ ...v, prep_minutes: Number(e.target.value.replace(/\D/g, '')) || 0 })} /></Field>
        <Check label="Fon musiqasi (mijoz o‘zi o‘chira oladi)" on={v.music_on} onChange={(music_on) => canEdit && setV({ ...v, music_on })} />
        {canEdit && <button className="btn">Saqlash</button>}{msg && <Note>{msg}</Note>}
      </form>
    </>
  );
}
