import { cleanCells, fromLab, type Dna } from '../life/dna.ts';
import { cleanParams, type LifeParams } from '../life/params.ts';
import { findScenario } from '../life/scenarios.ts';
import type { Paint } from './view.ts';

/** この端末に残すもの。実験室のデータ（artificial-life:v1）とは別の場所で、あちらは読むだけ。 */
export interface Saved { scenario: string; seed: number; params: LifeParams; mine: Dna[]; draft: Dna; paint: Paint; rank: 'pop' | 'mass'; speed: number }
const KEY = 'artificial-life:biosphere:v1';
const LAB = 'artificial-life:v1';
type Loose = Record<string, unknown>;
const obj = (v: unknown): Loose => (typeof v === 'object' && v !== null && !Array.isArray(v) ? v as Loose : {});
const read = (key: string): Loose => { try { return obj(JSON.parse(localStorage.getItem(key) ?? '{}')); } catch { return {}; } };

export function cleanDna(raw: unknown): Dna | null {
  const o = obj(raw), cells = cleanCells(o.cells);
  if (!cells || typeof o.name !== 'string') return null;
  return { name: o.name.slice(0, 16), color: /^#[0-9a-f]{6}$/i.test(String(o.color)) ? String(o.color) : '#ffffff', cells, mine: true, ...(typeof o.best === 'number' && o.best > 0 ? { best: o.best } : {}) };
}

export function loadSaved(first: Dna): Saved {
  const s = read(KEY), scenario = findScenario(s.scenario);
  return {
    scenario: scenario.id, seed: Number.isInteger(s.seed) ? (s.seed as number) >>> 0 : scenario.seed,
    params: cleanParams(s.params ? obj(s.params) : scenario.params),
    mine: (Array.isArray(s.mine) ? s.mine : []).flatMap((d) => cleanDna(d) ?? []),
    draft: cleanDna(s.draft) ?? first, paint: s.paint === 'cell' ? 'cell' : 'dna', rank: s.rank === 'mass' ? 'mass' : 'pop',
    speed: typeof s.speed === 'number' && s.speed > 0 ? s.speed : 30,
  };
}
/** 保存できたら true。 */
export function save(s: Saved): boolean {
  try { localStorage.setItem(KEY, JSON.stringify({ ...read(KEY), ...s })); return true; } catch { return false; }
}

/** 実験室で編集中の設計を、この世界の細胞に置きかえて返す。 */
export function labDesigns(): Dna[] {
  const lab = read(LAB), slots: [string, Loose][] = [['実験室', lab], ...Object.entries(obj(lab.shelf)).map(([k, v]): [string, Loose] => [k === 'basic' ? '実験室・基本' : '実験室・生態系', obj(v)])];
  return slots.flatMap(([name, slot]) => (Array.isArray(slot.designs) ? slot.designs : []).flatMap((cells, i): Dna[] => {
    if (!Array.isArray(cells) || !cells.length) return [];
    try {
      const clean = cleanCells(fromLab(cells));
      return clean ? [{ name: `${name}${'AB'[i] ?? ''}`, color: '#f2f4f7', cells: clean, mine: true }] : [];
    } catch { return []; }
  }));
}
