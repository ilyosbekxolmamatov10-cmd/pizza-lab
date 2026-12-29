import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Bot, type Context, GrammyError, InlineKeyboard, InputFile, Keyboard } from 'grammy';
import { formatUzs, type Bootstrap, type NewsPost } from '@pizza-lab/shared';

const envFile = fileURLToPath(new URL('../../../.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);
const need = (k: string) => { const v = process.env[k]?.trim(); if (!v) { console.error(`${k} .env faylida to‘ldirilmagan`); process.exit(1); } return v; };
const TOKEN = need('BOT_TOKEN'), KEY = need('INTERNAL_API_KEY');
const API = (process.env.API_URL ?? 'http://127.0.0.1:3000').replace(/\/$/, '');
const WEBAPP = (process.env.WEBAPP_URL ?? '').trim().replace(/\/$/, '');
const hasApp = WEBAPP.startsWith('https://');
if (!hasApp) console.warn('WEBAPP_URL https:// emas: Mini App tugmalari ko‘rsatilmaydi (Telegram talabi).');

async function call(path: string, body?: unknown): Promise<Response> {
  const r = await fetch(API + path, {
    method: body === undefined ? 'GET' : 'POST', signal: AbortSignal.timeout(10_000),
    headers: { 'x-internal-key': KEY, ...(body === undefined ? {} : { 'content-type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`API ${path}: ${r.status}`);
  return r;
}
const api = async <T>(path: string, body?: unknown): Promise<T> => (await call(path, body)).json() as Promise<T>;
/** Server chizgan pizza surati; bo'lmasa xabar matn bo'lib ketadi */
const photo = (path: string): Promise<InputFile | null> => call(path).then(async (r) => new InputFile(new Uint8Array(await r.arrayBuffer()), 'pizza.jpg'), () => null);
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** initData faqat inline va menyu tugmalarida keladi, shuning uchun pastki klaviatura oddiy matnli. */
const open = (text: string, path = '/') => (hasApp ? new InlineKeyboard().webApp(text, WEBAPP + path) : undefined);

const M = { menu: '🍕 Menyu', build: '✨ Pizza yaratish', orders: '📦 Buyurtmalarim', news: '📰 Yangiliklar', contact: '☎️ Aloqa' };
const keyboard = new Keyboard().text(M.menu).text(M.build).row().text(M.orders).text(M.news).row().text(M.contact).resized().persistent();
const WELCOME = fileURLToPath(new URL('../assets/welcome.jpg', import.meta.url));
const AVATAR = fileURLToPath(new URL('../assets/avatar.jpg', import.meta.url));
let welcomeId: string | undefined;
const bot = new Bot(TOKEN, process.env.TELEGRAM_API_ROOT ? { client: { apiRoot: process.env.TELEGRAM_API_ROOT } } : undefined); // ixtiyoriy: o'z Bot API serveringiz
const priv = bot.chatType('private');

/** Do'sti yuborgan pizza: t.me/<bot>?start=p_<kod> */
async function openShared(ctx: Context, code: string): Promise<boolean> {
  const s = await api<{ name: string; from: string; details: string; price: string }>(`/internal/shares/${code}`).catch(() => null);
  if (!s) return false;
  const caption = [`<b>${esc(s.from)}</b> sizga pizza yubordi: <b>${esc(s.name)}</b>`, s.details && `\n${esc(s.details)}`, s.price && `\nNarxi: <b>${s.price}</b>`].filter(Boolean).join('\n'), reply_markup = open('Shu pizzani ochish', `/p/${code}`);
  const im = await photo(`/internal/shares/${code}/photo`);
  if (im) await ctx.replyWithPhoto(im, { caption, parse_mode: 'HTML', reply_markup }); else await ctx.reply(caption, { parse_mode: 'HTML', reply_markup });
  return true;
}

priv.command('start', async (ctx) => {
  const code = /^p_([A-Za-z0-9]{10})$/.exec(ctx.match)?.[1];
  if (code && await openShared(ctx, code)) return void (await ctx.reply('Menyu va buyurtmalaringiz pastdagi tugmalarda.', { reply_markup: keyboard }));
  await ctx.reply(`Assalomu alaykum, <b>${esc(ctx.from.first_name)}</b>! 🍕\n\nPIZZA LAB’da pizzani o‘zingiz yig‘asiz: xamir, sous va masalliqlarni tanlang, narx darhol hisoblanadi.`, { parse_mode: 'HTML', reply_markup: keyboard });
  const hello = { caption: 'Boshlash uchun ilovani oching:', reply_markup: open('Ilovani ochish') };
  // Bir marta yuklanadi, keyin Telegram'dagi file_id qayta ishlatiladi
  const sent = await ctx.replyWithPhoto(welcomeId ?? new InputFile(WELCOME), hello);
  welcomeId ??= sent.photo.at(-1)?.file_id;
});
priv.hears(M.menu, (ctx) => ctx.reply('Tayyor pizzalar va narxlar:', { reply_markup: open('Menyuni ochish') }));
priv.hears(M.build, (ctx) => ctx.reply('Pizzangizni noldan yig‘ing:', { reply_markup: open('Pizza yig‘ish', '/builder/custom') }));
priv.hears(M.orders, async (ctx) => {
  const list = await api<{ id: number; order_number: string; total_uzs: number; status: string }[]>(`/internal/orders/${ctx.from.id}`);
  await ctx.reply(list.length ? list.map((o) => `<b>${esc(o.order_number)}</b>: ${o.status}\n${formatUzs(o.total_uzs)}`).join('\n\n') : 'Sizda hali buyurtma yo‘q.', { parse_mode: 'HTML', reply_markup: open(list.length ? 'Batafsil ko‘rish' : 'Pizza tanlash', list.length ? '/orders' : '/') });
});
priv.hears(M.news, async (ctx) => {
  const posts = (await api<NewsPost[]>('/api/news')).slice(0, 3);
  await ctx.reply(posts.length ? posts.map((p) => `<b>${esc(p.title_uz)}</b>\n${esc(p.body_uz.slice(0, 600))}`).join('\n\n') : 'Hozircha yangilik yo‘q.', { parse_mode: 'HTML', reply_markup: open('Barcha yangiliklar', '/news') });
});
priv.hears(M.contact, async (ctx) => {
  const { store: s } = await api<Bootstrap>('/api/bootstrap');
  const lines = [s.phone && `📞 ${s.phone}`, s.address && `📍 ${s.address}`, s.working_hours && `🕒 ${s.working_hours}`].filter(Boolean);
  await ctx.reply(lines.length ? lines.join('\n') : 'Aloqa ma’lumotlari hali kiritilmagan.');
});
const panel = (ctx: Context, text: string) => ctx.reply(text, { reply_markup: open('Admin panel', '/admin/') });
/** Yangi do'konning birinchi admini: 8 xonali kod serverni yoqqan odamning oynasida chiqadi */
async function firstAdmin(ctx: Context, code: string) {
  const { id, first_name, last_name } = ctx.from!, ok = await call('/internal/first-admin', { code, user: { id, first_name, last_name } }).then(() => true, () => false);
  await (ok ? panel(ctx, 'Tabriklaymiz, siz endi adminsiz. Menyu, narxlar, hududlar va buyurtmalar shu panelda. Yangi buyurtmalar haqida shu yerga xabar keladi.') : ctx.reply('Kod noto‘g‘ri yoki eskirgan.'));
}
async function adminPanel(ctx: Context) {
  const { role } = await api<{ role: string }>(`/internal/role/${ctx.from!.id}`);
  if (role !== 'customer') return void (await panel(ctx, 'Boshqaruv paneli:'));
  const { admin } = await api<{ admin: boolean }>('/internal/has-admin');
  await ctx.reply(admin ? 'Bu bo‘lim faqat xodimlar uchun.' : 'Do‘konda hali admin yo‘q. Server yoqilganda chiqqan 8 xonali kodni shu yerga yozing.');
}
priv.command('admin', (ctx) => (ctx.match ? firstAdmin(ctx, ctx.match.replace(/\D/g, '')) : adminPanel(ctx)));
// Kodni chiziqchasiz, "admin" so'zi bilan yoki faqat raqamini yozsa ham tushunadi
priv.hears(/^\s*(?:admin\s*)?(\d{4})[\s-]?(\d{4})\s*$/i, async (ctx) => {
  const { admin } = await api<{ admin: boolean }>('/internal/has-admin');
  if (!admin) await firstAdmin(ctx, ctx.match[1]! + ctx.match[2]!);
});
priv.hears(/^\s*admin\s*$/i, adminPanel);
bot.catch((e) => {
  console.error('Bot xatosi:', e.error instanceof Error ? e.error.message : e.error);
  e.ctx.reply('Hozir javob bera olmayapmiz. Birozdan keyin urinib ko‘ring.').catch(() => {});
});

interface Note { id: number; chat_id: number; text: string; button_json: { text: string; path: string } | null; attempts: number; photo_order_id: number | null }
/** Telegram surat ostiga 1024 belgigacha matn sig'diradi */
const CAPTION = 1000;
/** Bitta buyurtma surati bir necha xodimga ketadi: birinchi yuborilgandan keyin Telegram'dagi nusxasi ishlatiladi */
const sentPhotos = new Map<number, string>();
async function send(n: Note) {
  const reply_markup = n.button_json ? open(n.button_json.text, n.button_json.path) : undefined, id = n.photo_order_id;
  const im = id ? sentPhotos.get(id) ?? await photo(`/internal/orders/${id}/photo`) : null, fits = n.text.length <= CAPTION;
  if (id && im) {
    const m = await bot.api.sendPhoto(n.chat_id, im, fits ? { caption: n.text, parse_mode: 'HTML', reply_markup } : undefined);
    sentPhotos.set(id, m.photo.at(-1)!.file_id);
    if (sentPhotos.size > 200) sentPhotos.delete(sentPhotos.keys().next().value!);
    if (fits) return;
  }
  await bot.api.sendMessage(n.chat_id, n.text, { parse_mode: 'HTML', link_preview_options: { is_disabled: true }, reply_markup });
}
let running = true;
async function deliver() {
  while (running) {
    let count = 0;
    try {
      const batch = await api<Note[]>('/internal/claim', {});
      count = batch.length;
      for (const n of batch) {
        let ack: object = { id: n.id, ok: true };
        try {
          await send(n);
        } catch (e) {
          const g = e instanceof GrammyError ? e : null;
          // 400/403: mijoz botni bloklagan yoki /start bosmagan, qayta urinish foydasiz
          ack = { id: n.id, ok: false, permanent: g?.error_code === 403 || g?.error_code === 400, retry_after: g?.parameters.retry_after ?? Math.min(15 * 2 ** n.attempts, 3600), error: String(g?.description ?? 'tarmoq xatosi').slice(0, 300) };
        }
        await api('/internal/ack', ack);
        await new Promise((r) => setTimeout(r, 40));
      }
    } catch (e) { console.error('Xabarnoma navbati:', e instanceof Error ? e.message : e); }
    if (count < 20) await new Promise((r) => setTimeout(r, 2000));
  }
}

/** Yangi bot bo'm-bo'sh ko'rinmasin. Egasi o'zi qo'ygan tavsif va surat o'zgartirilmaydi. */
async function dressUp(id: number) {
  const [long, short, photos] = await Promise.all([bot.api.getMyDescription(), bot.api.getMyShortDescription(), bot.api.getUserProfilePhotos(id, { limit: 1 })]);
  if (!long.description) await bot.api.setMyDescription('Pizzani o‘zingiz yig‘ing: xamir, sous va masalliqlarni tanlaysiz, yarmi unday, yarmi bunday ham bo‘ladi. Narx darhol ko‘rinadi, pizza pechdan eshigingizgacha kuzatib boriladi.');
  if (!short.short_description) await bot.api.setMyShortDescription('O‘z pizzangizni yig‘ing va yetib kelishini kuzating.');
  if (!photos.total_count) await bot.api.setMyProfilePhoto({ type: 'static', photo: new InputFile(AVATAR) });
}

await bot.api.setMyCommands([{ command: 'start', description: 'Boshlash' }]);
if (hasApp) await bot.api.setChatMenuButton({ menu_button: { type: 'web_app', text: 'PIZZA LAB', web_app: { url: WEBAPP } } });
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.once(s, () => { running = false; void bot.stop(); });
void deliver();
// Ulashish havolasi t.me/<bot> ko'rinishida bo'lishi uchun API bot nomini bilishi kerak
const register = (username: string): Promise<unknown> => api('/internal/bot', { username }).catch(() => new Promise((r) => setTimeout(r, 5000)).then(() => (running ? register(username) : null)));
await bot.start({ onStart: (me) => { console.log(`Bot ishga tushdi: @${me.username}`); if (me.username) void register(me.username); dressUp(me.id).catch((e) => console.error('Bot profili:', e instanceof Error ? e.message : e)); } });
