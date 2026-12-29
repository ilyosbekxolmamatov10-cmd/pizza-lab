import type { FastifyInstance } from 'fastify';
import { createOrderSchema } from '@pizza-lab/shared';
import type { Ctx } from '../app';
import { idParam } from '../app';
import { notFound } from '../errors';
import { createOrder, findOrders, getOrder, toCustomerView } from '../services/orders';

export function orderRoutes(app: FastifyInstance, { db, env, authenticate }: Ctx) {
  app.post('/api/orders', { preHandler: authenticate, config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const o = await createOrder(db, env, req.user, createOrderSchema.parse(req.body));
    return reply.code(201).send(toCustomerView(o, env));
  });
  app.get('/api/orders', { preHandler: authenticate }, async (req) =>
    (await findOrders(db, 'o.user_id=$1', [req.user.id], 'ORDER BY o.id DESC LIMIT 30')).map((o) => toCustomerView(o, env)));
  app.get('/api/orders/:id', { preHandler: authenticate }, async (req) => {
    const o = await getOrder(db, idParam(req));
    if (o.user_id !== req.user.id) throw notFound('Buyurtma');
    return toCustomerView(o, env);
  });
}
