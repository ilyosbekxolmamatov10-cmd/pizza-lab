import { pizzaText, pizzaUnitPrice, type Bootstrap, type CatalogItem, type OrderLine, type PizzaLine, type ToppingCount } from '@pizza-lab/shared';

/** Darhol ko'rsatish uchun hisob; yakuniy summa doim serverdan keladi. */
export type Menu = Bootstrap & { by: Map<string, CatalogItem> };
const nameOf = (menu: Menu, slug: string) => menu.by.get(slug)?.name_uz ?? '';

export function linePrice(menu: Menu, l: OrderLine): number {
  const p = (s: string) => menu.by.get(s)?.price_uzs ?? 0;
  if (l.type === 'product') return p(l.slug);
  return pizzaUnitPrice({
    base: p(l.base), dough: p(l.dough), sauce: p(l.sauce), half: l.half && { base: p(l.half.base), sauce: p(l.half.sauce) },
    toppings: l.toppings.map((t) => ({ price: p(t.slug), left: t.left, right: t.right })),
  }, menu.sizes.find((s) => s.size_cm === l.size_cm)?.price_factor_pct ?? 100);
}
export function defaultPizza(menu: Menu, base: string): PizzaLine | null {
  const it = menu.by.get(base);
  if (it?.kind !== 'base_pizza') return null;
  const ok = (s: string) => menu.by.get(s)?.is_available;
  const r = it.recipe_json;
  return {
    type: 'pizza', base, size_cm: menu.sizes.some((s) => s.size_cm === 30) ? 30 : menu.sizes[0]!.size_cm, qty: 1, half: null,
    dough: r && ok(r.dough) ? r.dough : first(menu, 'dough'), sauce: r && ok(r.sauce) ? r.sauce : first(menu, 'sauce'),
    toppings: (r?.toppings ?? []).filter((t) => ok(t.slug)).map((t): ToppingCount => { const n = Math.min(t.count, menu.by.get(t.slug)!.max_count); return { slug: t.slug, left: n, right: n }; }),
  };
}
const first = (menu: Menu, kind: string) => menu.catalog.find((c) => c.kind === kind && c.is_available)?.slug ?? '';

/** Ikkala yarmi bir xil bo'lib qolsa, bu yana oddiy pizza */
export const tidy = (l: PizzaLine): PizzaLine => ({ ...l, half: l.half && (l.half.base !== l.base || l.half.sauce !== l.sauce) ? l.half : null, toppings: l.toppings.filter((t) => t.left + t.right > 0) });
/** Saqlangan, ulashilgan yoki eski buyurtmadagi pizzani bugungi menyuga moslaydi */
export function fitToMenu(menu: Menu, l: PizzaLine): { line: PizzaLine; changed: boolean } {
  let changed = false;
  const keep = (slug: string, kind: string) => { const it = menu.by.get(slug); if (it?.kind === kind && it.is_available) return slug; changed = true; return first(menu, kind); };
  const toppings = l.toppings.flatMap((t) => {
    const it = menu.by.get(t.slug);
    if (it?.kind !== 'topping' || !it.is_available) { changed = true; return []; }
    return [{ slug: t.slug, left: Math.min(t.left, it.max_count), right: Math.min(t.right, it.max_count) }];
  });
  const size = menu.sizes.some((s) => s.size_cm === l.size_cm) ? l.size_cm : menu.sizes[0]!.size_cm;
  const line = tidy({ ...l, size_cm: size, base: keep(l.base, 'base_pizza'), dough: keep(l.dough, 'dough'), sauce: keep(l.sauce, 'sauce'), half: l.half ? { base: keep(l.half.base, 'base_pizza'), sauce: keep(l.half.sauce, 'sauce') } : null, toppings });
  return { line, changed };
}
export const pizzaTitle = (menu: Menu, l: PizzaLine) => (l.half && l.half.base !== l.base ? `${nameOf(menu, l.base)} / ${nameOf(menu, l.half.base)}` : nameOf(menu, l.base));
export const describe = (menu: Menu, l: PizzaLine) => pizzaText({
  size: `${l.size_cm} sm`, dough: nameOf(menu, l.dough), sauce: nameOf(menu, l.sauce), halfSauce: l.half ? nameOf(menu, l.half.sauce) : null,
  toppings: l.toppings.map((t) => ({ name: nameOf(menu, t.slug), left: t.left, right: t.right })),
});
/** Bir xil pizzani tanib olish: soni va masalliqlar tartibi ahamiyatsiz */
export const signature = (l: OrderLine) => JSON.stringify(l.type === 'product' ? [l.slug] : [l.base, l.size_cm, l.dough, l.sauce, l.half ? [l.half.base, l.half.sauce] : 0, l.toppings.map((t) => [t.slug, t.left, t.right]).sort((a, b) => String(a[0]).localeCompare(String(b[0])))]);
