import type { DeliveryZone, GeoPolygon } from '@pizza-lab/shared';

const inRing = (lng: number, lat: number, ring: number[][]) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i] as [number, number], [xj, yj] = ring[j] as [number, number];
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
export const pointInPolygon = (lng: number, lat: number, p: GeoPolygon) =>
  inRing(lng, lat, p.coordinates[0]!) && !p.coordinates.slice(1).some((hole) => inRing(lng, lat, hole));

/** Xaritadagi nuqta mijoz tanlagan hududdan ustun: arzonroq hududni qo'lda tanlab bo'lmaydi. */
export function findZone(zones: DeliveryZone[], zoneId: number | null, lat: number | null, lng: number | null): { zone: DeliveryZone | null; error: string | null } {
  const chosen = zones.find((z) => z.id === zoneId) ?? null;
  if (lat !== null && lng !== null && zones.some((z) => z.polygon_geojson)) {
    const hit = zones.filter((z) => z.polygon_geojson && pointInPolygon(lng, lat, z.polygon_geojson)).sort((a, b) => a.fee_uzs - b.fee_uzs)[0];
    if (hit) return { zone: hit, error: null };
    if (chosen && !chosen.polygon_geojson) return { zone: chosen, error: null };
    return { zone: null, error: 'Bu manzilga hozircha yetkazib bermaymiz' };
  }
  return chosen ? { zone: chosen, error: null } : { zone: null, error: 'Yetkazish hududini tanlang' };
}
