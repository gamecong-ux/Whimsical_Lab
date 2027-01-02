import { CELLS, FANG, GRAZE, PHOTO, ROT } from './cells.ts';
import { BEARS, compile, designErrors, eggCost, focusOf, LAYS, traitsOf, wombCost, type Body, type BreedMode, type Dna, type DnaCell } from './dna.ts';
import type { LifeParams } from './params.ts';
import { totalTally } from './score.ts';
import { openSnapshot } from './snapshot.ts';
import { BIRTH_KEEP, GROW_KEEP, lives, place, stepWorld, type LifeWorld } from './world.ts';

/** いまの世界にいる相手から、1口で得られる量の平均（割合や兼業の影響をかける前）。いなければ0。 */
export interface Larder { plant: number; meat: number; corpse: number }
export function larderOf(w: LifeWorld): Larder {
  const sum = [0, 0], bites = [0, 0];
  for (const o of w.list) {
    const b = w.species[o.dna].body, g = b.rooted ? 0 : 1;
    sum[g] += o.energy; // 全細胞をかじり取れば、ためた分もすべて渡る
    for (let i = 0; i < b.n; i++) if (o.hp[i]) { sum[g] += CELLS[b.kind[i]].food; bites[g] += o.hp[i]; }
  }
  let corpse = 0, piles = 0;
  for (const pile of [w.carrion, w.litter]) for (const v of pile) if (v > 0.2) { corpse += Math.min(3, v); piles++; }
  return { plant: bites[0] ? sum[0] / bites[0] : 0, meat: bites[1] ? sum[1] / bites[1] : 0, corpse: piles ? corpse / piles : 0 };
}

export interface Meal { kind: 'plant' | 'meat' | 'corpse'; /** 1口で得られる量 */ gain: number; /** 100ステップに要る口数。相手がいなければ null */ need: number | null; /** かじり続けたときの上限 */ max: number }
export interface Child {
  /** 生まれたときに持っている細胞（設計の何番目か） */
  cells: number[];
  /** 何も得ずに耐えられるステップ数 */
  lasts: number;
  speed: number;
  /** 次の細胞を1つ作るまでと、育ちきるまでに得る必要のある量。その間の消費は含まない */
  first: number;
  full: number;
}
/** 卵生・胎生の、子1体にかかるもの */
export interface BroodPlan {
  mode: BreedMode;
  /** 親が払う合計。胎生は、妊娠中に少しずつ払う分の合計 */
  total: number;
  /** 始めるのに要る残量。親に残す分を含む */
  start: number;
  /** 払ったあとの親の残量の目安。満腹で産卵した場合と、いちばん少ない場合 */
  after: [number, number];
  /** ためられる量が足りない分。0なら足りている */
  short: number;
  /** 独立するまでの長さ（いちばん早い場合） */
  time: number;
}
export interface Forecast {
  brood: BroodPlan | null;
  /** 1ステップの消費（維持と移動） */
  use: number;
  /** 満腹から、何も得ずに耐えられるステップ数 */
  adult: number;
  /** 子を産んだ直後に、いちばん少ない場合で耐えられるステップ数 */
  parent: number;
  /** 生まれたばかりの子。産めない設計なら null */
  child: Child | null;
  /** いちばん明るくすいた場所の光の、何割で消費をまかなえるか。光合成がなければ null */
  light: number | null;
  meals: Meal[];
}

