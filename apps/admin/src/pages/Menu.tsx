import { KINDS, formatUzs, type CatalogItem, type CatalogKind, type PizzaSize } from '@pizza-lab/shared';
import { Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { api, useLoad, type Page } from '../api';
import { Check, Editor, Field, Note, NumInput, Title, Toggle } from '../ui';

const LABEL: Record<CatalogKind, string> = { base_pizza: 'Pizzalar', topping: 'Masalliqlar', dough: 'Xamir', sauce: 'Pizza sousi', drink: 'Ichimliklar', extra_sauce: 'Qo‘shimcha souslar' };
/** Yangi xamir yoki sous qaysi tayyor suratda ko'rinishi */
const LOOKS: Partial<Record<CatalogKind, [string, string][]>> = { dough: [['classic', 'Klassik'], ['thin', 'Yupqa'], ['cheese_crust', 'Pishloqli chet']], sauce: [['tomato', 'Tomat'], ['creamy', 'Oq'], ['bbq', 'To‘q']] };
const PHOTO: Partial<Record<CatalogKind, (k: string) => string>> = { topping: (k) => `/toppings/card/${k}.webp`, dough: (k) => `/pizza/sm/dough-${k}.webp`, sauce: (k) => `/pizza/sm/sauce-${k}.webp`, drink: (k) => `/media/products/${k}.webp`, extra_sauce: (k) => `/media/products/${k}.webp` };
type Draft = Omit<CatalogItem, 'id'> & { id?: number };
const blank = (kind: CatalogKind, sort_order: number): Draft => ({ slug: '', name_uz: '', kind, price_uzs: 0, max_count: kind === 'topping' ? 3 : kind === 'dough' || kind === 'sauce' ? 1 : 20, layer_order: kind === 'topping' ? 35 : 0, asset_key: null, is_available: true, description_uz: '', pieces_per_serving: 6, sort_order, recipe_json: kind === 'base_pizza' ? { dough: 'classic', sauce: 'tomato', toppings: [] } : null });
const slugify = (s: string) => s.toLowerCase().replace(/[‘’'`ʻʼ]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40);

export default function Menu({ canEdit }: Page) {
  const { data, error, reload } = useLoad<CatalogItem[]>('/admin/catalog'), sizes = useLoad<PizzaSize[]>('/admin/sizes');
  const [edit, setEdit] = useState<Draft | null>(null), [size, setSize] = useState<PizzaSize | null>(null), [msg, setMsg] = useState('');
  if (!data) return <><Title>Menyu</Title><Note>{error || 'Yuklanmoqda…'}</Note></>;
  const flip = (c: CatalogItem, is_available: boolean) => api(`/admin/catalog/${c.id}/availability`, 'PATCH', { is_available }).then(() => { setMsg(''); return reload(); }, (e) => setMsg(e.message));
  const set = (p: Partial<Draft>) => setEdit((e) => e && { ...e, ...p });
  const of = (k: CatalogKind) => data.filter((c) => c.kind === k), r = edit?.recipe_json;
  return (
    <>
      <Title>Menyu</Title>{msg && <Note>{msg}</Note>}
      <div className="space-y-8">
        {KINDS.map((k) => (
          <section key={k}>
            <div className="mb-1 flex items-center justify-between"><h2 className="text-[17px] font-semibold">{LABEL[k]}</h2>{canEdit && <button className="btn btn-quiet" onClick={() => setEdit(blank(k, of(k).length + 1))}><Plus size={16} />Qo‘shish</button>}</div>
            <ul>{of(k).map((c) => <li key={c.id} className="flex min-h-14 items-center gap-3 border-b border-line py-2">
              {PHOTO[k] && <img src={PHOTO[k](c.asset_key || c.slug)} alt="" className="size-11 shrink-0 object-contain" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />}
              <span className={`min-w-0 flex-1 ${c.is_available ? '' : 'text-ash'}`}>{c.name_uz}{c.description_uz && <span className="block truncate text-[13.5px] text-ash">{c.description_uz}</span>}</span>
              <span className="whitespace-nowrap text-gold tabular-nums">{formatUzs(c.price_uzs)}</span>
              {canEdit && <button aria-label={`${c.name_uz}: tahrirlash`} className="grid size-10 place-items-center rounded-full bg-dough" onClick={() => setEdit(c)}><Pencil size={15} /></button>}
              <Toggle on={c.is_available} label={`${c.name_uz} mavjud`} onChange={(v) => flip(c, v)} />
            </li>)}</ul>
          </section>
        ))}
        {sizes.data && <section><h2 className="mb-1 text-[17px] font-semibold">Hajm va narx koeffitsienti</h2><ul>{sizes.data.map((s) => <li key={s.size_cm} className="flex min-h-14 items-center gap-3 border-b border-line"><span className="flex-1">{s.size_cm} sm</span><span className="text-gold tabular-nums">{s.price_factor_pct}%</span>{canEdit && <button aria-label={`${s.size_cm} sm: tahrirlash`} className="grid size-10 place-items-center rounded-full bg-dough" onClick={() => setSize(s)}><Pencil size={15} /></button>}</li>)}</ul></section>}
      </div>
      {size && <Editor title={`${size.size_cm} sm`} onClose={() => setSize(null)} onSave={async () => { await api(`/admin/sizes/${size.size_cm}`, 'PUT', { price_factor_pct: size.price_factor_pct }); sizes.reload(); }}><Field label="Narx, 30 sm ga nisbatan foizda"><NumInput value={size.price_factor_pct} onChange={(v) => setSize({ ...size, price_factor_pct: v })} /></Field></Editor>}
      {edit && <Editor title={edit.id ? edit.name_uz : `${LABEL[edit.kind]}: yangi`} onClose={() => setEdit(null)} onSave={async () => {
        const { id, ...v } = edit, slug = id ? v.slug : slugify(v.name_uz);
        const body = { ...v, slug, asset_key: v.kind === 'topping' ? v.asset_key || slug : v.asset_key || LOOKS[v.kind]?.[0]?.[0] || null };
        await api(id ? `/admin/catalog/${id}` : '/admin/catalog', id ? 'PUT' : 'POST', body); reload();
      }}>
        <Field label="Nomi"><input required className="field" maxLength={80} value={edit.name_uz} onChange={(e) => set({ name_uz: e.target.value })} /></Field>
        <Field label="Narx, so‘m" hint={edit.kind === 'base_pizza' ? 'Asos narxi. Masalliqlar ustiga qo‘shiladi.' : edit.kind === 'topping' ? 'Bir porsiya, 30 sm uchun' : undefined}><NumInput value={edit.price_uzs} onChange={(price_uzs) => set({ price_uzs })} /></Field>
        <Field label="Tavsif"><input className="field" maxLength={200} value={edit.description_uz} onChange={(e) => set({ description_uz: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          {edit.kind === 'topping' && <><Field label="Eng ko‘p porsiya (1–3)"><NumInput value={edit.max_count} onChange={(max_count) => set({ max_count })} /></Field><Field label="Porsiyadagi bo‘laklar"><NumInput value={edit.pieces_per_serving} onChange={(pieces_per_serving) => set({ pieces_per_serving })} /></Field><Field label="Qatlam tartibi" hint="Katta raqam ustda turadi"><NumInput value={edit.layer_order} onChange={(layer_order) => set({ layer_order })} /></Field></>}
          <Field label="Ro‘yxatdagi o‘rni"><NumInput value={edit.sort_order} onChange={(sort_order) => set({ sort_order })} /></Field>
        </div>
        {LOOKS[edit.kind] && <div><span className="mb-1.5 block text-[14px] text-ash">Pizzada ko‘rinishi</span><div role="radiogroup" aria-label="Pizzada ko‘rinishi" className="grid grid-cols-3 gap-2">{LOOKS[edit.kind]!.map(([key, label]) => { const cur = edit.asset_key || (LOOKS[edit.kind]!.some(([x]) => x === edit.slug) ? edit.slug : LOOKS[edit.kind]![0]![0]); return <button key={key} type="button" role="radio" aria-checked={cur === key} onClick={() => set({ asset_key: key })} className={`rounded-xl border-2 bg-ink p-2 text-[13px] ${cur === key ? 'border-ember' : 'border-line'}`}><img src={PHOTO[edit.kind]!(key)} alt="" className="mx-auto mb-1 size-16" />{label}</button>; })}</div></div>}
        {r && <fieldset className="space-y-3 border-t border-line pt-4"><legend className="sr-only">Retsept</legend><h3 className="font-semibold">Retsept</h3>
          <div className="grid grid-cols-2 gap-3">{(['dough', 'sauce'] as const).map((k) => <Field key={k} label={LABEL[k]}><select className="field" value={r[k]} onChange={(e) => set({ recipe_json: { ...r, [k]: e.target.value } })}>{of(k).map((c) => <option key={c.slug} value={c.slug}>{c.name_uz}</option>)}</select></Field>)}
            {of('topping').map((t) => <Field key={t.slug} label={t.name_uz}><select className="field" value={r.toppings.find((x) => x.slug === t.slug)?.count ?? 0} onChange={(e) => { const count = Number(e.target.value), rest = r.toppings.filter((x) => x.slug !== t.slug); set({ recipe_json: { ...r, toppings: count ? [...rest, { slug: t.slug, count }] : rest } }); }}>{Array.from({ length: t.max_count + 1 }, (_, i) => <option key={i} value={i}>{i ? `${i} porsiya` : 'Yo‘q'}</option>)}</select></Field>)}</div></fieldset>}
        <Check label="Hozir mavjud" on={edit.is_available} onChange={(is_available) => set({ is_available })} />
      </Editor>}
    </>
  );
}
