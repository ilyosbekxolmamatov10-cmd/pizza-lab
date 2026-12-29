import { orderedCount, type OrderItemView, type OrderView, type PizzaLine } from '@pizza-lab/shared';
import { piecesFor } from '../store/builder';
import type { Piece } from './placementEngine';
import type { Menu } from './pricing';

export const itemLine = (i: OrderItemView): PizzaLine | null => i.item_type !== 'custom_pizza' ? null : {
  type: 'pizza', base: i.catalog_slug ?? 'custom', size_cm: i.size_cm ?? 30, dough: i.dough_key ?? 'classic', sauce: i.sauce_key ?? 'tomato', qty: i.qty,
  half: i.half_slug && i.half_sauce_key ? { base: i.half_slug, sauce: i.half_sauce_key } : null, toppings: i.toppings_json.map((t) => ({ slug: t.slug, ...orderedCount(t) })),
};
const cache = new Map<number, { line: PizzaLine; pieces: Piece[] }>();
/** Buyurtmadagi pizzani suratga tayyorlash */
export function itemPizza(menu: Menu, i: OrderItemView): { line: PizzaLine; pieces: Piece[] } | null {
  let v = cache.get(i.id);
  const line = v ? v.line : itemLine(i);
  if (!line) return null;
  if (!v) cache.set(i.id, (v = { line, pieces: piecesFor(menu, line) }));
  return v;
}
export const orderPizza = (menu: Menu, o: OrderView) => { for (const i of o.items) { const p = itemPizza(menu, i); if (p) return p; } return null; };
