import { BANNER_PHOTOS, formatUzs, type NewsPost, type PromoCode } from '@pizza-lab/shared';
import { Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { api, useLoad, type Page } from '../api';
import { Check, Editor, Field, Note, NumInput, Title } from '../ui';

const pencil = 'grid size-10 shrink-0 place-items-center rounded-full bg-dough';
function Remove({ path, name, done }: { path: string; name: string; done: () => void }) {
  const [sure, setSure] = useState(false), [err, setErr] = useState('');
  return <button type="button" className="btn btn-quiet" onClick={() => (sure ? api(path, 'DELETE').then(done, (e) => setErr(e.message)) : setSure(true))}>{err || (sure ? `“${name}” o‘chirilsinmi?` : 'O‘chirish')}</button>;
}

type P = Omit<PromoCode, 'id' | 'used_count'> & { id?: number; used_count?: number };
export function Promos({ canEdit }: Page) {
  const { data, error, reload } = useLoad<PromoCode[]>('/admin/promos'), [edit, setEdit] = useState<P | null>(null);
  const set = (p: Partial<P>) => setEdit((e) => e && { ...e, ...p }), close = () => setEdit(null);
  const state = (p: PromoCode) => (!p.is_active ? 'o‘chirilgan' : p.expires_at && new Date(p.expires_at) < new Date() ? 'muddati tugagan' : p.usage_limit !== null && p.used_count >= p.usage_limit ? 'limiti tugagan' : 'faol');
  return (
    <>
      <Title action={canEdit && <button className="btn" onClick={() => setEdit({ code: '', discount_type: 'percent', discount_value: 10, min_subtotal_uzs: 0, expires_at: null, usage_limit: null, is_active: true })}><Plus size={16} />Promo-kod</button>}>Promo-kodlar</Title>
      {!data ? <Note>{error || 'Yuklanmoqda…'}</Note> : !data.length ? <Note>Promo-kod yo‘q.</Note> : <ul>{data.map((p) => <li key={p.id} className="flex min-h-16 items-center gap-3 border-b border-line py-2"><span className="min-w-0 flex-1"><b>{p.code}</b> <span className="text-ash">{state(p)}</span><span className="block text-[13.5px] text-ash">{p.used_count}{p.usage_limit ? ` / ${p.usage_limit}` : ''} marta ishlatilgan{p.min_subtotal_uzs > 0 && `, ${formatUzs(p.min_subtotal_uzs)} dan`}</span></span><span className="whitespace-nowrap text-gold tabular-nums">{p.discount_type === 'percent' ? `−${p.discount_value}%` : `−${formatUzs(p.discount_value)}`}</span>{canEdit && <button aria-label={`${p.code}: tahrirlash`} className={pencil} onClick={() => setEdit(p)}><Pencil size={15} /></button>}</li>)}</ul>}
      {edit && <Editor title={edit.id ? edit.code : 'Yangi promo-kod'} onClose={close} danger={edit.id && <Remove path={`/admin/promos/${edit.id}`} name={edit.code} done={() => { close(); reload(); }} />}
        onSave={async () => { const { id, used_count: _u, ...v } = edit; await api(id ? `/admin/promos/${id}` : '/admin/promos', id ? 'PUT' : 'POST', v); reload(); }}>
        <Field label="Kod"><input required className="field uppercase" maxLength={30} value={edit.code} onChange={(e) => set({ code: e.target.value.toUpperCase() })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Turi"><select className="field" value={edit.discount_type} onChange={(e) => set({ discount_type: e.target.value as P['discount_type'] })}><option value="percent">Foiz</option><option value="fixed">Aniq summa</option></select></Field>
          <Field label={edit.discount_type === 'percent' ? 'Chegirma, %' : 'Chegirma, so‘m'}><NumInput value={edit.discount_value} onChange={(discount_value) => set({ discount_value })} /></Field>
          <Field label="Eng kam summa, so‘m"><NumInput value={edit.min_subtotal_uzs} onChange={(min_subtotal_uzs) => set({ min_subtotal_uzs })} /></Field>
          <Field label="Limit" hint="0: cheklovsiz"><NumInput value={edit.usage_limit ?? 0} onChange={(v) => set({ usage_limit: v || null })} /></Field>
          <Field label="Oxirgi kun"><input type="date" className="field" value={edit.expires_at ? new Date(new Date(edit.expires_at).getTime() + 5 * 3600_000).toISOString().slice(0, 10) : ''} onChange={(e) => set({ expires_at: e.target.value ? `${e.target.value}T23:59:59+05:00` : null })} /></Field>
        </div>
        <Check label="Faol" on={edit.is_active} onChange={(is_active) => set({ is_active })} />
      </Editor>}
    </>
  );
}

type N = Omit<NewsPost, 'id' | 'created_at'> & { id?: number; created_at?: string };
export function News({ canEdit }: Page) {
  const { data, error, reload } = useLoad<NewsPost[]>('/admin/news'), [edit, setEdit] = useState<N | null>(null);
  const set = (p: Partial<N>) => setEdit((e) => e && { ...e, ...p }), close = () => setEdit(null);
  return (
    <>
      <Title action={canEdit && <button className="btn" onClick={() => setEdit({ title_uz: '', body_uz: '', image_url: null, is_banner: false, is_published: true })}><Plus size={16} />Yangilik</button>}>Yangiliklar va bannerlar</Title>
      {!data ? <Note>{error || 'Yuklanmoqda…'}</Note> : !data.length ? <Note>Yangilik yo‘q.</Note> : <ul>{data.map((p) => <li key={p.id} className="flex min-h-16 items-center gap-3 border-b border-line py-2">{p.image_url && <img src={p.image_url} alt="" className="h-11 w-[72px] shrink-0 rounded-lg object-cover object-right" />}<span className="min-w-0 flex-1"><b>{p.title_uz}</b><span className="block truncate text-[13.5px] text-ash">{[!p.is_published && 'Qoralama', p.is_banner && 'Bosh sahifada banner', p.body_uz].filter(Boolean).join(', ')}</span></span>{canEdit && <button aria-label={`${p.title_uz}: tahrirlash`} className={pencil} onClick={() => setEdit(p)}><Pencil size={15} /></button>}</li>)}</ul>}
      {edit && <Editor title={edit.id ? 'Yangilikni tahrirlash' : 'Yangi yangilik'} onClose={close} danger={edit.id && <Remove path={`/admin/news/${edit.id}`} name={edit.title_uz} done={() => { close(); reload(); }} />}
        onSave={async () => { const { id, created_at: _c, ...v } = edit; await api(id ? `/admin/news/${id}` : '/admin/news', id ? 'PUT' : 'POST', v); reload(); }}>
        <Field label="Sarlavha"><input required className="field" maxLength={120} value={edit.title_uz} onChange={(e) => set({ title_uz: e.target.value })} /></Field>
        <Field label="Matn"><textarea className="field" rows={5} maxLength={3000} value={edit.body_uz} onChange={(e) => set({ body_uz: e.target.value })} /></Field>
        <div><span className="mb-1.5 block text-[14px] text-ash">Surat</span>
          <div role="radiogroup" aria-label="Tayyor suratlar" className="grid grid-cols-4 gap-2">{[null, ...BANNER_PHOTOS].map((src, i) => <button key={src ?? 'none'} type="button" role="radio" aria-checked={edit.image_url === src} aria-label={src ? `Surat ${i}` : 'Suratsiz'} onClick={() => set({ image_url: src })} className={`grid aspect-video place-items-center overflow-hidden rounded-lg border-2 bg-ink text-[13px] text-ash ${edit.image_url === src ? 'border-ember' : 'border-line'}`}>{src ? <img src={src} alt="" className="size-full object-cover object-right" /> : 'Suratsiz'}</button>)}</div>
        </div>
        <Field label="Yoki o‘z suratingiz havolasi"><input type="url" className="field" placeholder="https://" value={edit.image_url?.startsWith('https://') ? edit.image_url : ''} onChange={(e) => set({ image_url: e.target.value || null })} /></Field>
        <Check label="Bosh sahifada banner" on={edit.is_banner} onChange={(is_banner) => set({ is_banner })} /><Check label="Chop etilgan" on={edit.is_published} onChange={(is_published) => set({ is_published })} />
      </Editor>}
    </>
  );
}
