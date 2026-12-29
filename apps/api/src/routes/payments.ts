import type { FastifyInstance } from 'fastify';
import type { Ctx } from '../app';
import { handleClick, type ClickBody } from '../services/click';
import { handlePayme } from '../services/payme';

/** Webhook'lar faqat rasmiy rekvizitlar .env da to'liq bo'lsa ro'yxatdan o'tadi. */
export function paymentRoutes(app: FastifyInstance, { db, env }: Ctx) {
  const { click, payme } = env;
  if (click) app.post('/api/payments/click', async (req) => handleClick(db, click, Object.fromEntries(Object.entries((req.body ?? {}) as object).map(([k, v]) => [k, String(v)])) as ClickBody));
  if (payme) app.post('/api/payments/payme', async (req) => handlePayme(db, payme, req.headers.authorization, req.body));
}
