/**
 * Bot tokenini Railway'dagi serverga o'tkazadi va bot yonganini kutadi: `npm run railway:token`
 * Token buyruq satrida ham, ekranda ham ko'rinmaydi: Railway dasturiga yopiq kanal (stdin) orqali beriladi.
 */
import { spawnSync } from 'node:child_process';
import { ROOT, askHidden, askYes, checkWebhook, ensureEnv, env, fail, localRunning, looksLikeToken, say, setEnv, stopLocal, tg, wait } from './lib';

const SERVICE = 'pizza-lab';
const railway = (args: string[], input?: string) => spawnSync('railway', [...args, '--service', SERVICE, '--environment', 'production'], { cwd: ROOT, encoding: 'utf8', input });

ensureEnv();
if (!process.stdin.isTTY) fail('Bu buyruqni Terminal oynasida yozing: npm run railway:token');
if (await localRunning()) {
  if (!await askYes('Bot hozir shu Mac’da ishlayapti. Bitta bot ikki joyda ishlay olmaydi. Mac’dagisini to‘xtataymi?')) fail('To‘xtatildi, hech narsa o‘zgarmadi.');
  say('Mac’dagi bot to‘xtatilyapti…');
  if (!await stopLocal()) fail('To‘xtamadi. `npm run telegram` ishlab turgan oynani yoping va shu buyruqni qayta yozing.');
}

let token = env('BOT_TOKEN'), username = '';
for (;;) {
  const known = token ? await tg<{ username: string }>(token, 'getMe') : null;
  if (token && !known) fail('Telegram bilan aloqa yo‘q. Internetni tekshirib, qayta urinib ko‘ring.');
  if (known?.ok) username = known.result.username; else { if (token) say('Saqlangan token endi ishlamaydi.'); token = ''; }
  const next = await askHidden(token ? `Bot: @${username}. Shu tokenni qoldirish uchun Enter bosing, almashtirish uchun yangisini qo‘ying: ` : 'BotFather bergan tokenni qo‘ying va Enter bosing: ');
  if (!next && token) break;
  if (looksLikeToken(next)) { token = next; const me = await tg<{ username: string }>(token, 'getMe'); if (me?.ok) { username = me.result.username; setEnv('BOT_TOKEN', token); break; } token = ''; }
  else say('Bu tokenga o‘xshamaydi, BotFather xabaridan to‘liq nusxalang.');
}
await checkWebhook(token);

const list = railway(['variable', 'list', '--json']);
if (list.status !== 0) fail('Railway loyihasi topilmadi. `railway login` va `railway link` ni tekshiring.');
const vars = JSON.parse(list.stdout) as Record<string, string | null>, site = vars.WEBAPP_URL ?? '';
const set = railway(['variable', 'set', 'BOT_TOKEN', '--stdin'], token);
if (set.status !== 0) fail(`Token o‘tmadi: ${set.stderr.replaceAll(token, '•••').trim().slice(0, 300)}`);
say(`Token serverga o‘tdi. @${username} yonyapti, bir daqiqacha kuting…`);

// Server yongach bot menyu tugmasini doimiy manzilga o'zi qo'yadi: shu belgi bo'yicha bilamiz
for (const end = Date.now() + 240_000; ; await wait(4000)) {
  const b = await tg<{ type: string; web_app?: { url: string } }>(token, 'getChatMenuButton');
  if (b?.result?.web_app?.url?.startsWith(site)) break;
  if (Date.now() > end) fail('Bot 4 daqiqada yonmadi. Sababi: railway logs --service pizza-lab');
}
say(`\n  PIZZA LAB Telegram’da ishlayapti, Mac o‘chiq bo‘lsa ham\n\n  Bot:   https://t.me/${username}\n  Admin bo‘lish: Telegram’da bot yozishmasiga (bu oynaga emas) shu 8 raqamni yozing:  ${vars.ADMIN_CODE}\n  (kodni hech kimga bermang, birinchi yozgan odam admin bo‘ladi)\n`);
