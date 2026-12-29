import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LocateFixed, MapPin } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useMenu } from '../store/menu';
import { toast } from '../store/ui';
import { Back } from './ui';

interface P { value: { lat: number; lng: number } | null; onPick: (p: { lat: number; lng: number }) => void; onClose: () => void }
export default function MapPicker({ value, onPick, onClose }: P) {
  const el = useRef<HTMLDivElement>(null), map = useRef<L.Map>(null), menu = useMenu();
  useEffect(() => {
    const mp = L.map(el.current!, { zoomControl: false }).setView(value ?? [41.3111, 69.2797], value ? 16 : 12);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(mp);
    for (const z of menu.zones) if (z.polygon_geojson) L.geoJSON(z.polygon_geojson, { style: { color: '#ff5722', weight: 2, fillOpacity: 0.08 }, interactive: false }).addTo(mp);
    map.current = mp;
    return () => { mp.remove(); };
  }, []);
  const locate = () => navigator.geolocation?.getCurrentPosition((p) => map.current?.setView([p.coords.latitude, p.coords.longitude], 17), () => toast('Joylashuv aniqlanmadi. Xaritani qo‘lda suring.', 'error'), { enableHighAccuracy: true, timeout: 10000 });
  return (
    <div className="fixed inset-0 z-50 mx-auto flex max-w-[520px] flex-col bg-ink" style={{ paddingTop: 'var(--top)' }}>
      <div className="flex min-h-14 items-center gap-3 px-4"><Back to="" onBack={onClose} /><p className="text-[15px]">Xaritani suring: belgi manzilingizda tursin</p></div>
      <div className="relative flex-1"><div ref={el} className="absolute inset-0 z-0" />
        <MapPin size={44} className="pointer-events-none absolute top-1/2 left-1/2 z-10 -translate-x-1/2 -translate-y-full fill-ember text-ink" />
        <button type="button" aria-label="Mening joylashuvim" onClick={locate} className="absolute right-4 bottom-8 z-10 grid size-12 place-items-center rounded-full bg-cream text-ink"><LocateFixed size={22} /></button>
      </div>
      <div className="px-4 pt-3" style={{ paddingBottom: 'calc(12px + var(--bottom))' }}><button type="button" className="btn w-full" onClick={() => { const c = map.current!.getCenter(); onPick({ lat: +c.lat.toFixed(6), lng: +c.lng.toFixed(6) }); }}>Shu nuqtani tanlash</button></div>
    </div>
  );
}
