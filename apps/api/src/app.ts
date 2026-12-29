import { existsSync } from 'node:fs';
import cors from '@fastify/cors';
import formbody from '@fastify/formbody';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import { ZodError, z } from 'zod';
import type { Db } from './db';
import { ROOT, type Env } from './env';
import { AppError } from './errors';
import { makeAuthenticate } from './middleware/verifyInitData';
import { adminRoutes } from './routes/admin';
import { catalogRoutes } from './routes/catalog';
import { internalRoutes } from './routes/internal';
import { orderRoutes } from './routes/orders';
import { paymentRoutes } from './routes/payments';
import { pizzaRoutes } from './routes/pizzas';

export interface Ctx { db: Db; env: Env; authenticate: ReturnType<typeof makeAuthenticate> }
export const idParam = (req: FastifyRequest) => z.object({ id: z.coerce.number().int().positive() }).parse(req.params).id;

export async function buildApp(db: Db, env: Env, opts: { logger?: boolean; staticDirs?: { mini: string; admin: string } } = {}) {
  const app = Fastify({
    // Faqat o'zimizning proksiga (shu kompyuter yoki ichki tarmoq) ishonamiz: X-Forwarded-For ga mijoz o'zi yozib yuborgan manzil hisobga olinmaydi
    trustProxy: env.trustProxy ? ['loopback', 'linklocal', 'uniquelocal'] : false, bodyLimit: 256 * 1024,
    logger: opts.logger ? { level: env.production ? 'info' : 'warn', redact: ['req.headers.authorization', 'req.headers["x-internal-key"]'] } : false,
  });
  await app.register(cors, { origin: env.webappUrl ? [new URL(env.webappUrl).origin] : false });
  // Suratlar hisobga kirmaydi: bitta mobil operator manzilida o'nlab mijoz bo'ladi, har biri yuzdan ortiq fayl yuklaydi
  const clientIp = (req: FastifyRequest) => { const h = env.clientIpHeader && req.headers[env.clientIpHeader]; return typeof h === 'string' && h ? h : req.ip; };
  await app.register(rateLimit, { max: 300, timeWindow: '1 minute', keyGenerator: clientIp, allowList: (req) => !req.url.startsWith('/api/') || req.url.startsWith('/api/payments/') });
  await app.register(formbody);

  app.setErrorHandler((e: any, req, reply) => {
    if (e instanceof AppError) return reply.code(e.status).send({ code: e.code, message: e.message, details: e.details });
    if (e instanceof ZodError) return reply.code(400).send({ code: 'VALIDATION', message: e.issues[0]?.message ?? 'Ma’lumot noto‘g‘ri', details: e.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) });
    if (e.statusCode === 429) return reply.code(429).send({ code: 'RATE_LIMIT', message: 'Juda ko‘p so‘rov. Birozdan keyin urinib ko‘ring.' });
    if (e.statusCode >= 400 && e.statusCode < 500) return reply.code(e.statusCode).send({ code: 'BAD_REQUEST', message: 'So‘rov noto‘g‘ri' });
    req.log.error(e);
    return reply.code(500).send({ code: 'INTERNAL', message: 'Serverda xatolik. Qayta urinib ko‘ring.' });
  });

  const ctx: Ctx = { db, env, authenticate: makeAuthenticate(db, env) };
  app.get('/api/health', async () => { await db.query('SELECT 1'); return { ok: true }; });
  catalogRoutes(app, ctx); orderRoutes(app, ctx); pizzaRoutes(app, ctx); paymentRoutes(app, ctx); adminRoutes(app, ctx); internalRoutes(app, ctx);

  // Bitta domen: build qilingan Mini App "/" da, admin "/admin/" da
  const { mini, admin } = opts.staticDirs ?? { mini: `${ROOT}apps/miniapp/dist`, admin: `${ROOT}apps/admin/dist` };
  const serve = existsSync(mini) && existsSync(admin);
  if (serve) {
    const setHeaders = (reply: FastifyReply, path: string) => { reply.header('cache-control', path.includes('/assets/') ? 'public, max-age=31536000, immutable' : /\.(webp|mp4|mp3|wav)$/.test(path) ? 'public, max-age=86400' : 'no-cache'); };
    await app.register(fastifyStatic, { root: mini, prefix: '/', wildcard: true, preCompressed: true, setHeaders });
    await app.register(fastifyStatic, { root: admin, prefix: '/admin/', decorateReply: false, preCompressed: true, setHeaders });
  }
  app.setNotFoundHandler((req, reply) => {
    const path = req.url.split('?')[0]!;
    const page = req.method === 'GET' && !path.startsWith('/api/') && !path.startsWith('/internal/') && !/\.\w+$/.test(path);
    if (serve && page) return path.startsWith('/admin') ? reply.sendFile('index.html', admin) : reply.sendFile('index.html', mini);
    return reply.code(404).send({ code: 'NOT_FOUND', message: 'Topilmadi' });
  });
  return app;
}
