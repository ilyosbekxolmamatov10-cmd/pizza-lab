import type { OrderView } from '@pizza-lab/shared';
import { useMemo } from 'react';
import { orderPizza } from '../lib/orderPizza';
import { useMenu } from '../store/menu';
import { SHIFT } from './Backdrop';
import { PizzaPhoto } from './PizzaPhoto';

/**
 * Mijozning o'z pizzasi pech oldida. O'rinlar fon suratiga nisbatan foizda, shuning uchun har qanday ekranda mos tushadi:
 * qabul va tayyorlash: tokchada, pishirish: pech ichida, yetkazish: qutida.
 */
export function OvenStage({ order }: { order: OrderView }) {
  const menu = useMenu(), pizza = useMemo(() => orderPizza(menu, order), [menu, order.id]);
  const { status } = order, boxed = status === 'delivering' || status === 'delivered', baking = status === 'baking';
  if (status === 'cancelled') return null;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 aspect-[9/16]" style={{ transform: SHIFT.oven }}>
      {pizza && !boxed && <div className="oven-pizza rise" style={{ top: baking ? '60.3%' : '69.3%', width: baking ? '37%' : '53%' }}><PizzaPhoto line={pizza.line} pieces={pizza.pieces} px={640} label="" /></div>}
      {baking && <span className="fire-glow" />}
      {boxed && (
        <div className="rise absolute left-1/2 w-[47%] -translate-x-1/2" style={{ bottom: '25.5%' }}>
          <img src="/media/box-empty.webp" alt="" className="w-full" />
          {pizza && <div className="absolute left-1/2 w-[70%]" style={{ top: '75.3%', transform: 'translate(-50%,-50%) perspective(900px) rotateX(64deg)' }}><PizzaPhoto line={pizza.line} pieces={pizza.pieces} px={480} label="" /></div>}
        </div>
      )}
    </div>
  );
}
