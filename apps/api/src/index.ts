import { buildApp } from './app';
import { migrate, openDb, seedDev, seedSample } from './db';
import { loadEnv } from './env';

const env = loadEnv();
const db = await openDb(env.databaseUrl);
await migrate(db, console.log);
if (!env.production) await seedDev(db);
else if (process.env.SEED_SAMPLE === 'true') await seedSample(db);
const app = await buildApp(db, env, { logger: true });
await app.listen({ port: env.port, host: env.host });
console.log(`API: http://${env.host}:${env.port}  baza: ${env.databaseUrl.startsWith('pglite:') ? `PGlite (${env.databaseUrl.slice(7)})` : env.databaseUrl ? 'PostgreSQL' : 'PGlite (.data/pglite)'}${env.devAuth ? '  DEV_AUTH yoqilgan' : ''}`);
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.once(sig, async () => { await app.close(); await db.close(); process.exit(0); });
