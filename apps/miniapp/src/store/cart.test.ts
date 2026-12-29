import { beforeAll, describe, expect, it, vi } from 'vitest';

const disk = new Map<string, string>();
let useCart: typeof import('./cart').useCart;
beforeAll(async () => {
  const localStorage = { getItem: (k: string) => disk.get(k) ?? null, setItem: (k: string, v: string) => void disk.set(k, v), removeItem: (k: string) => void disk.delete(k) };
  vi.stubGlobal('window', { localStorage }); vi.stubGlobal('localStorage', localStorage);
  // Yarim-yarimdan oldingi ilovadan qolgan savat
  disk.set('pizza-lab-cart', JSON.stringify({ version: 1, state: { promo: 'SALOM10', items: [
    { id: 'a', pieces: [{ id: 'eski' }], line: { type: 'pizza', base: 'pep', size_cm: 30, dough: 'classic', sauce: 'tomato', qty: 2, toppings: [{ slug: 'mozzarella', count: 1 }, { slug: 'pepperoni', count: 3 }] } },
    { id: 'b', line: { type: 'product', slug: 'cola_05', qty: 2 } },
  ] } }));
  ({ useCart } = await import('./cart'));
});

describe('savat', () => {
  it('eski savat yo‘qolmaydi: porsiyalar ikkala yarmiga o‘tadi', () => {
    const { items, promo } = useCart.getState();
    expect(promo).toBe('SALOM10');
    expect(items[0]!.line).toEqual({ type: 'pizza', base: 'pep', size_cm: 30, dough: 'classic', sauce: 'tomato', qty: 2, half: null, toppings: [{ slug: 'mozzarella', left: 1, right: 1 }, { slug: 'pepperoni', left: 3, right: 3 }] });
    expect(items[0]!.pieces).toBeUndefined();
    expect(items[1]!.line).toEqual({ type: 'product', slug: 'cola_05', qty: 2 });
  });
  it('bir xil pizza alohida qator bo‘lmaydi, yarmi boshqa bo‘lsa bo‘ladi', () => {
    const { put } = useCart.getState(), line = useCart.getState().items[0]!.line as Extract<ReturnType<typeof useCart.getState>['items'][number]['line'], { type: 'pizza' }>;
    put({ ...line, qty: 1 });
    expect(useCart.getState().items.map((i) => i.line.qty)).toEqual([3, 2]);
    put({ ...line, qty: 1, half: { base: 'bbq', sauce: 'smoky' } });
    expect(useCart.getState().items).toHaveLength(3);
  });
});