/** 設計だけから分かる、暮らしの見通し。それぞれ、その稼ぎ方だけで暮らす場合の目安。 */
export function forecast(cells: readonly DnaCell[], p: LifeParams, larder: Larder): Forecast {
  const t = traitsOf(cells, p), b = compile(cells), n = (k: number) => b.kind.filter((v) => v === k).length;
  const first = b.mode === LAYS ? b.hatch : b.mode === BEARS ? b.n : b.seed; // 独立するときの細胞数
  const baby = [...b.order.slice(0, first)].map((i) => cells[i]), young = traitsOf(baby, p);
  const focus = focusOf([PHOTO, GRAZE, FANG, ROT].filter(n).length, p);
  const meal = (kind: Meal['kind'], mouths: number, gain: number, rest: number): Meal[] => mouths ? [{ kind, gain, need: gain > 0 ? t.upkeep * 100 / gain : null, max: mouths * 100 / rest }] : [];
  let child: Child | null = null;
  if (!t.errors.length && b.vents) {
    const gift = young.capacity * p.seedEnergy;
    let capacity = young.capacity, spent = 0, next = 0, full = 0;
    for (const i of b.order.slice(first)) {
      const c = CELLS[b.kind[i]];
      spent += c.cost;
      full = Math.max(full, spent + capacity * GROW_KEEP - gift);
      next ||= full;
      capacity += c.capacity;
    }
    child = { cells: [...b.order.slice(0, first)], lasts: young.upkeep ? gift / young.upkeep : 0, speed: young.speed, first: next, full };
  }
  let brood: BroodPlan | null = null;
  if (child && (b.mode === LAYS || b.mode === BEARS)) {
    const keep = t.capacity * keepOf(b, p), cost = b.mode === LAYS ? eggCost(b, p) : wombCost(b, p), start = keep + (b.mode === LAYS ? cost.total : CELLS[b.kind[b.order[0]]].cost);
    brood = { mode: b.mode, total: cost.total, start, after: [Math.max(keep, t.capacity - (b.mode === LAYS ? cost.total : 0)), keep], short: Math.max(0, (start - t.capacity) / (1 - keepOf(b, p))), time: cost.time };
  }
  return {
    brood, use: t.upkeep, adult: t.upkeep ? t.capacity / t.upkeep : 0, parent: t.upkeep ? t.capacity * (brood ? keepOf(b, p) : BIRTH_KEEP) / t.upkeep : 0, child,
    light: t.income ? t.upkeep / t.income : null,
    meals: [...meal('plant', n(GRAZE), larder.plant * p.plantYield * focus, p.grazeRest), ...meal('meat', n(FANG), larder.meat * p.meatYield * focus, p.fangRest), ...meal('corpse', n(ROT), larder.corpse * 0.95 * focus, 3)],
  };
}

/** 産卵・妊娠の支払いのあと、親に残す割合 */
const keepOf = (b: Body, p: LifeParams) => (b.mode === LAYS ? p.broodKeep : p.wombKeep);

export interface Trial { steps: number; placed: number; left: number; /** 産卵・妊娠の開始。直接出生では0 */ begun: number; /** 終わったときに、まだ卵の中・胎内にいる子 */ inside: number; /** 独立する前に失われた子 */ lost: number; /** 独立した子 */ births: number; starved: number; eaten: number; aged: number; /** 終わったときの、種類ごとの細胞数。この設計の分と、世界全体 */ cells: number[]; all: number[] }
export const TRIAL = { runs: 3, spots: 5, each: 4, steps: 1500, long: 5000 };

/** 写し取った世界に設計を放し、実際に進めて結果を数える。元の世界には影響しない。 */
export function tryOut(snapshot: unknown, dna: Dna, run: number, onStep?: (done: number) => void, steps = TRIAL.steps): Trial {
  if (designErrors(dna.cells).length) throw new Error('放せない設計です');
  const w = openSnapshot(snapshot)!, name = `${dna.name}（試し）`;
  for (let i = 0; i < run * 97; i++) w.rng.next(); // 回ごとに、場所と成り行きを変える
  for (let i = 0; i < TRIAL.spots; i++) place(w, { ...dna, name }, 12 + w.rng.int(w.width - 24), 12 + w.rng.int(w.height - 24), TRIAL.each, 6);
  const s = w.species.find((v) => v.name === name)!;
  for (let i = 0; i < steps && lives(s); i++) { stepWorld(w); if (i % 100 === 99) onStep?.(i + 1); }
  const inside = s.eggs + w.list.reduce((a, o) => a + (o.dna === s.id ? o.wombs?.length ?? 0 : 0), 0), begun = s.brood.laid + s.brood.conceived;
  return { steps, placed: s.placed, left: s.pop, begun, inside, lost: begun ? begun - inside - s.births : 0, births: s.births, ...s.deaths, cells: [...s.tally], all: totalTally(w) };
}
