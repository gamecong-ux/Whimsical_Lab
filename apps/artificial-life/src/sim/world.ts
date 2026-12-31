import type { CellType } from './cells.ts';
import type { Design } from './design.ts';
import { rotate, turn, type Dir, type Vec } from './geometry.ts';
import type { Params } from './params.ts';
import { Rng } from './rng.ts';
import { createStats, type MatchStats } from './stats.ts';

export type Team = 0 | 1;

/** 体の細胞。x・y・dir は個体の中心から見た値で、世界での位置は worldCell で求める。 */
export interface BodyCell extends Vec {
  type: CellType;
  dir: Dir;
  /** 捕食細胞が最後に食べたステップ。1ステップに1回までの判定と、消化時間に使う。 */
  ateAt?: number;
  /** 防御細胞が受けた攻撃の回数。guardHits に届くと壊れる。回復はしない。 */
  struck?: number;
}

export interface Organism {
  id: number;
  team: Team;
  x: number;
  y: number;
  rot: Dir;
  /** 現存する細胞（損傷で減る） */
  cells: BodyCell[];
  energy: number;
  bornAt: number;
  /** 質量・推進力方式でたまった移動の進み（常に0以上1未満） */
  progress: number;
}

export interface World {
  readonly size: number;
  readonly params: Readonly<Params>;
  /** チームごとの元の設計（中心を原点にそろえたもの）。子は必ずこれから作る。 */
  readonly blueprints: readonly [readonly BodyCell[], readonly BodyCell[]];
  readonly rng: Rng;
  /** マスを占める個体のID。0は空き。 */
  readonly occupant: Int32Array;
  /** 餌のあるマスは1。生物の下にある餌は残り、離れるとまた食べられる。 */
  readonly food: Uint8Array;
  foodCount: number;
  /** 1ステップの餌の追加数が小数のときの繰り越し */
  foodCarry: number;
  readonly organisms: Map<number, Organism>;
  nextId: number;
  tick: number;
  readonly stats: MatchStats;
}

export class PlacementError extends Error {}

/** エディタ座標を、設計の中央を原点にした座標へ直す。 */
export function toBlueprint(design: Design): BodyCell[] {
  const xs = design.map((c) => c.x);
  const ys = design.map((c) => c.y);
  const cx = Math.floor((Math.min(...xs) + Math.max(...xs)) / 2);
  const cy = Math.floor((Math.min(...ys) + Math.max(...ys)) / 2);
  return design.map((c) => ({ x: c.x - cx, y: c.y - cy, type: c.type, dir: c.dir }));
}

export function createEmptyWorld(designs: readonly [Design, Design], params: Params, seed: number): World {
  const size = params.worldSize;
  return {
    size,
    params: { ...params },
    blueprints: [toBlueprint(designs[0]), toBlueprint(designs[1])],
    rng: new Rng(seed),
    occupant: new Int32Array(size * size),
    food: new Uint8Array(size * size),
    foodCount: 0,
    foodCarry: 0,
    organisms: new Map(),
    nextId: 1,
    tick: 0,
    stats: createStats(),
  };
}

export const inside = (w: World, x: number, y: number) => x >= 0 && y >= 0 && x < w.size && y < w.size;
export const indexOf = (w: World, x: number, y: number) => y * w.size + x;

export function worldCell(o: Pick<Organism, 'x' | 'y' | 'rot'>, c: BodyCell): BodyCell {
  const p = rotate(c.x, c.y, o.rot);
  return { x: o.x + p.x, y: o.y + p.y, type: c.type, dir: turn(c.dir, o.rot) };
}

/** 壁と、自分以外の生物に重ならないか。餌は通れる。 */
export function fits(w: World, cells: readonly BodyCell[], x: number, y: number, rot: Dir, selfId = 0): boolean {
  return cells.every((c) => {
    const p = rotate(c.x, c.y, rot);
    const px = x + p.x;
    const py = y + p.y;
    if (!inside(w, px, py)) return false;
    const other = w.occupant[indexOf(w, px, py)];
    return other === 0 || other === selfId;
  });
}

export function capacity(w: World, o: Organism): number {
  return o.cells.length * w.params.capacityPerCell;
}

export function setEnergy(w: World, o: Organism, value: number): void {
  o.energy = Math.min(value, capacity(w, o));
}

function paint(w: World, o: Organism, value: number): void {
  for (const c of o.cells) {
    const p = worldCell(o, c);
    w.occupant[indexOf(w, p.x, p.y)] = value;
  }
}

/** 位置・向き・細胞を変えるときは必ずここを通し、占有マスとのずれを防ぐ。 */
export function reshape(w: World, o: Organism, change: Partial<Pick<Organism, 'x' | 'y' | 'rot' | 'cells'>>): void {
  paint(w, o, 0);
  Object.assign(o, change);
  paint(w, o, o.id);
}

export function addOrganism(w: World, team: Team, x: number, y: number, rot: Dir, energy: number): Organism {
  const o: Organism = {
    id: w.nextId++,
    team,
    x,
    y,
    rot,
    cells: w.blueprints[team].map((c) => ({ ...c })),
    energy: 0,
    bornAt: w.tick,
    progress: 0,
  };
  setEnergy(w, o, energy);
  w.organisms.set(o.id, o);
  paint(w, o, o.id);
  return o;
}

export function removeOrganism(w: World, o: Organism, cause: 'starved' | 'eaten'): void {
  paint(w, o, 0);
  w.organisms.delete(o.id);
  w.stats.teams[o.team][cause]++;
  if (cause === 'starved' && o.cells.length < w.blueprints[o.team].length) w.stats.teams[o.team].starvedHurt++;
}

/** 段階の開始時点のIDをシャッフルして順に処理する。途中で死んだ個体は飛ばす。 */
export function forEachShuffled(w: World, visit: (o: Organism) => void): void {
  for (const id of w.rng.shuffle([...w.organisms.keys()])) {
    const o = w.organisms.get(id);
    if (o) visit(o);
  }
}
