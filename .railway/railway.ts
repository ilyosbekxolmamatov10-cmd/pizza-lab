import { defineRailway, postgres, project, service } from 'railway/iac';

/**
 * PIZZA LAB'ning Railway'dagi tuzilishi. Ko'rish: `railway config plan`, qo'llash: `railway config apply`.
 * Sirlar bu yerda yo'q: ichki kalitni Railway o'zi yaratadi, bot tokenini `npm run railway:token` o'tkazadi.
 */
const REGION = 'europe-west4-drams3a'; // Amsterdam: O'zbekistonga eng yaqin markaz
/** Railway'ning bepul sinov davrida ruxsat etilmaydi. Hobby tarifiga o'tgach `true` qilib, `railway config apply` bering. */
const PAID: boolean = false;

export default defineRailway(() => {
  const db = postgres('Postgres', { region: REGION, ...(PAID ? { volume: { backupSchedules: ['DAILY' as const] } } : {}) });
  const shop = service('pizza-lab', {
    build: { builder: 'DOCKERFILE', dockerfilePath: 'Dockerfile' },
    healthcheck: '/api/health', healthcheckTimeout: 120,
    // Doim bitta nusxa: ikkita bot bitta token bilan ishlay olmaydi
    replicas: { [REGION]: 1 },
    // Xotira chegarasi: kutilmagan xatoda hisob oshib ketmasin
    deploy: { ...(PAID ? { restartPolicyType: 'ALWAYS' as const } : {}), drainingSeconds: 10, limitOverride: { containers: { cpu: 2, memoryBytes: 1024 ** 3 } } },
    env: {
      NODE_ENV: 'production', HOST: '0.0.0.0', PORT: '8080', API_PORT: '8080',
      DATABASE_URL: db.env.DATABASE_URL,
      WEBAPP_URL: 'https://${{RAILWAY_PUBLIC_DOMAIN}}',
      CLIENT_IP_HEADER: 'x-real-ip',
      SEED_SAMPLE: 'true', // namuna bannerlar, promo va manzil: bir marta yoziladi
      INTERNAL_API_KEY: { generator: '${{secret(64)}}', isSealed: true },
      ADMIN_CODE: { generator: '${{secret(8, "0123456789")}}' }, // birinchi admin uchun, keyin kuchini yo'qotadi
    },
  });
  return project('pizza-lab', { variables: { ignore: ['RAILWAY_*', 'pizza-lab/BOT_TOKEN', 'pizza-lab/ADMIN_TG_IDS', 'pizza-lab/CLICK_*', 'pizza-lab/PAYME_*'] }, resources: [db, shop] });
});
