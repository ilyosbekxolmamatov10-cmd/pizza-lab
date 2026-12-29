import type { Fulfillment, OrderStatus, PaymentMethod, PaymentStatus, Role } from '@pizza-lab/shared';

type Step = { to: OrderStatus; roles: Role[] };
const FLOW: Record<OrderStatus, Step[]> = {
  received: [{ to: 'preparing', roles: ['operator'] }, { to: 'cancelled', roles: ['operator'] }],
  preparing: [{ to: 'baking', roles: ['operator', 'kitchen'] }, { to: 'cancelled', roles: ['operator'] }],
  baking: [{ to: 'delivering', roles: ['operator', 'kitchen', 'courier'] }, { to: 'cancelled', roles: [] }],
  delivering: [{ to: 'delivered', roles: ['operator', 'courier'] }, { to: 'cancelled', roles: [] }],
  delivered: [], cancelled: [],
};
export interface OrderState { status: OrderStatus; fulfillment: Fulfillment; payment_method: PaymentMethod; payment_status: PaymentStatus }

/** Shu rol hozir o'tkaza oladigan holatlar. Admin barcha mavjud o'tishlarni bajaradi. */
export function nextStatuses(o: OrderState, role: Role): OrderStatus[] {
  if (role === 'customer' || (role === 'courier' && o.fulfillment === 'pickup')) return [];
  const awaitingOnline = (o.payment_method === 'click' || o.payment_method === 'payme') && o.payment_status !== 'paid';
  return FLOW[o.status].filter((s) => (role === 'admin' || s.roles.includes(role)) && !(awaitingOnline && s.to !== 'cancelled')).map((s) => s.to);
}

/** Har bir rol ko'radigan holatlar (keraksiz shaxsiy ma'lumot ochilmasin). */
export const VISIBLE: Partial<Record<Role, OrderStatus[]>> = {
  kitchen: ['preparing', 'baking'], courier: ['baking', 'delivering'],
};
