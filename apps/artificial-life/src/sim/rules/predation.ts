import { isEater } from '../cells.ts';
import { DIR_VEC, largestComponent } from '../geometry.ts';
import {
  forEachShuffled, indexOf, inside, removeOrganism, reshape, setEnergy, worldCell, type BodyCell, type Organism, type World,
} from '../world.ts';

/** 食べられる状態の口（採餌・捕食細胞を含む）か。食べたあと digestSteps ステップは休む。数えるのは口ごとで、ほかの口には影響しない。 */
export function isReady(w: World, cell: BodyCell): boolean {
  return cell.ateAt === undefined || w.tick - cell.ateAt > w.params.digestSteps;
}

/** 捕食：捕食細胞1個につき、1ステップに1つだけ食べる。この段階は1ステップに1回なので、消化時間がなければ全部の口が食べられる。 */
export function predation(w: World): void {
  const rests = w.params.digestSteps > 0;
  forEachShuffled(w, (o) => {
    for (const cell of o.cells) if (isEater(cell.type) && (!rests || isReady(w, cell))) bite(w, o, cell);
  });
}

/** 移動の途中の捕食。このステップでまだ食べておらず、消化中でもない捕食細胞だけが食べる。 */
export function feedOnTheWay(w: World, o: Organism): void {
  for (const cell of o.cells) if (isEater(cell.type) && isReady(w, cell)) bite(w, o, cell);
}

/** 向きのある口なら正面1マス、それ以外は上下左右から乱数で1つ選んで食べる。生物の下に隠れた餌は食べられない。 */
function bite(w: World, o: Organism, cell: BodyCell): void {
  const mouth = worldCell(o, cell);
  if (cell.type === 'mouth' && !w.params.omniMouth) {
    const x = mouth.x + DIR_VEC[mouth.dir].x;
    const y = mouth.y + DIR_VEC[mouth.dir].y;
    if (edible(w, o, cell, x, y)) eat(w, o, cell, x, y);
    return;
  }
  const targets = DIR_VEC.map((v) => ({ x: mouth.x + v.x, y: mouth.y + v.y })).filter((v) => edible(w, o, cell, v.x, v.y));
  if (targets.length === 0) return;
  const { x, y } = targets[w.rng.int(targets.length)];
  eat(w, o, cell, x, y);
}

/** 敵の細胞か、何も乗っていない餌か。採餌細胞は餌だけ、捕食細胞（分けたもの）は敵だけを食べる。 */
function edible(w: World, o: Organism, cell: BodyCell, x: number, y: number): boolean {
  if (!inside(w, x, y)) return false;
  const at = indexOf(w, x, y);
  const other = w.organisms.get(w.occupant[at]);
  return other ? cell.type !== 'graze' && other.team !== o.team : cell.type !== 'fang' && w.food[at] === 1;
}

function eat(w: World, o: Organism, cell: BodyCell, x: number, y: number): void {
  cell.ateAt = w.tick;
  const at = indexOf(w, x, y);
  const target = w.organisms.get(w.occupant[at]);
  const mine = w.stats.teams[o.team];
  const before = o.energy;
  if (target) {
    mine.attacks++;
    if (!strike(w, target, x, y)) return;
    biteOff(w, target, x, y);
    mine.cellsEaten++;
    setEnergy(w, o, o.energy + w.params.preyEnergy);
    mine.preyGain += o.energy - before;
  } else {
    w.food[at] = 0;
    w.foodCount--;
    mine.foodEaten++;
    setEnergy(w, o, o.energy + w.params.foodEnergy);
    mine.foodGain += o.energy - before;
  }
}

/** 攻撃を1回当てる。壊れるなら true。耐久の残っている防御細胞は、傷がつくだけで壊れない。 */
function strike(w: World, target: Organism, x: number, y: number): boolean {
  const cell = target.cells.find((c) => {
    const p = worldCell(target, c);
    return p.x === x && p.y === y;
  })!;
  if (cell.type !== 'guard') return true;
  const theirs = w.stats.teams[target.team];
  cell.struck = (cell.struck ?? 0) + 1;
  theirs.guardStruck++;
  if (cell.struck >= w.params.guardHits) return true;
  theirs.guardHeld++;
  return false;
}

/** 1細胞を除去し、分離したら最大のまとまりだけを残す。減った容量を超えるエネルギーは捨てる。 */
export function biteOff(w: World, target: Organism, x: number, y: number): void {
  const rest = target.cells.filter((c) => {
    const p = worldCell(target, c);
    return p.x !== x || p.y !== y;
  });
  if (rest.length === 0) {
    removeOrganism(w, target, 'eaten');
    return;
  }
  const kept = largestComponent(rest);
  w.stats.teams[target.team].cellsSevered += rest.length - kept.length;
  reshape(w, target, { cells: kept });
  setEnergy(w, target, target.energy);
}
