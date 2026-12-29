import { createHmac, timingSafeEqual } from 'node:crypto';
import type { FastifyRequest } from 'fastify';
import type { Me } from '@pizza-lab/shared';
import type { Q } from '../db';
import type { Env } from '../env';
import { AppError } from '../errors';

export interface TgUser { id: number; first_name: string; last_name?: string }
const MAX_AGE_SEC = 24 * 3600;

/** https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app */
export function validateInitData(initData: string, botToken: string, nowSec = Date.now() / 1000): TgUser | null {
  if (!botToken) return null;
  const p = new URLSearchParams(initData);
  const hash = p.get('hash') ?? '';
  p.delete('hash');
  if (!/^[0-9a-f]{64}$/.test(hash)) return null;
  const check = [...p].map(([k, v]) => `${k}=${v}`).sort().join('\n');
  const secret = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const expected = createHmac('sha256', secret).update(check).digest();
  if (!timingSafeEqual(expected, Buffer.from(hash, 'hex'))) return null;
  const authDate = Number(p.get('auth_date'));
  if (!authDate || nowSec - authDate > MAX_AGE_SEC || authDate - nowSec > 300) return null;
  try {
    const u = JSON.parse(p.get('user') ?? '');
    return Number.isSafeInteger(u?.id) && u.id > 0 ? u : null;
  } catch { return null; }
}

export async function upsertUser(q: Q, tg: TgUser, env: Env): Promise<Me> {
  const name = [tg.first_name, tg.last_name].filter(Boolean).join(' ').slice(0, 120) || 'Mijoz';
  const role = env.adminTgIds.includes(tg.id) ? 'admin' : null;
  const [u] = await q.query<Me>('SELECT id,tg_id,full_name,phone,role FROM users WHERE tg_id=$1', [tg.id]);
  if (u && u.full_name === name && (!role || u.role === role)) return u;
  const [saved] = await q.query<Me>(
    `INSERT INTO users (tg_id,full_name,role) VALUES ($1,$2,COALESCE($3,'customer'))
     ON CONFLICT (tg_id) DO UPDATE SET full_name=EXCLUDED.full_name, role=COALESCE($3,users.role)
     RETURNING id,tg_id,full_name,phone,role`, [tg.id, name, role]);
  return saved!;
}

/** `Authorization: tma <initData>`; development'da ixtiyoriy `X-Dev-User: <tg_id>`. */
export function makeAuthenticate(db: Q, env: Env) {
  return async (req: FastifyRequest) => {
    const header = req.headers.authorization ?? '';
    if (header.startsWith('tma ')) {
      const tg = validateInitData(header.slice(4), env.botToken);
      if (!tg) throw new AppError(401, 'BAD_INIT_DATA', 'Sessiya eskirgan. Mini App’ni qayta oching.');
      req.user = await upsertUser(db, tg, env);
      return;
    }
    const dev = Number(req.headers['x-dev-user']);
    if (env.devAuth && Number.isSafeInteger(dev) && dev > 0) {
      const [u] = await db.query<Me>('SELECT id,tg_id,full_name,phone,role FROM users WHERE tg_id=$1', [dev]);
      if (u) { req.user = u; return; }
    }
    throw new AppError(401, 'UNAUTHORIZED', 'Ilovani Telegram orqali oching.');
  };
}
declare module 'fastify' { interface FastifyRequest { user: Me } }
