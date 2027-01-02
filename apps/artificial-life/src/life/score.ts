import { CELLS, indexOfKind, KINDS, shownCells, type CellKind } from './cells.ts';
import type { DnaCell } from './dna.ts';
import { lives, type LifeWorld, type Species } from './world.ts';

/**
 * DNA量の数え方。生きている体に今ある細胞へ、種類ごとの係数をかけて足す。
 * 集計と表示だけに使い、世界の法則（world.ts）からは決して読まない。
 */
export type Weights = Record<CellKind, number>;
export type PresetId = 'D0' | 'D1' | 'D2' | 'D3';
const of = (photo: number, shell: number, store: number, rot: number, graze: number, gonad: number): Weights => ({ photo, graze, fang: 1, rot, motor: 1, sense: 1, gonad, store, shell, egg: gonad, womb: gonad }); // 卵と胎盤は、生殖と同じ点
export const PRESETS: readonly { id: PresetId; name: string; note: string; weights: Readonly<Weights> }[] = [
  { id: 'D0', name: 'D0 従来', note: 'どの細胞も1。細胞の数と同じになる', weights: of(1, 1, 1, 1, 1, 1) },
  { id: 'D1', name: 'D1 比較', note: '光合成と殻を0.1にする', weights: of(0.1, 0.1, 0.2, 0.5, 0.8, 0.5) },
  { id: 'D2', name: 'D2 標準', note: '光合成と殻を0.05にする。今のおすすめ（暫定）', weights: of(0.05, 0.05, 0.2, 0.5, 1, 0.2) },
  { id: 'D3', name: 'D3 比較', note: '光合成と殻だけを、D2の半分にする', weights: of(0.025, 0.025, 0.2, 0.5, 1, 0.2) },
];
export const DEFAULT_WEIGHTS: Readonly<Weights> = PRESETS[2].weights;
export const WEIGHT_MAX = 1000;

export const validWeight = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= WEIGHT_MAX;
/** 使えない値（負の数、数でないもの、無限大）は、標準値に戻す。 */
export function cleanWeights(input: unknown): Weights {
  const o = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>;
  const pick = (k: CellKind) => (validWeight(o[k]) ? o[k] : DEFAULT_WEIGHTS[k]);
  // 第10回までの保存には卵と胎盤の点がないので、その人の「生殖」と同じにする
  return Object.fromEntries(KINDS.map((k) => [k, (k === 'egg' || k === 'womb') && o[k] === undefined ? pick('gonad') : pick(k)])) as Weights;
}
/** 4つの数え方のどれと同じか。どれとも違えば null（カスタム） */
export const presetOf = (w: Weights) => PRESETS.find((p) => shownCells().every(({ kind: k }) => p.weights[k] === w[k])) ?? null;

/** 種類ごとの細胞数（CELLS の順）から、DNA量を出す。丸めない。 */
export function dnaOf(tally: ArrayLike<number>, w: Weights): number {
  let sum = 0;
  for (let k = 0; k < CELLS.length; k++) sum += tally[k] * w[CELLS[k].kind];
  return sum;
}
export function tallyCells(cells: readonly DnaCell[]): number[] {
  const t = CELLS.map(() => 0);
  for (const c of cells) t[indexOfKind(c.kind)]++;
  return t;
}
/** 世界にある細胞の、種類ごとの合計。卵と胎児の、できあがった細胞も含む */
export const totalTally = (w: LifeWorld): number[] => CELLS.map((_, k) => w.species.reduce((a, s) => a + s.tally[k], 0));
/** 占有率（%）。全体が0なら0 */
export const percentOf = (part: number, whole: number): number => (whole > 0 ? part / whole * 100 : 0);

export type Metric = 'dna' | 'pop';
export const valueOf = (s: Species, m: Metric, w: Weights): number => (m === 'pop' ? s.pop : dnaOf(s.tally, w));
export const wholeOf = (world: LifeWorld, m: Metric, w: Weights): number => (m === 'pop' ? world.list.length : dnaOf(totalTally(world), w));

/** 生きているDNAを多い順に並べる（同じ値なら世界に現れた順）。絶滅したDNAは別に、新しい順で返す。元の並びは変えない。 */
export function rank(world: LifeWorld, m: Metric, w: Weights): { alive: Species[]; gone: Species[] } {
  const v = new Map(world.species.map((s) => [s, valueOf(s, m, w)]));
  return {
    alive: world.species.filter(lives).sort((a, b) => v.get(b)! - v.get(a)! || a.id - b.id),
    gone: world.species.filter((s) => !lives(s)).sort((a, b) => b.lastTick - a.lastTick || a.id - b.id),
  };
}

/** 推移。DNA量は、その時点の細胞数に今の係数をかけて出し直す。細胞の内訳がない古い記録は含めず、cut で知らせる。 */
export function series(world: LifeWorld, s: Species, m: Metric, w: Weights): { ticks: number[]; values: number[]; cut: boolean } {
  const { ticks, since } = world.record, born = ticks.findIndex((t) => t > s.firstTick), start = born < 0 ? ticks.length : born;
  const from = m === 'dna' ? Math.max(start, since) : start;
  return { ticks: ticks.slice(from), values: m === 'pop' ? s.history.pop.slice(from) : s.history.cells.slice(from).map((t) => dnaOf(t, w)), cut: from > start };
}
