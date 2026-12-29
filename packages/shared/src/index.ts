import { z } from 'zod';

export const ROLES = ['customer', 'operator', 'kitchen', 'courier', 'admin'] as const;
export type Role = (typeof ROLES)[number];
export const ROLE_LABELS: Record<Role, string> = {
  customer: 'Mijoz', operator: 'Operator', kitchen: 'Oshxona', courier: 'Kuryer', admin: 'Admin',
};

export const ORDER_FLOW = ['received', 'preparing', 'baking', 'delivering', 'delivered'] as const;
export const ORDER_STATUSES = [...ORDER_FLOW, 'cancelled'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type Fulfillment = 'delivery' | 'pickup';
export type PaymentMethod = 'cash' | 'card' | 'click' | 'payme';
export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded';

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = { cash: 'Naqd', card: 'Karta (terminal)', click: 'Click', payme: 'Payme' };
export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pending: 'To‘lanmagan', paid: 'To‘langan', failed: 'To‘lov o‘tmadi', refunded: 'Qaytarilgan',
};

/** Olib ketishda 4–5-bosqich nomi boshqacha, holat kodi bir xil. */
export function statusLabel(status: OrderStatus, fulfillment: Fulfillment = 'delivery'): string {
  if (fulfillment === 'pickup') {
    if (status === 'delivering') return 'Olib ketishga tayyor';
    if (status === 'delivered') return 'Topshirildi';
  }
  return {
    received: 'Buyurtma qabul qilindi', preparing: 'Pizza tayyorlanmoqda', baking: 'Pechda pishmoqda',
    delivering: 'Yetkazib berilmoqda', delivered: 'Yetkazildi', cancelled: 'Bekor qilindi',
  }[status];
}

export const KINDS = ['base_pizza', 'topping', 'dough', 'sauce', 'drink', 'extra_sauce'] as const;
export type CatalogKind = (typeof KINDS)[number];
export const SIZES = [25, 30, 35] as const;

const slug = z.string().regex(/^[a-z0-9_]{1,40}$/);
const uzs = z.number().int().min(0).max(100_000_000);

export const recipeSchema = z.object({
  dough: slug, sauce: slug,
  toppings: z.array(z.object({ slug, count: z.number().int().min(1).max(10) })).max(20),
});
export type Recipe = z.infer<typeof recipeSchema>;

export interface CatalogItem {
  id: number; slug: string; name_uz: string; kind: CatalogKind; price_uzs: number; max_count: number;
  layer_order: number; asset_key: string | null; is_available: boolean; description_uz: string;
  pieces_per_serving: number; recipe_json: Recipe | null; sort_order: number;
}
export interface PizzaSize { size_cm: number; visual_scale: number; price_factor_pct: number }
export interface DeliveryZone { id: number; name_uz: string; fee_uzs: number; min_order_uzs: number; travel_minutes: number; polygon_geojson: GeoPolygon | null; is_active: boolean }
export interface StoreSettings { brand_name: string; phone: string; address: string; working_hours: string; accepting_orders: boolean; prep_minutes: number; music_on: boolean }
export interface NewsPost { id: number; title_uz: string; body_uz: string; image_url: string | null; is_banner: boolean; is_published: boolean; created_at: string }
export interface PromoCode {
  id: number; code: string; discount_type: 'percent' | 'fixed'; discount_value: number; min_subtotal_uzs: number;
  expires_at: string | null; usage_limit: number | null; used_count: number; is_active: boolean;
}
export interface Bootstrap {
  catalog: CatalogItem[]; sizes: PizzaSize[]; zones: DeliveryZone[]; store: StoreSettings;
  banners: NewsPost[]; payment_methods: PaymentMethod[];
  /** Kamida 5 ta baho yig'ilgach ko'rsatiladi */
  rating: { average: number; count: number } | null;
}
export interface Me { id: number; tg_id: number; full_name: string; phone: string | null; role: Role }

