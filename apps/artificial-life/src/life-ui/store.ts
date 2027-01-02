import { cleanCells, cleanMove, designKey, fromLab, usesBrood, type Dna } from '../life/dna.ts';
import { cleanParams, type LifeParams } from '../life/params.ts';
import { findScenario, NURSERY } from '../life/scenarios.ts';
import { cleanWeights, PRESETS, type Metric, type Weights } from '../life/score.ts';
import type { Paint } from './view.ts';

/** この端末に残すもの。実験室のデータ（artificial-life:v1）とは別の場所で、あちらは読むだけ。 */
export interface Saved { scenario: string; seed: number; params: LifeParams; mine: Dna[]; draft: Dna; paint: Paint; rank: Metric; /** DNA量の係数。世界の法則とは別に持つ */ weights: Weights; speed: number; /** 1回に飛ばすステップ数 */ skip: number;
  /** 読み込んだ直後の設計。ステータスの比較元。新しく作り始めたときは null */
  base: Dna | null;
  /** お気に入り。登録した時点の写しで、新しい順 */
  favs: Dna[];
  /** 設計画面の配置。画面が広い場合と狭い場合で別々に覚える。まだ選んでいなければ null */
  arrange: Record<Room, Arrange | null>;
  chart: Chart; shelf: Shelf }
export type Room = 'wide' | 'narrow';
export type Arrange = 'row' | 'column';
export type Chart = 'bar' | 'hex';
export type Shelf = 'first' | 'released' | 'fav';
/** 「放したDNA」に出す件数。元の記録（mine）は消さない */
export const SHOWN = 12;
/** 「飛ばす」で選べるステップ数 */
export const SKIPS: readonly number[] = [100, 500, 1000, 3000, 10000];
/** 第12回からの保存先。OLD は第11回までの保存で、読むだけにして決して書き換えない */
const KEY = 'artificial-life:biosphere:v2', OLD = 'artificial-life:biosphere:v1';
const LAB = 'artificial-life:v1';
type Loose = Record<string, unknown>;
const obj = (v: unknown): Loose => (typeof v === 'object' && v !== null && !Array.isArray(v) ? v as Loose : {});
const read = (key: string): Loose => { try { return obj(JSON.parse(localStorage.getItem(key) ?? '{}')); } catch { return {}; } };

