/**
 * PIZZA LAB'ni shu kompyuterdan Telegram'ga ulaydi: `npm run telegram`
 *
 * Token so'raladi (ekranda ko'rinmaydi, faqat .env ga yoziladi), vaqtinchalik HTTPS manzil ochiladi, server va bot yoqiladi.
 * Sinov uchun: manzil har yoqilganda yangilanadi va kompyuter o'chsa ishlamaydi. Doimiy savdo uchun README dagi "Doimiy server".
 */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { randomBytes, randomInt } from 'node:crypto';
import { Resolver, resolve4, resolveNs } from 'node:dns/promises';
import { createWriteStream, existsSync, mkdirSync } from 'node:fs';
import { LOCAL_PORT as PORT, ROOT, askHidden, checkWebhook, ensureEnv, env, fail, localRunning, looksLikeToken, say, setEnv, tg, wait } from './lib';

const DATA = `${ROOT}.data`, LOG = `${DATA}/telegram.log`, LOCAL = `http://127.0.0.1:${PORT}`;

async function findBot(): Promise<{ token: string; username: string }> {
  let token = env('BOT_TOKEN');
  for (;;) {
    if (token) {
      const me = await tg<{ username: string }>(token, 'getMe');
      if (me?.ok) { if (token !== env('BOT_TOKEN')) { setEnv('BOT_TOKEN', token); say('Token .env fayliga saqlandi.'); } return { token, username: me.result.username }; }
      if (!me) fail('Telegram bilan aloqa yo‘q. Internetni tekshirib, qayta urinib ko‘ring.');
      say('Telegram bu tokenni tanimadi.');
    } else say('@BotFather bergan token kerak. U 123456789:AAE… ko‘rinishida bo‘ladi.');
    if (!process.stdin.isTTY) fail('Token kiritish uchun shu buyruqni Terminal oynasida yozing: npm run telegram');
    token = await askHidden('Tokenni shu yerga qo‘ying va Enter bosing (nuqtalar ko‘rinadi, tokenning o‘zi emas): ');
    if (!looksLikeToken(token)) { say('Bu tokenga o‘xshamaydi, BotFather xabaridan to‘liq nusxalang.'); token = ''; }
  }
}

// ---------- Jarayonlar ----------
let stopping = false;
const log = () => out!;
let out: ReturnType<typeof createWriteStream> | null = null;
/** Server yoki bot yiqilsa qayta yoqadi; ketma-ket yiqilsa sababini aytib to'xtaydi */
function keep(name: string, file: string, vars: NodeJS.ProcessEnv) {
  let p: ChildProcess, quick = 0, tail = '', done = false;
  const go = () => {
    const at = Date.now();
    tail = '';
    p = spawn(process.execPath, ['--import', 'tsx', file], { cwd: ROOT, env: vars, stdio: ['ignore', 'pipe', 'pipe'] });
    for (const s of [p.stdout!, p.stderr!]) s.on('data', (b: Buffer) => { log().write(b); tail = (tail + b.toString()).slice(-3000); });
    p.once('exit', () => {
      if (done || stopping) return;
      quick = Date.now() - at < 15_000 ? quick + 1 : 0;
      if (/\b409\b|terminated by other getUpdates/.test(tail)) return void shutdown('Bu bot boshqa joyda ham ishlab turibdi. Avval o‘shanisini o‘chiring.');
      if (quick >= 4) return void shutdown(`${name} ishga tushmayapti. Tafsiloti: ${LOG}`);
      say(`${name} to‘xtab qoldi, qayta yoqyapman…`);
      setTimeout(() => { if (!done && !stopping) go(); }, 2000);
    });
  };
  go();
  return () => new Promise<void>((ok) => {
    done = true;
    if (p.exitCode !== null || p.signalCode) return ok();
    p.once('exit', () => ok()); p.kill('SIGTERM');
    setTimeout(() => p.kill('SIGKILL'), 6000).unref();
  });
}
const answers = async (url: string) => { try { return (await fetch(url, { signal: AbortSignal.timeout(8000) })).ok; } catch { return false; } };
async function until(check: () => Promise<boolean>, seconds: number): Promise<boolean> {
  for (const end = Date.now() + seconds * 1000; Date.now() < end && !stopping; await wait(700)) if (await check()) return true;
  return false;
}
/**
 * Yangi nom paydo bo'lganini to'g'ridan-to'g'ri bosh DNS serverlaridan so'raydi. Oddiy so'rov bir soniya erta yuborilsa,
 * "bunday nom yo'q" degan javob router xotirasida qolib, ishlayotgan manzil ham uzoq vaqt ochilmaydi.
 */
async function named(host: string): Promise<boolean> {
  try {
    const dns = new Resolver({ timeout: 2500, tries: 1 }), ns = await resolveNs(host.split('.').slice(1).join('.'));
    dns.setServers((await Promise.all(ns.slice(0, 2).map((n) => resolve4(n)))).flat());
    return (await dns.resolve4(host)).length > 0;
  } catch { return false; }
}
/** Vaqtinchalik https://….trycloudflare.com manzili */
async function openTunnel(): Promise<{ url: string; proc: ChildProcess }> {
  const bin = [`${DATA}/bin/cloudflared`, ...(process.env.PATH ?? '').split(':').map((d) => `${d}/cloudflared`)].find((f) => existsSync(f));
  if (!bin) return fail('cloudflared topilmadi. Uni https://github.com/cloudflare/cloudflared/releases sahifasidan olib, .data/bin/cloudflared ga qo‘ying.');
  for (let n = 1; ; n++) {
    const proc = spawn(bin, ['tunnel', '--no-autoupdate', '--url', LOCAL], { stdio: ['ignore', 'pipe', 'pipe'] });
    const url = await new Promise<string | null>((ok) => {
      let text = '';
      const read = (b: Buffer) => {
        log().write(b);
        if (text.length > 200_000) return;
        text += b.toString();
        const u = /https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/.exec(text)?.[0];
        if (u && text.includes('Registered tunnel connection')) ok(u);
      };
      proc.stdout.on('data', read); proc.stderr.on('data', read); proc.once('exit', () => ok(null));
      setTimeout(() => ok(null), 40_000);
    });
    if (url) return { url, proc };
    proc.kill();
    if (stopping) return new Promise(() => {});
    if (n >= 5) return fail(`Vaqtinchalik manzil ochilmadi. Birozdan keyin qayta urinib ko‘ring. Tafsiloti: ${LOG}`);
    say('Manzil ochilmadi, yana urinyapman…'); await wait(5000 * n);
  }
}