// ---------- Savat / buyurtma (narx mijozdan qabul qilinmaydi) ----------
const servings = z.number().int().min(0).max(20);
/** Har bir masalliq pizzaning chap va o'ng yarmida nechta porsiya. Teng bo'lsa butun pizzaga yoyilgan. */
export const toppingSchema = z.object({ slug, left: servings, right: servings }).refine((t) => t.left + t.right > 0, { message: 'Masalliq miqdori bo‘sh' });
export type ToppingCount = z.infer<typeof toppingSchema>;
export const pizzaLineSchema = z.object({
  type: z.literal('pizza'), base: slug, size_cm: z.number().int(), dough: slug, sauce: slug,
  /** Yarim-yarim pizza: o'ng yarmi boshqa retsept yoki boshqa sousdan bo'lsa. base va sauce unda chap yarmini bildiradi. */
  half: z.object({ base: slug, sauce: slug }).nullish(),
  toppings: z.array(toppingSchema).max(30),
  qty: z.number().int().min(1).max(20),
});
export const productLineSchema = z.object({ type: z.literal('product'), slug, qty: z.number().int().min(1).max(20) });
export const lineSchema = z.discriminatedUnion('type', [pizzaLineSchema, productLineSchema]);
export type PizzaLine = z.infer<typeof pizzaLineSchema>;
export type OrderLine = z.infer<typeof lineSchema>;

const lat = z.number().min(-90).max(90);
const lng = z.number().min(-180).max(180);
export const quoteSchema = z.object({
  items: z.array(lineSchema).min(1).max(30),
  promo_code: z.string().trim().max(40).nullish(),
  fulfillment: z.enum(['delivery', 'pickup']),
  zone_id: z.number().int().nullish(),
  lat: lat.nullish(), lng: lng.nullish(),
});
export type QuoteInput = z.infer<typeof quoteSchema>;

export const phoneSchema = z.string().transform((s) => s.replace(/[\s()-]/g, ''))
  .pipe(z.string().regex(/^\+998\d{9}$/, 'Telefon raqami +998 XX XXX XX XX ko‘rinishida bo‘lsin'));

export const createOrderSchema = quoteSchema.extend({
  phone: phoneSchema,
  address_text: z.string().trim().max(300).nullish(),
  comment: z.string().trim().max(500).nullish(),
  payment_method: z.enum(['cash', 'card', 'click', 'payme']),
  idempotency_key: z.string().min(8).max(64),
  /** Faqat solishtirish uchun: farq bo'lsa server 409 qaytaradi. */
  expected_total: z.number().int(),
});
export type CreateOrderInput = z.infer<typeof createOrderSchema>;

export interface QuotedLine { title_uz: string; unit_price_uzs: number; qty: number; total_uzs: number }
export interface Quote {
  lines: QuotedLine[]; subtotal_uzs: number; delivery_fee_uzs: number; discount_uzs: number; total_uzs: number;
  zone: { id: number; name_uz: string; min_order_uzs: number } | null;
  promo: { code: string; applied: boolean; message: string } | null;
  /** Buyurtma berishga to'sqinlik qiladigan sabablar */
  blockers: string[];
  /** Taxminan necha daqiqada tayyor bo'ladi (yetkazishda yo'l bilan) */
  eta_minutes: number;
}

export interface OrderItemView {
  id: number; item_type: 'custom_pizza' | 'catalog_item'; title_uz: string; catalog_slug: string | null; size_cm: number | null;
  dough_key: string | null; sauce_key: string | null; dough_name: string | null; sauce_name: string | null;
  /** Yarim-yarim: o'ng yarmining retsepti va sousi */
  half_slug: string | null; half_sauce_key: string | null; half_sauce_name: string | null;
  toppings_json: OrderedTopping[]; qty: number; unit_price_uzs: number;
}
/** `count`: yarim-yarim qo'shilguncha berilgan eski buyurtmalar */
export interface OrderedTopping { slug: string; name_uz: string; left?: number; right?: number; count?: number }
export interface Review { stars: number; comment: string; created_at: string }
export interface OrderView {
  id: number; order_number: string; fulfillment: Fulfillment; address_text: string | null; lat: number | null; lng: number | null;
  comment: string | null; subtotal_uzs: number; delivery_fee_uzs: number; discount_uzs: number; total_uzs: number;
  payment_method: PaymentMethod; payment_status: PaymentStatus; status: OrderStatus; promo_code: string | null; created_at: string;
  contact_phone: string; cancel_reason: string | null; items: OrderItemView[];
  logs: { to_status: OrderStatus; created_at: string }[];
  /** Taxminiy tayyor bo'lish vaqti; onlayn to'lov kutilayotganda null */
  eta_at: string | null; review: Review | null;
  payment_url?: string | null;
  customer_name?: string; zone_name?: string | null; next_statuses?: OrderStatus[];
}

