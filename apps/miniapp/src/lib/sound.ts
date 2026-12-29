import { create } from 'zustand';
import { isLite } from './perf';
import { onActiveChange } from './telegram';

/**
 * Ovozlar WebAudio orqali: kechikmaydi va iPhone'ning ovozsiz rejimiga bo'ysunadi.
 * Brauzer birinchi teginishgacha ovoz chiqarishga ruxsat bermaydi, shuning uchun hammasi o'sha payt uyg'onadi.
 */
const FILES = { drop: 'drop.wav', lift: 'lift.wav', whoosh: 'whoosh.wav', success: 'success.mp3', ding: 'ding.mp3', sizzle: 'sizzle.mp3', music: 'music.mp3' };
type Name = keyof typeof FILES;
/** Musiqa 16 taktlik halqa; fayl boshi va oxirida 0.4 s zaxira bor, shu sabab ulanish eshitilmaydi */
const LOOP_SECONDS = 43.671814, LOOP_FROM = 0.2, MUSIC_VOLUME = 0.2;

interface Prefs { fx: boolean; /** null: mijoz tanlamagan, admin sozlamasi amal qiladi */ music: boolean | null }
const saved = (): Prefs => { try { return { fx: true, music: null, ...JSON.parse(localStorage.getItem('sound') ?? '{}') }; } catch { return { fx: true, music: null }; } };
export const useSound = create<Prefs & { playing: boolean }>(() => ({ ...saved(), playing: false }));
let musicDefault = false;

let ctx: AudioContext | null = null;
const buffers = new Map<Name, Promise<AudioBuffer>>();
const load = (n: Name) => {
  let p = buffers.get(n);
  if (!p) { p = fetch(`/sound/${FILES[n]}`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); }).then((b) => ctx!.decodeAudioData(b)); buffers.set(n, p); p.catch(() => buffers.delete(n)); }
  return p;
};
export function play(n: Exclude<Name, 'music'>, volume = 0.5, semitones = 0): () => void {
  let stop = () => {};
  if (useSound.getState().fx && ctx?.state === 'running') void load(n).then((b) => {
    const s = ctx!.createBufferSource(), g = ctx!.createGain();
    s.buffer = b; s.playbackRate.value = 2 ** (semitones / 12); g.gain.value = volume;
    s.connect(g).connect(ctx!.destination); s.start();
    stop = () => { g.gain.setTargetAtTime(0, ctx!.currentTime, 0.06); s.stop(ctx!.currentTime + 0.3); };
  }, () => {});
  return () => stop();
}

let music: { src: AudioBufferSourceNode; gain: GainNode } | null = null, starting = false;
const wantsMusic = () => useSound.getState().music ?? (musicDefault && !isLite());
async function syncMusic() {
  if (ctx?.state !== 'running') return;
  if (!wantsMusic()) {
    if (music) { music.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.12); music.src.stop(ctx.currentTime + 0.7); music = null; }
    return useSound.setState({ playing: false });
  }
  if (music || starting) return;
  starting = true;
  const buffer = await load('music').catch(() => null);
  starting = false;
  if (!buffer || !wantsMusic() || music) return;
  const src = ctx.createBufferSource(), gain = ctx.createGain();
  src.buffer = buffer; src.loop = true;
  // O'z musiqangizni shu nom bilan qo'ysangiz (uzunligi boshqa), u boshidan oxirigacha aylanadi
  const ours = Math.abs(buffer.duration - LOOP_SECONDS - 0.8) < 0.3;
  src.loopStart = ours ? LOOP_FROM : 0; src.loopEnd = ours ? LOOP_FROM + LOOP_SECONDS : buffer.duration;
  gain.gain.setValueAtTime(0, ctx.currentTime); gain.gain.linearRampToValueAtTime(MUSIC_VOLUME, ctx.currentTime + 2.5);
  src.connect(gain).connect(ctx.destination); src.start(0, src.loopStart);
  music = { src, gain }; useSound.setState({ playing: true });
}
/** Pech sahnasida musiqa pasayib turadi */
export function duckMusic(seconds: number) {
  if (!music || !ctx) return;
  const g = music.gain.gain, t = ctx.currentTime;
  g.cancelScheduledValues(t); g.setTargetAtTime(MUSIC_VOLUME * 0.3, t, 0.15); g.setTargetAtTime(MUSIC_VOLUME, t + seconds, 0.5);
}
export function setPref(p: Partial<Prefs>) {
  useSound.setState(p);
  const { fx, music: m } = useSound.getState();
  localStorage.setItem('sound', JSON.stringify({ fx, music: m }));
  void syncMusic();
}
/** Ko'rinib turgan holatning teskarisi: birinchi teginish aynan shu tugmaga tushsa ham musiqa yonadi, o'chmaydi */
export const toggleMusic = () => setPref({ music: !useSound.getState().playing });

export function initSound(musicOn: boolean) {
  musicDefault = musicOn;
  const wake = () => {
    const Ctx = window.AudioContext ?? (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    if (!ctx) {
      // Mijoz o'z musiqasini tinglayotgan bo'lsa uni to'xtatib qo'ymaslik uchun (iOS 17+)
      const session = (navigator as { audioSession?: { type: string } }).audioSession;
      if (session) session.type = 'ambient';
      ctx = new Ctx();
    }
    void ctx.resume().then(() => {
      if (ctx!.state !== 'running') return;
      for (const e of EVENTS) document.removeEventListener(e, wake, true);
      void syncMusic();
      for (const n of ['drop', 'lift', 'whoosh'] as const) void load(n).catch(() => {});
    });
  };
  for (const e of EVENTS) document.addEventListener(e, wake, true);
  onActiveChange((on) => { if (ctx) void (on ? ctx.resume().then(syncMusic) : ctx.suspend()); });
}
const EVENTS = ['touchend', 'click', 'keydown'] as const;
