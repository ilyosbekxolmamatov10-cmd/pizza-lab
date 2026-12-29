import type { CatalogItem, PizzaLine } from '@pizza-lab/shared';
import { Heart, RotateCcw, Share2 } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { BakeScene } from '../components/BakeScene';
import { FlightLayer, type FlightHandle } from '../components/FlightLayer';
import { PizzaCanvas } from '../components/PizzaCanvas';
import { SaveSheet } from '../components/SaveSheet';
import { StickyBar } from '../components/StickyBar';
import { OptionCard, RecipeCard, ToppingCard } from '../components/ToppingCard';
import { Back, Segmented } from '../components/ui';
import { BLEED, assetOf, layerFallback, layerUrl, loadImage, loadSprite, lookOf, paints, spriteNow } from '../lib/art';
import { signedIn } from '../lib/api';
import { bakePizza } from '../lib/bake';
import { flyToCart } from '../lib/motion';
import { isLite } from '../lib/perf';
import type { Half, Piece } from '../lib/placementEngine';
import { defaultPizza, linePrice, pizzaTitle, signature, type Menu } from '../lib/pricing';
import { sharePizza } from '../lib/share';
import { play } from '../lib/sound';
import { tap } from '../lib/telegram';
import { useBasePizzas } from '../lib/useBasePizzas';
import { countsOf, piecesFor, takeHandoff, useBuilder } from '../store/builder';
import { useCart } from '../store/cart';
import { useFavoriteOf, useFavorites } from '../store/favorites';
import { useMenu } from '../store/menu';
import { takeOrigin, toast } from '../store/ui';

type Tab = 'recipe' | 'topping' | 'dough' | 'sauce';

export default function Builder() {
  const { base = 'custom' } = useParams(), [search] = useSearchParams(), editId = search.get('edit') ?? undefined;
  const menu = useMenu(), nav = useNavigate();
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    const edit = useCart.getState().items.find((i) => i.id === editId), given = takeHandoff();
    const line = edit?.line.type === 'pizza' ? edit.line : given ?? defaultPizza(menu, base);
    if (!line) return void nav('/', { replace: true });
    useBuilder.getState().open(line, edit?.pieces ?? piecesFor(menu, line), edit?.id);
    setReady(true);
  }, []);
  if (menu.by.get(base)?.kind !== 'base_pizza') return <Navigate to="/" replace />;
  return ready ? <Lab /> : null;
}

/** Katta suratlar yuklanguncha ro'yxatdagi tayyor kichik surat turadi: pizza hech qachon bo'lak-bo'lak chiqmaydi */
function useFirstPhoto(menu: Menu, line: PizzaLine, pieces: Piece[]) {
  const [ghost, setGhost] = useState<string | null>(null), [ready, setReady] = useState(false), [warm, setWarm] = useState(false);
  useEffect(() => {
    let on = true;
    bakePizza(menu, line, pieces).then((u) => { if (on) setGhost(u); }, () => {});
    void Promise.allSettled([...paints(lookOf(menu, line, pieces, 'hi')).map((p) => loadImage(p.src, layerFallback(p.src))), ...[...new Set(pieces.map((p) => p.key))].map((k) => loadSprite(assetOf(menu, k), 'hi'))])
      .then(() => { if (on) setReady(true); });
    // Qolgan variantlar va pech sahnasi bo'sh vaqtda yuklanadi: tanlaganda kutilmaydi
    const t = setTimeout(() => {
      const get = (src: string) => void loadImage(src, layerFallback(src)).catch(() => {});
      for (const c of menu.catalog) if (c.is_available) {
        const a = c.asset_key || c.slug;
        if (c.kind === 'topping') void loadSprite(a, 'hi').catch(() => {});
        if (c.kind === 'dough') get(layerUrl('dough', a, 'hi'));
        if (c.kind === 'sauce') { get(layerUrl('sauce', a, 'hi')); get(layerUrl('cheese', a, 'hi')); }
      }
      if (on && !isLite()) { setWarm(true); get('/media/scene-fire.webp'); }
    }, 1200);
    return () => { on = false; clearTimeout(t); };
  }, []);
  return { ghost, ready, warm };
}

const OVEN_PX = 640;
const HALF_NAME: Record<Half, string> = { left: 'Chap yarmi', right: 'O‘ng yarmi' };
const Disc = ({ half }: { half: Half }) => <svg viewBox="0 0 20 20" className="size-[18px]" aria-hidden><circle cx="10" cy="10" r="8.2" fill="none" stroke="currentColor" strokeWidth="2" /><path d={half === 'left' ? 'M10 2a8 8 0 0 0 0 16Z' : 'M10 2a8 8 0 0 1 0 16Z'} fill="currentColor" /></svg>;

