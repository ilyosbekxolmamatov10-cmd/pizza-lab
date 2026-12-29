import type { PizzaLine } from '@pizza-lab/shared';
import { toast } from '../store/ui';
import { api, signedIn } from './api';
import { tg } from './telegram';

/** Pizza havolasini do'stga yuborish: Telegram ichida suhbat tanlash oynasi, brauzerda tizim oynasi yoki nusxa */
export async function sharePizza(name: string, line: PizzaLine) {
  if (!signedIn) return toast('Ulashish uchun ilovani Telegram orqali oching', 'error');
  try {
    const { url } = await api<{ url: string }>('/shares', 'POST', { name: name.slice(0, 40), line }), link = url.startsWith('/') ? location.origin + url : url;
    const text = `“${name}”: men yig‘gan pizza. Ochib ko‘ring!`;
    if (tg) return tg.openTelegramLink(`https://t.me/share/url?${new URLSearchParams({ url: link, text })}`);
    if (navigator.share) return await navigator.share({ url: link, text }).catch(() => {});
    await navigator.clipboard.writeText(link);
    toast('Havola nusxalandi');
  } catch (e) { toast((e as Error).message, 'error'); }
}
