/**
 * Doimiy server konteynerining bosh jarayoni: API (Mini App va admin bilan) hamda bot birga ishlaydi.
 * API yiqilsa konteyner qayta ishga tushadi. Bot yiqilsa faqat o'zi qayta yonadi: yangi versiya chiqayotganda
 * eskisi bilan bir necha soniya yonma-yon turadi va Telegram ulardan bittasini rad etadi, bu xato emas.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';

const API = `http://127.0.0.1:${process.env.API_PORT || 3000}`, wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Konteynerda oldindan yig'ilgan .mjs bor, lokalda esa .ts tsx orqali */
const run = (file: string) => spawn(process.execPath, existsSync(file.replace(/\.ts$/, '.mjs')) ? [file.replace(/\.ts$/, '.mjs')] : ['--import', 'tsx', file], { stdio: 'inherit', env: { ...process.env, API_URL: API } });
let stopping = false, bot: ChildProcess | null = null;

const api = run('apps/api/src/index.ts');
api.once('exit', (code) => { bot?.kill('SIGTERM'); process.exit(stopping ? 0 : code || 1); });
for (const s of ['SIGINT', 'SIGTERM'] as const) process.once(s, () => { stopping = true; bot?.kill('SIGTERM'); api.kill('SIGTERM'); setTimeout(() => process.exit(0), 8000).unref(); });

if (!process.env.BOT_TOKEN?.trim()) console.warn('BOT_TOKEN hali kiritilmagan: bot yoqilmadi, sayt esa ochiq.');
else {
  while (!await fetch(`${API}/api/health`).then((r) => r.ok, () => false)) await wait(500);
  for (let pause = 2000; !stopping; pause = Math.min(pause * 1.5, 30_000)) {
    const at = Date.now();
    bot = run('apps/bot/src/index.ts');
    await new Promise((r) => bot!.once('exit', r));
    if (Date.now() - at > 60_000) pause = 2000;
    if (!stopping) { console.warn(`Bot to‘xtadi, ${Math.round(pause / 1000)} soniyadan keyin qayta yonadi`); await wait(pause); }
  }
}
