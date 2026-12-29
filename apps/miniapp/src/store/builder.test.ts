import { beforeEach, describe, expect, it } from 'vitest';
import type { CatalogItem } from '@pizza-lab/shared';
import { defaultPizza, describe as text, fitToMenu, linePrice, pizzaTitle, signature, type Menu } from '../lib/pricing';
import { countsOf, piecesFor, useBuilder } from './builder';

const item = (slug: string, kind: CatalogItem['kind'], price_uzs: number, o: Partial<CatalogItem> = {}): CatalogItem => ({ id: 1, slug, name_uz: slug, kind, price_uzs, max_count: 3, layer_order: 10, asset_key: null, is_available: true, description_uz: '', pieces_per_serving: 6, recipe_json: null, sort_order: 1, ...o });
const recipe = (sauce: string, ...t: string[]) => ({ dough: 'classic', sauce, toppings: t.map((slug) => ({ slug, count: 2 })) });
const catalog = [
  item('custom', 'base_pizza', 35000, { recipe_json: recipe('tomato') }), item('pep', 'base_pizza', 35000, { recipe_json: recipe('tomato', 'mozzarella', 'pepperoni') }), item('bbq', 'base_pizza', 45000, { recipe_json: recipe('smoky', 'chicken') }),
  item('classic', 'dough', 0), item('tomato', 'sauce', 0), item('smoky', 'sauce', 4000), item('mozzarella', 'topping', 8000), item('pepperoni', 'topping', 11000), item('chicken', 'topping', 10000), item('yoq', 'topping', 5000, { is_available: false }),
];
const menu = { catalog, by: new Map(catalog.map((c) => [c.slug, c])), sizes: [{ size_cm: 30, visual_scale: 1, price_factor_pct: 100 }] } as unknown as Menu;
const st = useBuilder.getState, line = () => st().line!, n = (slug: string) => { const c = countsOf(line(), slug); return [c.left, c.right]; };
const open = (base: string) => { const l = defaultPizza(menu, base)!; st().open(l, piecesFor(menu, l)); };

describe('konstruktor: yarim-yarim', () => {
  beforeEach(() => open('custom'));
  it('butun rejimda ikki yarmiga, yarim rejimda bittasiga qo‘shadi; limit har yarmida alohida', () => {
    expect(st().add(menu, 'pepperoni')).toEqual(['pepperoni:left:0', 'pepperoni:right:0']);
    st().setSide('left');
    expect(st().add(menu, 'pepperoni')).toEqual(['pepperoni:left:1']);
    st().add(menu, 'pepperoni');
    expect(st().add(menu, 'pepperoni')).toBeNull();
    expect(n('pepperoni')).toEqual([3, 1]);
    // Butun rejimda chapda joy yo'q, faqat o'ngga tushadi
    st().setSide('whole');
    expect(st().add(menu, 'pepperoni')).toEqual(['pepperoni:right:1']);
    expect(st().add(menu, 'yoq')).toBeNull();
  });
  it('minus faqat tanlangan yarmini oladi, qolgan bo‘laklar o‘sha obyektlar', () => {
    st().add(menu, 'mozzarella'); st().add(menu, 'pepperoni');
    const before = st().pieces;
    st().setSide('right'); st().remove('pepperoni');
    expect(n('pepperoni')).toEqual([1, 0]);
    for (const p of st().pieces) expect(before).toContain(p);
    st().setSide('left'); st().remove('pepperoni');
    expect(line().toppings.map((t) => t.slug)).toEqual(['mozzarella']);
  });
  it('ikki retsept bitta pizzada: nom, sous va narx', () => {
    st().setSide('left'); st().fillHalf(menu, 'pep');
    st().setSide('right'); st().fillHalf(menu, 'bbq');
    expect(line()).toMatchObject({ base: 'pep', sauce: 'tomato', half: { base: 'bbq', sauce: 'smoky' } });
    expect(pizzaTitle(menu, line())).toBe('pep / bbq');
    expect([n('mozzarella'), n('pepperoni'), n('chicken')]).toEqual([[2, 0], [2, 0], [0, 2]]);
    // (35000+45000)/2 + (0+4000)/2 + 8000 + 11000 + 10000
    expect(linePrice(menu, line())).toBe(71000);
    expect(text(menu, line())).toBe('30 sm, classic\nChap yarmi: tomato sous, mozzarella ×2, pepperoni ×2\nO‘ng yarmi: smoky sous, chicken ×2');
    // Ikkala yarmi bir xil bo'lsa yana oddiy pizza
    st().fillHalf(menu, 'pep');
    expect([line().half, pizzaTitle(menu, line())]).toEqual([null, 'pep']);
  });
  it('sous: yarmiga alohida, butun rejimda ikkalasiga', () => {
    st().setSide('right'); st().setSauce('smoky');
    expect(line()).toMatchObject({ sauce: 'tomato', half: { sauce: 'smoky' } });
    st().setSide('whole'); st().setSauce('smoky');
    expect(line()).toMatchObject({ sauce: 'smoky', half: null });
  });
  it('saqlangan pizza bugungi menyuga moslanadi', () => {
    const old = { ...line(), base: 'yopilgan', sauce: 'smoky', toppings: [{ slug: 'yoq', left: 1, right: 1 }, { slug: 'chicken', left: 9, right: 1 }] };
    const { line: l, changed } = fitToMenu(menu, old);
    expect([changed, l.base, l.toppings]).toEqual([true, 'custom', [{ slug: 'chicken', left: 3, right: 1 }]]);
    expect(fitToMenu(menu, line()).changed).toBe(false);
  });
  it('bir xil pizza masalliq tartibidan qat’i nazar tanib olinadi', () => {
    const a = { ...line(), toppings: [{ slug: 'chicken', left: 1, right: 1 }, { slug: 'pepperoni', left: 0, right: 1 }] };
    expect(signature(a)).toBe(signature({ ...a, qty: 5, toppings: [...a.toppings].reverse() }));
    expect(signature(a)).not.toBe(signature({ ...a, toppings: [{ slug: 'chicken', left: 1, right: 1 }, { slug: 'pepperoni', left: 1, right: 0 }] }));
  });
});
