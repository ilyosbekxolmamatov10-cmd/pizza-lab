import { formatUzs, pizzaUnitPrice, remainingMinutes, type CatalogItem, type CatalogKind, type DeliveryZone, type PizzaSize, type PromoCode, type Quote, type QuoteInput } from '@pizza-lab/shared';
import type { Q } from '../db';
import { AppError } from '../errors';
import { findZone } from './geo';

export interface PricedLine {
  item_type: 'custom_pizza' | 'catalog_item'; title_uz: string; catalog_slug: string; size_cm: number | null; dough_key: string | null; sauce_key: string | null;
  half_slug: string | null; half_sauce_key: string | null;
  toppings_json: { slug: string; name_uz: string; left: number; right: number; price_uzs: number }[]; qty: number; unit_price_uzs: number;
}

/**
 * Yagona ishonchli narx hisobi. Mijozdan faqat slug va miqdor olinadi; narx, mavjudlik,
 * chegirma va yetkazish bazadan qayta hisoblanadi. `lock` — promo qatorini tranzaksiya oxirigacha ushlaydi.
 */
export async function calculate(q: Q, input: QuoteInput, opts: { lock?: boolean } = {}): Promise<{ quote: Quote; lines: PricedLine[] }> {
  const slugs = new Set<string>();
  for (const l of input.items) {
    if (l.type === 'product') slugs.add(l.slug);
    else [l.base, l.dough, l.sauce, l.half?.base, l.half?.sauce, ...l.toppings.map((t) => t.slug)].forEach((s) => { if (s) slugs.add(s); });
  }
  const items = new Map((await q.query<CatalogItem>('SELECT * FROM catalog_items WHERE slug = ANY($1)', [[...slugs]])).map((i) => [i.slug, i]));
  const sizes = new Map((await q.query<PizzaSize>('SELECT * FROM pizza_sizes')).map((s) => [s.size_cm, s]));

  const pick = (slug: string, kinds: CatalogKind[], index: number): CatalogItem => {
    const it = items.get(slug);
    if (!it || !kinds.includes(it.kind)) throw new AppError(422, 'ITEM_UNKNOWN', 'Savatdagi mahsulot menyuda topilmadi', { index });
    if (!it.is_available) throw new AppError(422, 'ITEM_UNAVAILABLE', `“${it.name_uz}” hozir mavjud emas. Uni savatdan olib tashlang.`, { index });
    return it;
  };

  const lines = input.items.map((l, index): PricedLine => {
    if (l.type === 'product') {
      const it = pick(l.slug, ['drink', 'extra_sauce'], index);
      if (l.qty > it.max_count) throw new AppError(422, 'MAX_COUNT', `“${it.name_uz}”: ko‘pi bilan ${it.max_count} ta`, { index });
      return { item_type: 'catalog_item', title_uz: it.name_uz, catalog_slug: it.slug, size_cm: null, dough_key: null, sauce_key: null, half_slug: null, half_sauce_key: null, toppings_json: [], qty: l.qty, unit_price_uzs: it.price_uzs };
    }
    const base = pick(l.base, ['base_pizza'], index), dough = pick(l.dough, ['dough'], index), sauce = pick(l.sauce, ['sauce'], index);
    const half = l.half ? { base: pick(l.half.base, ['base_pizza'], index), sauce: pick(l.half.sauce, ['sauce'], index) } : null;
    const size = sizes.get(l.size_cm);
    if (!size) throw new AppError(422, 'SIZE_UNKNOWN', 'Bunday o‘lcham yo‘q', { index });
    if (new Set(l.toppings.map((t) => t.slug)).size !== l.toppings.length) throw new AppError(422, 'DUPLICATE_TOPPING', 'Masalliq takrorlangan', { index });
    const toppings = l.toppings.map((t) => {
      const it = pick(t.slug, ['topping'], index);
      if (Math.max(t.left, t.right) > it.max_count) throw new AppError(422, 'MAX_COUNT', `“${it.name_uz}”: ko‘pi bilan ${it.max_count} porsiya`, { index });
      return { slug: it.slug, name_uz: it.name_uz, left: t.left, right: t.right, price_uzs: it.price_uzs };
    });
    return {
      item_type: 'custom_pizza', title_uz: half && half.base.slug !== base.slug ? `${base.name_uz} / ${half.base.name_uz}` : base.name_uz, catalog_slug: base.slug, half_slug: half?.base.slug ?? null, half_sauce_key: half?.sauce.slug ?? null, size_cm: size.size_cm, dough_key: dough.slug, sauce_key: sauce.slug, toppings_json: toppings, qty: l.qty,
      unit_price_uzs: pizzaUnitPrice({ base: base.price_uzs, dough: dough.price_uzs, sauce: sauce.price_uzs, half: half && { base: half.base.price_uzs, sauce: half.sauce.price_uzs }, toppings: toppings.map((t) => ({ price: t.price_uzs, left: t.left, right: t.right })) }, size.price_factor_pct),
    };
  });
  const subtotal = lines.reduce((s, l) => s + l.unit_price_uzs * l.qty, 0);
  const blockers: string[] = [];

  let zone: DeliveryZone | null = null;
  if (input.fulfillment === 'delivery') {
    const zones = await q.query<DeliveryZone>('SELECT * FROM delivery_zones WHERE is_active ORDER BY id');
    const found = findZone(zones, input.zone_id ?? null, input.lat ?? null, input.lng ?? null);
    zone = found.zone;
    if (found.error) blockers.push(found.error);
    if (zone && subtotal < zone.min_order_uzs) blockers.push(`“${zone.name_uz}” hududi uchun eng kam buyurtma: ${formatUzs(zone.min_order_uzs)}`);
  }

  let promo: Quote['promo'] = null;
  let discount = 0;
  const code = input.promo_code?.trim().toUpperCase();
  if (code) {
    const [p] = await q.query<PromoCode>(`SELECT * FROM promo_codes WHERE code=$1${opts.lock ? ' FOR UPDATE' : ''}`, [code]);
    const reason = !p || !p.is_active ? 'Bunday promo-kod yo‘q'
      : p.expires_at && new Date(p.expires_at).getTime() < Date.now() ? 'Promo-kod muddati tugagan'
      : p.usage_limit !== null && p.used_count >= p.usage_limit ? 'Promo-kod limiti tugagan'
      : subtotal < p.min_subtotal_uzs ? `Promo-kod ${formatUzs(p.min_subtotal_uzs)} dan yuqori buyurtmaga amal qiladi` : null;
    if (!reason) discount = p!.discount_type === 'percent' ? Math.floor((subtotal * p!.discount_value) / 100) : Math.min(p!.discount_value, subtotal);
    promo = { code, applied: !reason, message: reason ?? 'Promo-kod qo‘llandi' };
  }
  const [store] = await q.query<{ prep_minutes: number }>('SELECT prep_minutes FROM store_settings');
  const fee = zone?.fee_uzs ?? 0;
  return {
    lines,
    quote: {
      lines: lines.map((l) => ({ title_uz: l.title_uz, unit_price_uzs: l.unit_price_uzs, qty: l.qty, total_uzs: l.unit_price_uzs * l.qty })),
      subtotal_uzs: subtotal, delivery_fee_uzs: fee, discount_uzs: discount, total_uzs: subtotal + fee - discount,
      zone: zone && { id: zone.id, name_uz: zone.name_uz, min_order_uzs: zone.min_order_uzs }, promo, blockers,
      eta_minutes: remainingMinutes('received', store?.prep_minutes ?? 25, zone?.travel_minutes ?? 0)!,
    },
  };
}
