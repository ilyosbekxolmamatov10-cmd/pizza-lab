import { useEffect, useRef } from 'react';

interface TgButton { show(): void; hide(): void; onClick(f: () => void): void; offClick(f: () => void): void }
interface WebApp {
  initData: string; initDataUnsafe: { user?: { first_name: string; photo_url?: string }; start_param?: string };
  ready(): void; expand(): void; isVersionAtLeast(v: string): boolean; disableVerticalSwipes?(): void;
  setHeaderColor(c: string): void; setBackgroundColor(c: string): void; setBottomBarColor?(c: string): void;
  openLink(url: string): void; openTelegramLink(url: string): void; BackButton: TgButton;
  HapticFeedback: { impactOccurred(s: 'light' | 'medium' | 'rigid'): void; notificationOccurred(s: 'success' | 'error'): void };
  onEvent?(e: 'activated' | 'deactivated', f: () => void): void; offEvent?(e: 'activated' | 'deactivated', f: () => void): void;
  requestContact?(cb: (ok: boolean, r?: { responseUnsafe?: { contact?: { phone_number?: string } } }) => void): void;
}
const wa = (window as { Telegram?: { WebApp?: WebApp } }).Telegram?.WebApp;
/** Telegram ichida bo'lsagina bor; oddiy brauzerda null. */
export const tg: WebApp | null = wa?.initData ? wa : null;

export function initTelegram() {
  if (!tg) return;
  tg.ready(); tg.expand();
  if (tg.isVersionAtLeast('6.1')) { tg.setHeaderColor('#141414'); tg.setBackgroundColor('#141414'); }
  if (tg.isVersionAtLeast('7.7')) tg.disableVerticalSwipes?.();
  if (tg.isVersionAtLeast('7.10')) tg.setBottomBarColor?.('#141414');
}
const canHaptic = !!tg?.isVersionAtLeast('6.1');
export const tap = (s: 'light' | 'medium' | 'rigid' = 'light') => { if (canHaptic) tg!.HapticFeedback.impactOccurred(s); };
export const buzz = (s: 'success' | 'error') => { if (canHaptic) tg!.HapticFeedback.notificationOccurred(s); };

/**
 * Ilova ko'rinib turibdimi. Telegram'da yig'ib qo'yilgan ilova uchun brauzer "hidden" demasligi mumkin,
 * shuning uchun Telegram'ning o'z hodisasi ham tinglanadi: musiqa va video fonda davom etmasin.
 */
export function onActiveChange(cb: (active: boolean) => void): () => void {
  const page = () => cb(!document.hidden), on = () => cb(true), off = () => cb(false);
  document.addEventListener('visibilitychange', page);
  tg?.onEvent?.('activated', on); tg?.onEvent?.('deactivated', off);
  return () => { document.removeEventListener('visibilitychange', page); tg?.offEvent?.('activated', on); tg?.offEvent?.('deactivated', off); };
}

/** Ochiq oynalar ustma-ust: "Orqaga" faqat eng ustkisini yopadi */
const backStack: { current: () => void }[] = [];
const onBack = () => backStack.at(-1)?.current();
export function useBackButton(fn: () => void) {
  const ref = useRef(fn); ref.current = fn;
  useEffect(() => {
    if (!tg?.isVersionAtLeast('6.1')) return;
    if (!backStack.length) { tg.BackButton.onClick(onBack); tg.BackButton.show(); }
    backStack.push(ref);
    return () => {
      backStack.splice(backStack.indexOf(ref), 1);
      if (!backStack.length) { tg!.BackButton.offClick(onBack); tg!.BackButton.hide(); }
    };
  }, []);
}
export function requestPhone(cb: (phone: string) => void): boolean {
  if (!tg?.isVersionAtLeast('6.9') || !tg.requestContact) return false;
  tg.requestContact((ok, r) => { const p = r?.responseUnsafe?.contact?.phone_number; if (ok && p) cb(p.startsWith('+') ? p : `+${p}`); });
  return true;
}