// ---------- Asosiy qism ----------
let stops: (() => Promise<unknown> | void)[] = [];
let bot: { token: string; username: string } | null = null;
async function shutdown(why = '') {
  if (stopping) return;
  stopping = true;
  say(why ? `\n${why}` : '\nTo‘xtatyapman…');
  // Ishlamaydigan manzilga olib boradigan tugma qolib ketmasin
  if (bot) await tg(bot.token, 'setChatMenuButton', { menu_button: { type: 'commands' } });
  await Promise.all(stops.map((s) => s()));
  say('Bot va ilova to‘xtadi. Qayta yoqish: npm run telegram');
  process.exit(why ? 1 : 0);
}

async function main() {
  ensureEnv();
  mkdirSync(DATA, { recursive: true });
  out = createWriteStream(LOG, { flags: 'w', mode: 0o600 });
  if (await localRunning()) fail('PIZZA LAB allaqachon ishlab turibdi (boshqa Terminal oynasini tekshiring).');

  bot = await findBot();
  say(`Bot topildi: @${bot.username}`);
  await checkWebhook(bot.token);
  if (env('INTERNAL_API_KEY').length < 32) setEnv('INTERNAL_API_KEY', randomBytes(32).toString('hex'));

  say('Ilova yig‘ilyapti…');
  const built = spawnSync('npm', ['run', 'build'], { cwd: ROOT, encoding: 'utf8' });
  log().write(`${built.stdout}${built.stderr}`);
  if (built.status !== 0) fail(`Ilova yig‘ilmadi. Tafsiloti: ${LOG}`);

  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.on(s, () => void shutdown());
  // Oyna ochiq turganda Mac o'zi uxlab qolmasin (qopqoq yopilsa baribir uxlaydi)
  if (process.platform === 'darwin') spawn('caffeinate', ['-i', '-w', String(process.pid)], { stdio: 'ignore' }).unref();

  const code = String(randomInt(10_000_000, 100_000_000));
  for (let first = true; !stopping; first = false) {
    say(first ? 'Vaqtinchalik HTTPS manzil ochilyapti…' : 'Yangi manzil ochilyapti…');
    const { url, proc } = await openTunnel();
    stops = [() => void proc.kill()];
    const vars = {
      ...process.env, NODE_ENV: 'production', DEV_AUTH: 'false', SEED_SAMPLE: 'true', TRUST_PROXY: 'true', CLIENT_IP_HEADER: 'cf-connecting-ip', HOST: '127.0.0.1', API_PORT: String(PORT), API_URL: LOCAL, WEBAPP_URL: url,
      DATABASE_URL: env('DATABASE_URL') || `pglite:${process.env.TELEGRAM_DB ?? '.data/telegram'}`, BOT_TOKEN: bot.token, INTERNAL_API_KEY: env('INTERNAL_API_KEY'), ADMIN_CODE: code,
    };
    stops.push(keep('Server', 'apps/api/src/index.ts', vars));
    if (!await until(() => answers(`${LOCAL}/api/health`), 40)) return stopping ? undefined : shutdown(`Server javob bermayapti. Tafsiloti: ${LOG}`);
    say('Manzil tekshirilyapti…');
    await until(() => named(new URL(url).host), 25);
    await wait(1000);
    const open = await until(() => answers(`${url}/api/health`), 90);
    if (stopping) return;
    if (open) {
      stops.push(keep('Bot', 'apps/bot/src/index.ts', vars));
      const known = await fetch(`${LOCAL}/internal/has-admin`, { headers: { 'x-internal-key': vars.INTERNAL_API_KEY } }).then((r) => r.json() as Promise<{ admin: boolean }>, () => ({ admin: true }));
      say(`\n  PIZZA LAB Telegram’da ishlayapti\n\n  Bot:    https://t.me/${bot.username}\n  Manzil: ${url}`);
      if (!known.admin) say(`\n  Admin bo‘lish: Telegram’da bot yozishmasiga (bu oynaga emas) shu 8 raqamni yozing:  ${code}\n  (kodni hech kimga bermang, birinchi yozgan odam admin bo‘ladi)`);
      say('\n  Shu oynani yopmang. To‘xtatish: Ctrl+C\n');
      // Internet uzilib, manzil o'lib qolsa, yangisi ochiladi
      let gone = false; proc.once('exit', () => { gone = true; });
      for (let misses = 0; !gone && !stopping && misses < 4; await wait(process.env.TELEGRAM_CHECK_MS ? Number(process.env.TELEGRAM_CHECK_MS) : 30_000)) {
        if (await answers(`${url}/api/health`)) misses = 0;
        else if (await answers(`${LOCAL}/api/health`) && await tg(bot.token, 'getMe')) misses++;
      }
    }
    if (stopping) return;
    say(open ? 'Manzil uzildi.' : 'Manzil javob bermadi.');
    const old = stops; stops = []; await Promise.all(old.map((s) => s()));
  }
}
void main();