// ---------- Admin sxemalari ----------
export const catalogUpsertSchema = z.object({
  slug, name_uz: z.string().trim().min(1).max(80), kind: z.enum(KINDS), price_uzs: uzs,
  max_count: z.number().int().min(1).max(20), layer_order: z.number().int().min(0).max(1000),
  asset_key: slug.nullable(), is_available: z.boolean(), description_uz: z.string().trim().max(200),
  pieces_per_serving: z.number().int().min(1).max(12), sort_order: z.number().int().min(0).max(1000), recipe_json: recipeSchema.nullable(),
}).refine((v) => v.kind !== 'base_pizza' || v.recipe_json, { message: 'Tayyor pizza uchun retsept kerak', path: ['recipe_json'] })
  .refine((v) => v.kind !== 'topping' || v.max_count <= 3, { message: 'Masalliq uchun maksimal miqdor 3', path: ['max_count'] });
export const sizeUpdateSchema = z.object({ price_factor_pct: z.number().int().min(10).max(500) });

export const polygonSchema = z.object({
  type: z.literal('Polygon'),
  coordinates: z.array(z.array(z.tuple([lng, lat])).min(4)).min(1),
});
export type GeoPolygon = z.infer<typeof polygonSchema>;
export const zoneSchema = z.object({
  name_uz: z.string().trim().min(1).max(80), fee_uzs: uzs, min_order_uzs: uzs, travel_minutes: z.number().int().min(0).max(240), polygon_geojson: polygonSchema.nullable(), is_active: z.boolean(),
});
export const promoSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,30}$/, 'Kod: 3–30 ta lotin harfi yoki raqam'),
  discount_type: z.enum(['percent', 'fixed']), discount_value: z.number().int().min(1).max(100_000_000), min_subtotal_uzs: uzs,
  expires_at: z.iso.datetime({ offset: true }).nullable(), usage_limit: z.number().int().min(1).nullable(), is_active: z.boolean(),
}).refine((v) => v.discount_type !== 'percent' || v.discount_value <= 100, { message: 'Foiz 100 dan oshmasin', path: ['discount_value'] });
/** Ilova bilan keladigan tayyor banner suratlari */
export const BANNER_PHOTOS = ['/media/banner-pull.webp', '/media/banner-box.webp', '/media/banner-build.webp'] as const;
const imageUrl = z.union([z.enum(BANNER_PHOTOS), z.url({ protocol: /^https$/ })], { error: 'Tayyor suratni tanlang yoki https:// bilan boshlanadigan havola kiriting' });
export const newsSchema = z.object({
  title_uz: z.string().trim().min(1).max(120), body_uz: z.string().trim().max(3000),
  image_url: imageUrl.nullable(), is_banner: z.boolean(), is_published: z.boolean(),
});
export const settingsSchema = z.object({
  brand_name: z.string().trim().min(1).max(40), phone: z.string().trim().max(30), address: z.string().trim().max(200),
  working_hours: z.string().trim().max(60), accepting_orders: z.boolean(),
  prep_minutes: z.number().int().min(5).max(240), music_on: z.boolean(),
});
export const statusChangeSchema = z.object({ to: z.enum(ORDER_STATUSES), reason: z.string().trim().max(200).nullish() });

// ---------- Narx: mijoz (ko'rsatish) va server (haqiqiy hisob) uchun yagona formula ----------
export interface PizzaPrices { base: number; dough: number; sauce: number; half?: { base: number; sauce: number } | null; toppings: { price: number; left: number; right: number }[] }
/** Yarim porsiya yarim narx. Yarim-yarim pizzada asos va sous narxi ikki yarmining o'rtachasi. */
export function pizzaUnitPrice(p: PizzaPrices, factorPct: number): number {
  const avg = (a: number, b: number | undefined) => (a + (b ?? a)) / 2;
  const sum = avg(p.base, p.half?.base) + p.dough + avg(p.sauce, p.half?.sauce) + p.toppings.reduce((s, t) => s + (t.price * (t.left + t.right)) / 2, 0);
  return Math.round((sum * factorPct) / 100 / 500) * 500;
}