function Lab() {
  const menu = useMenu(), nav = useNavigate(), recipes = useBasePizzas();
  const { pieces, patch, editId, side, setSide, setSauce, fillHalf } = useBuilder(), line = useBuilder((s) => s.line)!;
  const [tab, setTab] = useState<Tab>('topping'), [air, setAir] = useState<ReadonlySet<string>>(new Set()), [mark, setMark] = useState(0);
  const [saving, setSaving] = useState(false), [oven, setOven] = useState<{ photo: string; from: DOMRect } | null>(null);
  const stage = useRef<HTMLDivElement>(null), thump = useRef<HTMLDivElement>(null), flight = useRef<FlightHandle>(null);
  const { ghost, ready, warm } = useFirstPhoto(menu, line, pieces);
  const scale = menu.sizes.find((s) => s.size_cm === line.size_cm)?.visual_scale ?? 1, start = useRef(signature(line)).current;
  const favorite = useFavoriteOf(line), title = pizzaTitle(menu, line);
  useEffect(() => { void useFavorites.getState().load(); }, []);
  // Pech sahnasi surati bo'sh paytda oldindan chiziladi: tugma bosilganda kutilmaydi
  useEffect(() => {
    if (!ready || isLite() || editId) return;
    const t = setTimeout(() => void bakePizza(menu, line, pieces, OVEN_PX).catch(() => {}), 800);
    return () => clearTimeout(t);
  }, [ready, line.dough, line.sauce, line.half, pieces]);

  // Doiradan to'liq ekranga: xuddi shu pizza eski joyidan uchib kelib stolga tushadi
  useLayoutEffect(() => {
    const from = takeOrigin(), el = stage.current;
    if (!el || isLite()) return;
    const to = el.getBoundingClientRect();
    const first = from
      ? `translate(${from.left + from.width / 2 - to.left - to.width / 2}px,${from.top + from.height / 2 - to.top - to.height / 2}px) scale(${from.width / to.width / scale})`
      : 'translateY(-40px) scale(1.24) rotate(-16deg)';
    el.animate([{ transform: first, opacity: from ? 1 : 0, easing: 'cubic-bezier(.22,.9,.3,1)' }, { transform: 'scale(1.03)', opacity: 1, offset: 0.76, easing: 'ease-in' }, { transform: 'none', opacity: 1 }], { duration: from ? 580 : 480 });
  }, []);

  const press = () => { if (!isLite()) thump.current?.animate([{ transform: 'scale(1)' }, { transform: 'scale(.975)' }, { transform: 'scale(1.008)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' }); };
  const add = useCallback((item: CatalogItem, from: DOMRect) => {
    const ids = useBuilder.getState().add(menu, item.slug);
    if (!ids) return;
    tap();
    setAir((s) => new Set([...s, ...ids]));
    flight.current!.fly(spriteNow(assetOf(menu, item.slug), 'hi'), from, stage.current!.getBoundingClientRect(), () => {
      tap('medium'); play('drop', 0.42, Math.random() * 5 - 2.5); press();
      setAir((s) => { const n = new Set(s); ids.forEach((id) => n.delete(id)); return n; });
    });
  }, [menu]);
  const remove = useCallback((slug: string) => { tap('rigid'); play('lift', 0.3, Math.random() * 3); useBuilder.getState().remove(slug); }, []);
  const pickHalf = (h: Half) => {
    tap('medium');
    if (side === h) { setSide('whole'); if (tab === 'recipe') setTab('topping'); return; }
    // Birinchi marta yarmini tanlaganda tayyor retseptlar ochiladi: "yarmi pepperoni, yarmi tovuqli" ikki bosishda
    if (side === 'whole' && tab !== 'sauce') setTab('recipe');
    setSide(h);
  };
  const reset = () => {
    const fresh = defaultPizza(menu, line.base);
    if (!fresh) return;
    tap('rigid'); play('lift', 0.3); setAir(new Set()); setTab('topping');
    useBuilder.getState().open({ ...fresh, qty: line.qty }, piecesFor(menu, fresh), editId);
  };
  const heart = async () => {
    if (!signedIn) return toast('Saqlash uchun ilovani Telegram orqali oching', 'error');
    tap();
    if (!favorite) return setSaving(true);
    try { await useFavorites.getState().remove(favorite.id); toast('Sevimlilardan olib tashlandi'); } catch (e) { toast((e as Error).message, 'error'); }
  };

  const groups = useMemo(() => {
    const of = (kind: string) => menu.catalog.filter((c) => c.kind === kind);
    return { topping: of('topping'), dough: of('dough'), sauce: of('sauce') };
  }, [menu]);
  const sauceNow = side === 'right' ? line.half?.sauce ?? line.sauce : line.sauce, sauceMixed = side === 'whole' && !!line.half && line.half.sauce !== line.sauce;
  const baseNow = side === 'right' ? line.half?.base ?? line.base : line.base;

  const busy = useRef(false);
  const leave = (photo: string | null, at: DOMRect) => {
    nav('/');
    if (photo) { flyToCart(photo, at); play('whoosh', 0.3); }
    toast(`${title} savatda`, 'ok', { photo, to: '/cart', label: 'Ochish' });
  };
  const save = () => {
    if (busy.current) return;
    busy.current = true;
    // Avval savatga yoziladi: pech sahnasi paytida ilova yopilsa ham pizza yo'qolmaydi
    useCart.getState().put(line, pieces, editId);
    tap('medium');
    if (editId) { toast('O‘zgarishlar saqlandi'); return nav('/cart'); }
    // Suratdagi pizza stoldagisi bilan bir xil o'lchamda uchib chiqsin: hajm va surat cheti hisobga olinadi
    const r = stage.current!.getBoundingClientRect(), w = r.width * scale * BLEED, from = new DOMRect(r.left + (r.width - w) / 2, r.top + (r.width - w) / 2, w, w);
    bakePizza(menu, line, pieces, OVEN_PX).then((photo) => (isLite() ? leave(photo, from) : setOven({ photo, from })), () => leave(null, from));
  };
  const corner = 'grid size-10 place-items-center rounded-full bg-dough/90 transition-transform active:scale-90';
  return (
    <div className="relative flex h-full flex-col overflow-hidden" style={{ paddingTop: 'var(--top)' }}>
      <div className="stage relative min-h-0 flex-1">
        <div className="absolute inset-0 grid place-items-center">
          <div ref={stage} className="stage-pizza relative aspect-square">
            <span className="puff" />
            <div ref={thump}>
              {/* Kichik surat ostida, katta qatlamlar tayyor bo'lgach ustida ochiladi */}
              {!ready && ghost && <img src={ghost} alt="" className="layer" style={{ transform: `scale(${scale})` }} />}
              <div className={`transition-opacity duration-200 ${ready ? 'opacity-100' : 'opacity-0'}`}><PizzaCanvas line={line} pieces={pieces} scale={scale} hidden={air} label={`${title}, ${line.size_cm} sm`} /></div>
            </div>
            {side !== 'whole' && (
              <div className="fx-fade absolute inset-0 z-20" style={{ transform: `scale(${scale})` }}>
                {(['left', 'right'] as const).map((h) => <button key={h} type="button" tabIndex={-1} aria-hidden onClick={() => { if (h !== side) pickHalf(h); }} className={`absolute inset-y-0 w-1/2 transition-colors duration-300 ${h === 'left' ? 'left-0 rounded-l-full' : 'right-0 rounded-r-full'} ${h === side ? 'bg-transparent' : 'bg-ink/60'}`} />)}
                <span className="absolute -inset-y-[3%] left-1/2 w-[2.5px] -translate-x-1/2 rounded-full bg-cream" />
              </div>
            )}
            {mark > 0 && (
              <div key={mark} aria-hidden className="size-mark pointer-events-none absolute top-1/2 left-1/2 z-30 flex h-7 items-center" style={{ width: `${scale * 100}%` }}>
                <span className="h-full w-[3px] rounded bg-cream" /><span className="h-[3px] flex-1 bg-cream" /><span className="font-display rounded-full bg-cream px-3.5 py-1.5 text-[16px] font-bold whitespace-nowrap text-ink">{line.size_cm} sm</span><span className="h-[3px] flex-1 bg-cream" /><span className="h-full w-[3px] rounded bg-cream" />
              </div>
            )}
          </div>
        </div>
        <div className="pointer-events-none absolute inset-x-3 top-2 z-30 flex items-start justify-between *:pointer-events-auto">
          <span className="flex flex-col gap-2"><Back to={editId ? '/cart' : '/'} />
            {signature(line) !== start && <button type="button" aria-label="Boshlang‘ich holatga qaytarish" onClick={reset} className={`rise ${corner}`}><RotateCcw size={18} /></button>}</span>
          <span className="flex flex-col gap-2">
            <button type="button" aria-label={favorite ? 'Sevimlilardan olib tashlash' : 'Sevimlilarga saqlash'} aria-pressed={!!favorite} onClick={heart} className={corner}><Heart size={19} className={favorite ? 'fill-ember text-ember' : ''} /></button>
            <button type="button" aria-label="Do‘stga yuborish" onClick={() => { tap(); void sharePizza(favorite?.name ?? title, line); }} className={corner}><Share2 size={18} /></button>
          </span>
        </div>
        <div className="pointer-events-none absolute inset-x-3 bottom-1 z-30 flex justify-between *:pointer-events-auto">
          {(['left', 'right'] as const).map((h) => (
            <button key={h} type="button" aria-pressed={side === h} onClick={() => pickHalf(h)} className={`flex h-10 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold transition-colors ${h === 'right' ? 'flex-row-reverse' : ''} ${side === h ? 'bg-ember text-ink' : 'bg-dough/90 text-cream'}`}><Disc half={h} />{HALF_NAME[h]}</button>
          ))}
        </div>
      </div>

      <div className="rise relative z-20 shrink-0 bg-linear-to-t from-ink from-70% to-transparent pt-1.5" style={{ animationDelay: '90ms' }}>
        <div className="flex items-center gap-3 px-4">
          <h1 className={`font-display on-photo line-clamp-2 min-w-0 flex-1 leading-tight font-semibold text-balance max-[359px]:text-[13px] ${title.length > 14 ? 'text-[14px]' : 'text-[17px]'}`}>{title}</h1>
          <div className="w-[198px] shrink-0 max-[359px]:w-[164px]"><Segmented label="Hajm" value={line.size_cm} onChange={(size_cm) => { patch({ size_cm }); setMark((m) => m + 1); }} options={menu.sizes.map((s) => ({ value: s.size_cm, label: `${s.size_cm} sm` }))} /></div>
        </div>
        <div role="tablist" className="no-bar mt-1.5 flex gap-5 overflow-x-auto px-4">
          {([...(side === 'whole' ? [] : [['recipe', 'Retseptlar'] as const]), ['topping', 'Masalliqlar'], ['dough', 'Xamir'], ['sauce', 'Sous']] as const).map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => { tap(); setTab(k); }} className={`min-h-11 border-b-2 text-[15px] font-semibold whitespace-nowrap ${tab === k ? 'border-ember text-cream' : 'border-transparent text-ash'}`}>{label}</button>
          ))}
        </div>
        <div key={tab} role={tab === 'dough' || tab === 'sauce' ? 'radiogroup' : undefined} aria-label={tab === 'dough' ? 'Xamir' : tab === 'sauce' ? 'Sous' : undefined} className="tray no-bar flex snap-x scroll-px-4 gap-2.5 overflow-x-auto px-4 pt-7 pb-3">
          {tab === 'topping' && groups.topping.map((t) => { const n = countsOf(line, t.slug); return <ToppingCard key={t.slug} item={t} asset={assetOf(menu, t.slug)} left={n.left} right={n.right} side={side} onAdd={add} onRemove={remove} />; })}
          {tab === 'recipe' && recipes.filter((r) => r.item.slug !== 'custom').map((r) => <RecipeCard key={r.item.slug} item={r.item} line={r.line} pieces={r.pieces} on={baseNow === r.item.slug} onPick={() => { tap('medium'); play('drop', 0.45); press(); fillHalf(menu, r.item.slug); }} />)}
          {tab === 'dough' && groups.dough.map((o) => <OptionCard key={o.slug} item={o} src={layerUrl('dough', assetOf(menu, o.slug), 'sm')} on={line.dough === o.slug} onPick={() => { tap(); patch({ dough: o.slug }); }} />)}
          {tab === 'sauce' && groups.sauce.map((o) => <OptionCard key={o.slug} item={o} half={side !== 'whole'} src={layerUrl('sauce', assetOf(menu, o.slug), 'sm')} on={!sauceMixed && sauceNow === o.slug} onPick={() => { tap(); play('drop', 0.25, -5); setSauce(o.slug); }} />)}
        </div>
      </div>
      <StickyBar label="Jami narx" total={linePrice(menu, line)} onClick={save}>{editId ? 'Saqlash' : 'Savatga qo‘shish'}</StickyBar>
      <FlightLayer ref={flight} />
      {saving && <SaveSheet line={line} pieces={pieces} onClose={() => setSaving(false)} />}
      {warm && !oven && <video src="/media/scene-fire.mp4" muted playsInline preload="auto" tabIndex={-1} aria-hidden className="hidden" />}
      {oven && <BakeScene photo={oven.photo} from={oven.from} onDone={(at) => leave(oven.photo, at)} />}
    </div>
  );
}
