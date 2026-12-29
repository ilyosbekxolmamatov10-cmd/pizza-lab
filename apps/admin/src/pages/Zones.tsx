import { formatUzs, type DeliveryZone, type GeoPolygon } from '@pizza-lab/shared';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Pencil, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api, useLoad, type Page } from '../api';
import { Check, Editor, Field, Note, NumInput, Title } from '../ui';

type Draft = Omit<DeliveryZone, 'id'> & { id?: number };
export default function Zones({ canEdit }: Page) {
  const { data, error, reload } = useLoad<DeliveryZone[]>('/admin/zones'), [edit, setEdit] = useState<Draft | null>(null);
  const set = (p: Partial<Draft>) => setEdit((e) => e && { ...e, ...p });
  return (
    <>
      <Title action={canEdit && <button className="btn" onClick={() => setEdit({ name_uz: '', fee_uzs: 0, min_order_uzs: 0, travel_minutes: 20, polygon_geojson: null, is_active: true })}><Plus size={16} />Hudud qo‘shish</button>}>Yetkazish hududlari</Title>
      {!data ? <Note>{error || 'Yuklanmoqda…'}</Note> : <ul>{data.map((z) => <li key={z.id} className="flex min-h-16 items-center gap-3 border-b border-line py-2"><span className={`min-w-0 flex-1 ${z.is_active ? '' : 'text-ash'}`}>{z.name_uz}{!z.is_active && ' (o‘chirilgan)'}<span className="block text-[13.5px] text-ash">Yo‘l {z.travel_minutes} daqiqa, eng kam buyurtma {formatUzs(z.min_order_uzs)}, {z.polygon_geojson ? 'xaritada chizilgan' : 'mijoz ro‘yxatdan tanlaydi'}</span></span><span className="whitespace-nowrap text-gold tabular-nums">{formatUzs(z.fee_uzs)}</span>{canEdit && <button aria-label={`${z.name_uz}: tahrirlash`} className="grid size-10 place-items-center rounded-full bg-dough" onClick={() => setEdit(z)}><Pencil size={15} /></button>}</li>)}</ul>}
      {edit && <Editor title={edit.id ? edit.name_uz : 'Yangi hudud'} onClose={() => setEdit(null)} onSave={async () => { const { id, ...v } = edit; await api(id ? `/admin/zones/${id}` : '/admin/zones', id ? 'PUT' : 'POST', v); reload(); }}>
        <Field label="Nomi"><input required className="field" maxLength={80} value={edit.name_uz} onChange={(e) => set({ name_uz: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3"><Field label="Yetkazish narxi, so‘m"><NumInput value={edit.fee_uzs} onChange={(fee_uzs) => set({ fee_uzs })} /></Field><Field label="Eng kam buyurtma, so‘m"><NumInput value={edit.min_order_uzs} onChange={(min_order_uzs) => set({ min_order_uzs })} /></Field><Field label="Yo‘l vaqti, daqiqa" hint="Kutish vaqtiga qo‘shiladi"><NumInput value={edit.travel_minutes} onChange={(travel_minutes) => set({ travel_minutes })} /></Field></div>
        <PolygonEditor value={edit.polygon_geojson} onChange={(polygon_geojson) => set({ polygon_geojson })} />
        <Check label="Hudud faol" on={edit.is_active} onChange={(is_active) => set({ is_active })} />
      </Editor>}
    </>
  );
}

function PolygonEditor({ value, onChange }: { value: GeoPolygon | null; onChange: (p: GeoPolygon | null) => void }) {
  const el = useRef<HTMLDivElement>(null), layer = useRef<L.LayerGroup>(null);
  const [pts, setPts] = useState<[number, number][]>(() => value?.coordinates[0]!.slice(0, -1).map(([x, y]) => [x!, y!]) ?? []), touched = useRef(false);
  useEffect(() => {
    const map = L.map(el.current!).setView([41.3111, 69.2797], 11);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
    layer.current = L.layerGroup().addTo(map);
    if (pts.length) map.fitBounds(L.latLngBounds(pts.map(([x, y]) => [y, x])));
    map.on('click', (e) => { touched.current = true; setPts((p) => [...p, [+e.latlng.lng.toFixed(6), +e.latlng.lat.toFixed(6)]]); });
    const t = setTimeout(() => map.invalidateSize(), 100);
    return () => { clearTimeout(t); map.remove(); };
  }, []);
  useEffect(() => {
    const g = layer.current!; g.clearLayers();
    const ll = pts.map(([x, y]) => [y, x] as [number, number]);
    if (ll.length > 1) L.polygon(ll, { color: '#ff5722', weight: 2 }).addTo(g);
    ll.forEach((p) => L.circleMarker(p, { radius: 5, color: '#141414', fillColor: '#ff5722', fillOpacity: 1 }).addTo(g));
    if (touched.current) onChange(pts.length >= 3 ? { type: 'Polygon', coordinates: [[...pts, pts[0]!]] } : null);
  }, [pts]);
  const change = (p: [number, number][]) => { touched.current = true; setPts(p); };
  return <div><span className="mb-1.5 block text-[14px] text-ash">Chegara (ixtiyoriy): xaritada kamida 3 nuqta bosing</span><div ref={el} className="z-0 h-64 rounded-xl" /><div className="mt-2 flex gap-2"><button type="button" className="btn btn-quiet" disabled={!pts.length} onClick={() => change(pts.slice(0, -1))}>Oxirgi nuqtani olish</button><button type="button" className="btn btn-quiet" disabled={!pts.length} onClick={() => change([])}>Tozalash</button></div></div>;
}
