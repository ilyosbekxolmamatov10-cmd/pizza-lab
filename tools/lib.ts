/** `npm run telegram` va `npm run railway:token` uchun umumiy qismlar. Token hech qayerda ekranga yoki jurnalga chiqmaydi. */
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ENV = `${ROOT}.env`, TG = process.env.TELEGRAM_API_ROOT ?? 'https://api.telegram.org';
export const LOCAL_PORT = 3100;
export const say = (s = '') => console.log(s), wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const fail = (s: string): never => { say(`\n${s}`); process.exit(1); };
/** Aynan shu papkadagi `npm run telegram` jarayonlari */
const localPids = () => (spawnSync('pgrep', ['-f', 'tools/telegram.ts'], { encoding: 'utf8' }).stdout ?? '').split('\n').map(Number)
  .filter((pid) => pid && pid !== process.pid && pid !== process.ppid && `${(spawnSync('lsof', ['-a', '-p', String(pid), '-d', 'cwd', '-Fn'], { encoding: 'utf8' }).stdout ?? '').split('\nn')[1]?.trim()}/` === ROOT);
const portBusy = () => new Promise<boolean>((ok) => { const s = createServer(); s.once('error', () => ok(true)); s.listen(LOCAL_PORT, '127.0.0.1', () => s.close(() => ok(false))); });
export const localRunning = async () => localPids().length > 0 || await portBusy();
/** Lokal botni o'zi yopilgandek toza to'xtatadi: u menyu tugmasini ham o'zi tozalab chiqadi */
export async function stopLocal(): Promise<boolean> {
  for (const pid of localPids()) try { process.kill(pid, 'SIGTERM'); } catch { /* allaqachon to'xtagan */ }
  for (const end = Date.now() + 25_000; Date.now() < end; await wait(500)) if (!await localRunning()) return true;
  return false;
}

// ---------- .env ----------
export const ensureEnv = () => { if (!existsSync(ENV)) copyFileSync(`${ROOT}.env.example`, ENV); };
export const env = (k: string) => new RegExp(`^${k}=(.*)$`, 'm').exec(readFileSync(ENV, 'utf8'))?.[1]?.trim() ?? '';
export function setEnv(k: string, v: string) {
  const s = readFileSync(ENV, 'utf8'), line = `${k}=${v}`, re = new RegExp(`^${k}=.*$`, 'm');
  writeFileSync(ENV, re.test(s) ? s.replace(re, () => line) : `${s.trimEnd()}\n${line}\n`);
  chmodSync(ENV, 0o600); // sirlarni faqat shu foydalanuvchi o'qiydi
}

// ---------- Savollar ----------
export function askHidden(question: string): Promise<string> {
  return new Promise((ok) => {
    const { stdin, stdout } = process;
    let v = '';
    stdout.write(question); stdin.setRawMode(true); stdin.setEncoding('utf8'); stdin.resume();
    const read = (chunk: string) => {
      for (const c of chunk.replace(/\x1b\[20[01]~/g, '')) {
        if (c === '\x03') { stdin.setRawMode(false); stdout.write('\n'); process.exit(130); }
        if (c === '\r' || c === '\n') { stdin.off('data', read); stdin.setRawMode(false); stdin.pause(); stdout.write('\n'); return ok(v.trim()); }
        if (c === '\x7f' || c === '\b') { if (v) { v = v.slice(0, -1); stdout.write('\b \b'); } } else if (c >= ' ') { v += c; stdout.write('•'); }
      }
    };
    stdin.on('data', read);
  });
}
export async function askYes(question: string): Promise<boolean> {
  if (!process.stdin.isTTY) return false;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  rl.once('SIGINT', () => { say(); process.exit(130); });
  const a = (await rl.question(`${question} (ha/yo‘q): `)).trim().toLowerCase();
  rl.close();
  return a === 'ha' || a === 'h';
}

// ---------- Telegram ----------
interface Reply<T> { ok: boolean; result: T; error_code?: number }
/** Xato matnida token chiqib ketmasligi uchun faqat holat qaytariladi */
export async function tg<T>(token: string, method: string, body: object = {}): Promise<Reply<T> | null> {
  try { return await (await fetch(`${TG}/bot${token}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000) })).json() as Reply<T>; } catch { return null; }
}
export const looksLikeToken = (t: string) => /^\d{5,}:[\w-]{30,}$/.test(t);
/** Bot boshqa xizmatga ulangan bo'lsa (webhook), uni uzishdan oldin so'raydi */
export async function checkWebhook(token: string) {
  const hook = await tg<{ url: string }>(token, 'getWebhookInfo');
  if (!hook?.result?.url) return;
  const host = URL.canParse(hook.result.url) ? new URL(hook.result.url).host : 'noma’lum';
  if (!await askYes(`Bu bot hozir boshqa xizmatga ulangan (${host}). Uzib, PIZZA LAB’ga ulaymi?`)) fail('To‘xtatildi. Yangi bot ochib, uning tokenini kiritsangiz bo‘ladi.');
}
