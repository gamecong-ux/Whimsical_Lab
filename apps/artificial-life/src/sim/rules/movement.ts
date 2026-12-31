import { thrustOf } from '../design.ts';
import type { CellType } from '../cells.ts';
import { rotate, turn, type Dir } from '../geometry.ts';
import type { Params } from '../params.ts';
import { feedOnTheWay } from './predation.ts';
import { fits, forEachShuffled, reshape, type Organism, type World } from '../world.ts';

/** 優勢な軸の合力。反対向きの推進力は打ち消し合う。 */
export function thrustPower(cells: readonly { type: CellType; dir: Dir }[]): number {
  const push = thrustOf(cells);
  return Math.max(Math.abs(push.x), Math.abs(push.y));
}

/** 障害物がないときの速さ（マス／ステップ）。1が100%。固定速度方式では、進めるなら常に1。 */
export function theoreticalSpeed(
  cells: readonly { type: CellType; dir: Dir }[], params: Readonly<Params>,
): number {
  const power = thrustPower(cells);
  if (power === 0) return 0;
  if (!params.massMovement) return 1;
  const speed = (params.thrustFactor * power) / cells.length;
  return params.unlimitedSpeed ? speed : Math.min(1, speed);
}

/** 1マス進むのに使うエネルギー。大きい体ほど多い。 */
export function moveCostOf(cells: readonly unknown[], params: Readonly<Params>): number {
  return cells.length * params.moveCostPerCell;
}

/** 0.1を10回足しても1に届かない、といった小数の誤差を吸収する */
const ROUNDING = 1e-9;

/** 1ステップの中での、1個体の移動の進み具合。 */
interface Run {
  id: number;
  /** 前のステップから繰り越した進み */
  carry: number;
  /** このステップで試みた回数（進めなかった分も数える） */
  used: number;
  /** ぶつかって回ったか */
  bumped: boolean;
}

/**
 * 移動：確率で90度回り、推進力の強い軸へ1マスずつ進む。ふさがれていたら進まずに回る。
 * 質量・推進力方式では、速さのぶんだけ進みをため、1たまるごとに移動を1回試みる。
 * 速さが1を超えるときは、全員が1マスずつ試す「周」に分け、周ごとに順番を選び直す。
 * 移動コストは、実際に進んだマスのぶんだけ払う。足りなければ息切れして、そのステップはもう進まない。
 * 自発的な回転と、ぶつかったときの回転は、何マス進む個体でも1ステップに1回まで。
 */
export function movement(w: World): void {
  let running: Run[] = [];
  forEachShuffled(w, (o) => {
    w.stats.teams[o.team].lifeSteps++;
    if (w.rng.chance(w.params.turnChance)) tryTurn(w, o);
    const run: Run = { id: o.id, carry: o.progress, used: 0, bumped: false };
    if (advance(w, o, run)) running.push(run);
  });
  while (running.length) {
    running = w.rng.shuffle(running).filter((run) => {
      const o = w.organisms.get(run.id);
      return o !== undefined && advance(w, o, run);
    });
  }
}

/** 移動を1回だけ試みる。まだ続きがあれば true。速さは毎回、いま残っている体から求める。 */
function advance(w: World, o: Organism, run: Run): boolean {
  const speed = theoreticalSpeed(o.cells, w.params);
  if (speed === 0) {
    o.progress = 0;
    return false;
  }
  if (w.params.massMovement) {
    const left = run.carry + speed - run.used;
    if (left < 1 - ROUNDING) {
      o.progress = Math.max(0, left);
      return false;
    }
    // 進めても進めなくても1を使う。ふさがれている間にたまり続けることはない
    run.used++;
    o.progress = Math.max(0, left - 1);
  }
  const cost = moveCostOf(o.cells, w.params);
  if (cost > 0 && o.energy <= cost) {
    o.progress = 0;
    return false;
  }
  const push = thrustOf(o.cells);
  const dir = rotate(push.x, push.y, o.rot);
  const ax = Math.abs(dir.x);
  const ay = Math.abs(dir.y);
  // 斜め45度の合力は、縦横どちらかを乱数で選ぶ
  const horizontal = ax === ay ? w.rng.chance(0.5) : ax > ay;
  const x = o.x + (horizontal ? Math.sign(dir.x) : 0);
  const y = o.y + (horizontal ? 0 : Math.sign(dir.y));
  if (fits(w, o.cells, x, y, o.rot, o.id)) {
    reshape(w, o, { x, y });
    o.energy -= cost;
    w.stats.teams[o.team].moves++;
    if (w.params.feedWhileMoving) feedOnTheWay(w, o);
  } else if (!run.bumped) {
    run.bumped = true;
    tryTurn(w, o);
  }
  return o.progress >= 1 - ROUNDING;
}

/** 左右どちらかを乱数で選んで回る。その向きに回れなければ反対側を試す。 */
function tryTurn(w: World, o: Organism): void {
  const first = w.rng.chance(0.5) ? 1 : -1;
  for (const quarter of [first, -first]) {
    const rot = turn(o.rot, quarter);
    if (fits(w, o.cells, o.x, o.y, rot, o.id)) {
      reshape(w, o, { rot });
      return;
    }
  }
}