/** Mijoz va xodimlar qayerda bo'lmasin, vaqt doim Toshkent bo'yicha */
export function tashkentTime(iso: string): { day: string; time: string } {
  const [day, time] = new Intl.DateTimeFormat('ru-RU', { timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)).split(', ');
  return { day: day!, time: time! };
}

// ---------- Pizza tarkibi matnda ----------
export interface PizzaText { size: string; dough: string; sauce: string; halfSauce: string | null; toppings: { name: string; left: number; right: number }[] }
/**
 * Butun pizza bir qatorda, yarim-yarim esa uch qatorda: umumiy, chap, o'ng.
 * Savatda, oshxonada, admin panelda va Telegram xabarida bir xil o'qiladi.
 */
export function pizzaText(p: PizzaText): string {
  const n = (name: string, count: number) => `${name}${count > 1 ? ` ×${count}` : ''}`;
  const split = (p.halfSauce !== null && p.halfSauce !== p.sauce) || p.toppings.some((t) => t.left !== t.right);
  if (!split) return [p.size, p.dough, `${p.sauce} sous`, ...p.toppings.map((t) => n(t.name, t.left))].filter(Boolean).join(', ');
  const sameSauce = p.halfSauce === null || p.halfSauce === p.sauce;
  const side = (label: string, sauce: string, of: (t: PizzaText['toppings'][number]) => number) =>
    `${label}: ${[sameSauce ? '' : `${sauce} sous`, ...p.toppings.map((t) => { const extra = of(t) - Math.min(t.left, t.right); return extra > 0 ? n(t.name, extra) : ''; })].filter(Boolean).join(', ') || 'qo‘shimchasiz'}`;
  return [
    [p.size, p.dough, sameSauce ? `${p.sauce} sous` : '', ...p.toppings.map((t) => { const both = Math.min(t.left, t.right); return both ? n(t.name, both) : ''; })].filter(Boolean).join(', '),
    side('Chap yarmi', p.sauce, (t) => t.left), side('O‘ng yarmi', p.halfSauce ?? p.sauce, (t) => t.right),
  ].join('\n');
}
export const orderedCount = (t: OrderedTopping): { left: number; right: number } => ({ left: t.left ?? t.count ?? 0, right: t.right ?? t.count ?? 0 });
export const itemDetails = (i: OrderItemView): string => i.size_cm === null ? '' : pizzaText({
  size: `${i.size_cm} sm`, dough: i.dough_name ?? '', sauce: i.sauce_name ?? '', halfSauce: i.half_sauce_name,
  toppings: i.toppings_json.map((t) => ({ name: t.name_uz, ...orderedCount(t) })),
});

// ---------- Kutish vaqti ----------
/** Pechda pishish uchun o'rtacha vaqt */
export const BAKE_MINUTES = 10;
/** Shu holatdan boshlab taxminan necha daqiqa qoldi; null: vaqt ko'rsatilmaydi */
export function remainingMinutes(status: OrderStatus, prepMinutes: number, travelMinutes: number): number | null {
  if (status === 'received' || status === 'preparing') return prepMinutes + travelMinutes;
  if (status === 'baking') return Math.min(BAKE_MINUTES, prepMinutes) + travelMinutes;
  return status === 'delivering' && travelMinutes > 0 ? travelMinutes : null;
}

// ---------- Baho, sevimlilar, ulashish ----------
export const reviewSchema = z.object({ stars: z.number().int().min(1).max(5), comment: z.string().trim().max(500).default('') });
/** Saqlanadigan va ulashiladigan pizza: soni har doim 1 */
export const savedPizzaSchema = z.object({ name: z.string().trim().min(1, 'Pizzaga nom bering').max(40), line: pizzaLineSchema.transform((l) => ({ ...l, qty: 1 })) });
export interface Favorite { id: number; name: string; line: PizzaLine }
export interface SharedPizza { code: string; name: string; from: string; line: PizzaLine }

export const formatUzs = (n: number): string => `${String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '\u00A0')}\u00A0so‘m`;
