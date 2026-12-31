import { Rng } from '../sim/rng.ts';
import { cleanCells, compile, eyesOf } from './dna.ts';
import { cleanParams } from './params.ts';
import type { LifeWorld } from './world.ts';

const VERSION = 1;
/** 世界をそのまま写し取る。読み直すと、続きが同じ結果になる。 */
export function takeSnapshot(w: LifeWorld): unknown {
  const { rng, species, slots: _slots, ...rest } = w;
  void _slots;
  return structuredClone({
    version: VERSION, rng: (rng as unknown as { state: number }).state, rest, slotCount: w.slots.length,
    species: species.map(({ body: _body, ...s }) => { void _body; return s; }),
  });
}

export function openSnapshot(raw: unknown): LifeWorld | null {
  const s = structuredClone(raw) as { version?: number; rng: number; rest: Omit<LifeWorld, 'rng' | 'species' | 'slots'>; slotCount: number; species: Omit<LifeWorld['species'][number], 'body'>[] } | null;
  if (!s || s.version !== VERSION || !s.species.every((x) => cleanCells(x.cells))) return null;
  const w: LifeWorld = { ...s.rest, params: cleanParams(s.rest.params), rng: new Rng(s.rng), species: s.species.map((x) => ({ ...x, body: compile(x.cells) })), slots: Array.from({ length: s.slotCount }, () => null) };
  for (const o of w.list) {
    w.slots[o.slot] = o;
    o.eyes = eyesOf(w.species[o.dna].body, o.hp); // 前に保存した世界には入っていない
  }
  return w;
}
