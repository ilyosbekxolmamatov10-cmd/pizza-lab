import { useMemo } from 'react';
import { piecesFor } from '../store/builder';
import { useMenu } from '../store/menu';
import { defaultPizza } from './pricing';

export function useBasePizzas() {
  const menu = useMenu();
  return useMemo(() => menu.catalog.filter((c) => c.kind === 'base_pizza' && c.is_available).map((item) => { const line = defaultPizza(menu, item.slug)!; return { item, line, pieces: piecesFor(menu, line) }; }), [menu]);
}
