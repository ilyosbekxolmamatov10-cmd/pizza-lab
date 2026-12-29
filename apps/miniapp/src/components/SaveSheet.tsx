import type { PizzaLine } from '@pizza-lab/shared';
import { useState, type FormEvent } from 'react';
import type { Piece } from '../lib/placementEngine';
import { describe, linePrice, pizzaTitle } from '../lib/pricing';
import { useFavorites } from '../store/favorites';
import { useMenu } from '../store/menu';
import { toast, useMe } from '../store/ui';
import { PizzaPhoto } from './PizzaPhoto';
import { Price } from './Price';
import { Sheet } from './Sheet';

/** Pizzaga nom berib sevimlilarga saqlash */
export function SaveSheet({ line, pieces, onClose }: { line: PizzaLine; pieces: Piece[]; onClose: () => void }) {
  const menu = useMenu(), me = useMe((s) => s.me?.full_name.split(' ')[0]), [busy, setBusy] = useState(false);
  const [name, setName] = useState(line.base === 'custom' ? `${me ?? 'Mening'}${me ? 'ning' : ''} pizzasi`.replace('Mening pizzasi', 'Mening pizzam') : pizzaTitle(menu, line).slice(0, 40));
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    try { await useFavorites.getState().save(name, line); toast('Sevimlilarga saqlandi'); onClose(); } catch (x) { toast((x as Error).message, 'error'); setBusy(false); }
  };
  return (
    <Sheet title="Sevimlilarga saqlash" onClose={onClose}>
      <form onSubmit={submit}>
        <div className="flex items-center gap-4"><PizzaPhoto className="w-[92px] shrink-0" line={line} pieces={pieces} label="" /><div className="min-w-0"><p className="line-clamp-4 text-[13.5px] leading-snug whitespace-pre-line text-ash">{describe(menu, line)}</p><Price value={linePrice(menu, line)} className="mt-1 block font-semibold text-gold tabular-nums" /></div></div>
        <label htmlFor="fav-name" className="mt-5 mb-2 block font-semibold">Pizzangiz nomi</label>
        <input id="fav-name" className="field" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" enterKeyHint="done" />
        <button className="btn mt-4 w-full" disabled={busy || !name.trim()}>{busy ? 'Saqlanmoqda…' : 'Saqlash'}</button>
      </form>
    </Sheet>
  );
}
