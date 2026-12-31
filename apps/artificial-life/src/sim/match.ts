import { checkDesign, type Design } from './design.ts';
import type { Dir } from './geometry.ts';
import type { Params } from './params.ts';
import { growFood, scatterFood } from './rules/food.ts';
import { movement } from './rules/movement.ts';
import { predation } from './rules/predation.ts';
import { reproduction } from './rules/reproduction.ts';
import { upkeep } from './rules/upkeep.ts';
import { addOrganism, createEmptyWorld, fits, PlacementError, type Team, type World } from './world.ts';

export interface MatchSetup {
  designs: readonly [Design, Design];
  params: Params;
  seed: number;
}

/** 1ステップの更新順。ルールを足す・入れ替えるときはここを変える。 */
export const PHASES: readonly ((w: World) => void)[] = [upkeep, predation, movement, reproduction, growFood];

export function createMatch({ designs, params, seed }: MatchSetup): World {
  for (const d of designs) {
    const { errors } = checkDesign(d, params);
    if (errors.length) throw new PlacementError(errors[0]);
  }
  if (params.initialPerTeam * 2 > params.maxPopulation) {
    throw new PlacementError('初期個体数の合計が、総個体数の上限を超えています');
  }
  const w = createEmptyWorld(designs, params, seed);
  for (let i = 0; i < params.initialPerTeam; i++) {
    for (const team of w.rng.shuffle<Team>([0, 1])) placeRandomly(w, team);
  }
  scatterFood(w, params.initialFood);
  record(w);
  return w;
}

function placeRandomly(w: World, team: Team): void {
  const body = w.blueprints[team];
  const energy = body.length * w.params.capacityPerCell * w.params.initialEnergyRatio;
  const place = (x: number, y: number, rot: Dir) => {
    if (!fits(w, body, x, y, rot)) return false;
    addOrganism(w, team, x, y, rot, energy);
    w.stats.teams[team].initial++;
    return true;
  };
  for (let i = 0; i < 200; i++) {
    if (place(w.rng.int(w.size), w.rng.int(w.size), w.rng.int(4) as Dir)) return;
  }
  // 混んでいて当たらないときは、置ける場所をすべて調べる
  const spots: [number, number, Dir][] = [];
  for (let y = 0; y < w.size; y++) {
    for (let x = 0; x < w.size; x++) {
      for (const rot of [0, 1, 2, 3] as const) if (fits(w, body, x, y, rot)) spots.push([x, y, rot]);
    }
  }
  if (spots.length === 0) throw new PlacementError('フィールドに初期個体を置ききれません');
  place(...spots[w.rng.int(spots.length)]);
}

export function step(w: World): void {
  if (isFinished(w)) return;
  w.tick++;
  for (const phase of PHASES) phase(w);
  record(w);
}

function record(w: World): void {
  const count = populations(w);
  w.stats.history[0].push(count[0]);
  w.stats.history[1].push(count[1]);
  if (!w.stats.firstExtinction && count.includes(0)) {
    const [a, b] = w.stats.teams;
    w.stats.firstExtinction = { tick: w.tick, teams: [{ ...a }, { ...b }], foodCount: w.foodCount };
  }
}

export function populations(w: World): [number, number] {
  const count: [number, number] = [0, 0];
  for (const o of w.organisms.values()) count[o.team]++;
  return count;
}

export function cellTotals(w: World): [number, number] {
  const count: [number, number] = [0, 0];
  for (const o of w.organisms.values()) count[o.team] += o.cells.length;
  return count;
}

export function isFinished(w: World): boolean {
  return w.tick >= w.params.maxSteps || w.organisms.size === 0;
}

/** 0・1は勝ったチーム、null は引き分け。 */
export function winner(w: World): Team | null {
  const [a, b] = populations(w);
  return a === b ? null : a > b ? 0 : 1;
}

/** 描画なしで最後まで進める。 */
export function runMatch(setup: MatchSetup): World {
  const w = createMatch(setup);
  while (!isFinished(w)) step(w);
  return w;
}
