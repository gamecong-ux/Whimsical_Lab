import { CELLS, FANG, GRAZE, PHOTO, ROT } from './cells.ts';
import { compile, focusOf, traitsOf, type Dna, type DnaCell } from './dna.ts';
import type { LifeParams } from './params.ts';
import { openSnapshot } from './snapshot.ts';
import { BIRTH_KEEP, GROW_KEEP, place, stepWorld, type LifeWorld } from './world.ts';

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
export interface Forecast {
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
  const baby = [...b.order.slice(0, b.seed)].map((i) => cells[i]), young = traitsOf(baby, p);
  const focus = focusOf([PHOTO, GRAZE, FANG, ROT].filter(n).length, p);
  const meal = (kind: Meal['kind'], mouths: number, gain: number, rest: number): Meal[] => mouths ? [{ kind, gain, need: gain > 0 ? t.upkeep * 100 / gain : null, max: mouths * 100 / rest }] : [];
  let child: Child | null = null;
  if (!t.errors.length && b.vents) {
    const gift = young.capacity * p.seedEnergy;
    let capacity = young.capacity, spent = 0, first = 0, full = 0;
    for (const i of b.order.slice(b.seed)) {
      const c = CELLS[b.kind[i]];
      spent += c.cost;
      full = Math.max(full, spent + capacity * GROW_KEEP - gift);
      first ||= full;
      capacity += c.capacity;
    }
    child = { cells: [...b.order.slice(0, b.seed)], lasts: young.upkeep ? gift / young.upkeep : 0, speed: young.speed, first, full };
  }
  return {
    use: t.upkeep, adult: t.upkeep ? t.capacity / t.upkeep : 0, parent: t.upkeep ? t.capacity * BIRTH_KEEP / t.upkeep : 0, child,
    light: t.income ? t.upkeep / t.income : null,
    meals: [...meal('plant', n(GRAZE), larder.plant * p.plantYield * focus, p.grazeRest), ...meal('meat', n(FANG), larder.meat * p.meatYield * focus, p.fangRest), ...meal('corpse', n(ROT), larder.corpse * 0.95 * focus, 3)],
  };
}

export interface Trial { placed: number; left: number; births: number; starved: number; eaten: number; aged: number }
export const TRIAL = { runs: 3, spots: 5, each: 4, steps: 1500 };

/** 写し取った世界に設計を放し、実際に進めて結果を数える。元の世界には影響しない。 */
export function tryOut(snapshot: unknown, dna: Dna, run: number, onStep?: (done: number) => void): Trial {
  const w = openSnapshot(snapshot)!, name = `${dna.name}（試し）`;
  for (let i = 0; i < run * 97; i++) w.rng.next(); // 回ごとに、場所と成り行きを変える
  for (let i = 0; i < TRIAL.spots; i++) place(w, { ...dna, name }, 12 + w.rng.int(w.width - 24), 12 + w.rng.int(w.height - 24), TRIAL.each, 6);
  const s = w.species.find((v) => v.name === name)!;
  for (let i = 0; i < TRIAL.steps && s.pop; i++) { stepWorld(w); if (i % 100 === 99) onStep?.(i + 1); }
  return { placed: s.placed, left: s.pop, births: s.births, ...s.deaths };
}
