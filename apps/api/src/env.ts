import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('../../../', import.meta.url));

export interface Env {
  production: boolean; port: number; host: string; databaseUrl: string; botToken: string; webappUrl: string;
  adminTgIds: number[]; internalApiKey: string; devAuth: boolean; trustProxy: boolean;
  /** Mijozning haqiqiy IP manzili turadigan sarlavha: uni faqat o'zimizning proksi qo'yadi (Railway: x-real-ip, Cloudflare: cf-connecting-ip) */
  clientIpHeader: string;
  /** Birinchi admin botga "/admin <kod>" deb yozadi; bo'sh bo'lsa bu yo'l yopiq */
  adminCode: string;
  click: { serviceId: string; merchantId: string; secretKey: string } | null;
  payme: { merchantId: string; key: string; checkoutUrl: string } | null;
}

export function loadEnv(): Env {
  if (existsSync(`${ROOT}.env`)) process.loadEnvFile(`${ROOT}.env`);
  return parseEnv(process.env);
}

export function parseEnv(e: NodeJS.ProcessEnv): Env {
  const s = (k: string) => (e[k] ?? '').trim();
  const on = (k: string) => s(k) === 'true';
  const need = (flag: string, keys: string[]) => {
    const missing = keys.filter((k) => !s(k));
    if (missing.length) throw new Error(`${flag}: quyidagilar to‘ldirilmagan: ${missing.join(', ')}`);
  };
  // Yopiq holat: aniq "development" yozilmagan bo'lsa production hisoblanadi.
  const production = s('NODE_ENV') !== 'development';
  if (production) {
    need('production', ['DATABASE_URL', 'WEBAPP_URL', 'INTERNAL_API_KEY']);
    // Tokensiz server ochiladi, lekin hech kim kira olmaydi: imzoni tekshirib bo'lmaydi
    if (!s('BOT_TOKEN')) console.warn('BOT_TOKEN hali kiritilmagan: ilovaga kirish yopiq');
    if (on('DEV_AUTH')) throw new Error('DEV_AUTH production muhitida yoqilishi mumkin emas');
  }
  if (s('INTERNAL_API_KEY') && s('INTERNAL_API_KEY').length < 32) throw new Error('INTERNAL_API_KEY kamida 32 belgi bo‘lsin');
  if (s('ADMIN_CODE') && s('ADMIN_CODE').length < 8) throw new Error('ADMIN_CODE kamida 8 belgi bo‘lsin');
  if (on('CLICK_ENABLED')) need('CLICK_ENABLED', ['CLICK_SERVICE_ID', 'CLICK_MERCHANT_ID', 'CLICK_SECRET_KEY']);
  if (on('PAYME_ENABLED')) need('PAYME_ENABLED', ['PAYME_MERCHANT_ID', 'PAYME_KEY']);
  return {
    production, port: Number(s('API_PORT') || 3000), host: s('HOST') || '127.0.0.1',
    databaseUrl: s('DATABASE_URL'), botToken: s('BOT_TOKEN'), webappUrl: s('WEBAPP_URL').replace(/\/$/, ''),
    adminTgIds: s('ADMIN_TG_IDS').split(',').map((x) => Number(x.trim())).filter((x) => Number.isSafeInteger(x) && x > 0),
    internalApiKey: s('INTERNAL_API_KEY'), devAuth: !production && on('DEV_AUTH'), trustProxy: on('TRUST_PROXY'), clientIpHeader: s('CLIENT_IP_HEADER').toLowerCase(), adminCode: s('ADMIN_CODE'),
    click: on('CLICK_ENABLED') ? { serviceId: s('CLICK_SERVICE_ID'), merchantId: s('CLICK_MERCHANT_ID'), secretKey: s('CLICK_SECRET_KEY') } : null,
    payme: on('PAYME_ENABLED') ? { merchantId: s('PAYME_MERCHANT_ID'), key: s('PAYME_KEY'), checkoutUrl: s('PAYME_CHECKOUT_URL') || 'https://checkout.paycom.uz' } : null,
  };
}