export function cleanDna(raw: unknown): Dna | null {
  const o = obj(raw), cells = cleanCells(o.cells);
  if (!cells || typeof o.name !== 'string') return null;
  return { name: o.name.slice(0, 16), color: /^#[0-9a-f]{6}$/i.test(String(o.color)) ? String(o.color) : '#ffffff', cells, ...cleanMove(o.move), mine: true, ...cleanBests(o) };
}
/** 同じ名前で違う設計のDNAがあれば、番号を付けて区別する。前の版の記録を残して比べられる。 */
export function uniqueName(dna: Dna, known: readonly Dna[]): Dna {
  const key = designKey(dna.cells), stem = dna.name.replace(/ \d+$/, '').slice(0, 13);
  for (let n = 1; ; n++) {
    const name = n === 1 ? dna.name : `${stem} ${n}`;
    if (known.filter((d) => d.name === name).every((d) => designKey(d.cells) === key && d.mine)) return { name, color: dna.color, cells: dna.cells, mine: true };
  }
}
const copy = (d: Dna): Dna => ({ ...d, cells: d.cells.map((c) => ({ ...c })) });
/** 放したDNAを、いちばん新しいものとして記録する（末尾が最新）。放し直しなら、最高記録を引き継いで移す */
export function recordRelease(mine: readonly Dna[], dna: Dna): Dna[] {
  const same = (d: Dna) => d.name === dna.name && designKey(d.cells) === designKey(dna.cells), old = mine.find(same);
  return [...mine.filter((d) => !same(d)), { ...copy(dna), ...(old?.bests ? { bests: old.bests } : {}) }];
}
/** 画面に出す分。新しい順 */
export const released = (mine: readonly Dna[]): Dna[] => mine.slice(-SHOWN).reverse();
/** お気に入りの見分け方。名前・色・設計のどれかが違えば、別のもの */
export const favKey = (d: Dna): string => `${d.name}\n${d.color.toLowerCase()}\n${designKey(d.cells)}`;
export const isFav = (favs: readonly Dna[], dna: Dna): boolean => favs.some((f) => favKey(f) === favKey(dna));
/** 登録していなければ写しを先頭に加え、していれば外す */
export function toggleFav(favs: readonly Dna[], dna: Dna): Dna[] {
  if (isFav(favs, dna)) return favs.filter((f) => favKey(f) !== favKey(dna));
  const { name, color, cells, mine } = copy(dna);
  return [{ name, color, cells, ...(mine ? { mine } : {}) }, ...favs];
}
const cleanFav = (raw: unknown): Dna | null => { const d = cleanDna(raw); if (!d) return null; const { mine: _m, bests: _b, ...rest } = d; void _m; void _b; return { ...rest, ...(obj(raw).mine === true ? { mine: true } : {}) }; };

/** 第9回までの best は細胞数の占有率なので、D0 の記録として引き継ぐ。 */
function cleanBests(o: Loose): Pick<Dna, 'bests'> {
  const b = obj(o.bests), ok = (v: unknown): v is number => typeof v === 'number' && v > 0 && v <= 100;
  const list = PRESETS.flatMap(({ id }) => { const v = b[id] ?? (id === 'D0' ? o.best : undefined); return ok(v) ? [[id, v]] : []; });
  return list.length ? { bests: Object.fromEntries(list) } : {};
}

const current = (): Loose => { const now = read(KEY); return Object.keys(now).length ? now : read(OLD); };
/** 第12回からの保存が、まだ1つもないか */
export const isFirstRun = (): boolean => !Object.keys(read(KEY)).length;
/** 卵・胎盤を使うため、この版の一覧に出していない設計の名前。元のデータは OLD に残っている */
export function heldBack(): string[] {
  const old = read(OLD), list = [...(Array.isArray(old.mine) ? old.mine : []), old.draft].flatMap((d) => cleanDna(d) ?? []).filter((d) => usesBrood(d.cells));
  return [...new Set(list.map((d) => d.name))];
}

/** 第15回までの「いつ動くか」は、次に保存すると消える。その前に、元の保存を1度だけ写しておく。写せなくても、保存は続ける */
export const MOVES_KEPT = `${KEY}:with-moves`;
function keepMoves(): void {
  try { const raw = localStorage.getItem(KEY); if (raw && /"move":"(hungry|food)"/.test(raw) && localStorage.getItem(MOVES_KEPT) === null) localStorage.setItem(MOVES_KEPT, raw); } catch { /* 空きがないときは写さない */ }
}
export function loadSaved(first: Dna): Saved {
  const s = current(), gone = s.scenario === NURSERY.id, scenario = findScenario(s.scenario);
  const open = (raw: unknown) => { const d = cleanDna(raw); return d && !usesBrood(d.cells) ? d : null; };
  if (gone) { delete s.params; delete s.seed; } // 今はない世界の広さや明るさを、別の世界へ持ち込まない
  const pick = <T extends string>(v: unknown, list: readonly T[]): T | null => (list.includes(v as T) ? v as T : null), rows = ['row', 'column'] as const, arrange = obj(s.arrange);
  const usable = (raw: unknown) => { const d = cleanFav(raw); return d && !usesBrood(d.cells) ? d : null; };
  return {
    scenario: scenario.id, seed: Number.isInteger(s.seed) ? (s.seed as number) >>> 0 : scenario.seed,
    params: cleanParams(s.params ? obj(s.params) : scenario.params),
    mine: (Array.isArray(s.mine) ? s.mine : []).flatMap((d) => open(d) ?? []),
    draft: open(s.draft) ?? first, paint: s.paint === 'cell' ? 'cell' : 'dna', rank: s.weights && s.rank === 'pop' ? 'pop' : 'dna', // 第9回までの保存は、選んでいなくても「個体数」と残っているので、DNA量から始める
    weights: cleanWeights(s.weights),
    speed: typeof s.speed === 'number' && s.speed > 0 ? s.speed : 30,
    skip: SKIPS.includes(s.skip as number) ? s.skip as number : 500,
    base: open(s.draft) ? usable(s.base) : copy(first), favs: (Array.isArray(s.favs) ? s.favs : []).flatMap((d) => usable(d) ?? []),
    arrange: { wide: pick(arrange.wide, rows), narrow: pick(arrange.narrow, rows) }, chart: pick(s.chart, ['bar', 'hex'] as const) ?? 'bar', shelf: pick(s.shelf, ['first', 'released', 'fav'] as const) ?? 'first',
  };
}
/** 保存できたら true。 */
export function save(s: Saved): boolean {
  keepMoves();
  try { localStorage.setItem(KEY, JSON.stringify({ ...current(), ...s })); return true; } catch { return false; }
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
