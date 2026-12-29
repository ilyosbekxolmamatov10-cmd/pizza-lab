import { loadEnv } from './env';
import { migrate, openDb } from './db';
const db = await openDb(loadEnv().databaseUrl);
await migrate(db, console.log);
await db.close();
console.log('Baza tayyor.');
