import { describe, expect, it } from 'vitest';
import { movement } from '../src/sim/rules/movement.ts';
import { biteOff, isReady, predation } from '../src/sim/rules/predation.ts';
import { addOrganism, worldCell, type World } from '../src/sim/world.ts';
import { arena, d, putFood } from './helpers.ts';

/** 口の前に毎ステップ餌を置き、食べたステップを記録する。 */
function meals(digestSteps: number, steps: number): number[] {
  const w = arena(d('m^', 'g^'), undefined, { digestSteps });
  const o = addOrganism(w, 0, 8, 8, 0, 1);
  const head = worldCell(o, o.cells.find((c) => c.type === 'mouth')!);
  const eaten: number[] = [];
  for (w.tick = 1; w.tick <= steps; w.tick++) {
    front(w, head.x, head.y - 1);
    const before = w.stats.teams[0].foodEaten;
    predation(w);
    if (w.stats.teams[0].foodEaten > before) eaten.push(w.tick);
  }
  return eaten;
}
const front = (w: World, x: number, y: number) => { if (!w.food[y * w.size + x]) putFood(w, x, y); };

describe('消化時間', () => {
  it('食べたあと、決めたステップ数だけ休む。0なら毎ステップ食べる', () => {
    expect(meals(0, 4)).toEqual([1, 2, 3, 4]);
    expect(meals(3, 10)).toEqual([1, 5, 9]);
  });

  it('休むのは食べた口だけ。ほかの口は食べられる', () => {
    const w = arena(d('m^ m^', 'g^ g^'), undefined, { digestSteps: 5 });
    const o = addOrganism(w, 0, 8, 8, 0, 1);
    const [a, b] = o.cells.filter((c) => c.type === 'mouth').map((c) => ({ c, p: worldCell(o, c) }));
    w.tick = 1;
    front(w, a.p.x, a.p.y - 1);
    predation(w);
    expect([isReady(w, a.c), isReady(w, b.c)]).toEqual([false, true]);
    w.tick = 2;
    front(w, a.p.x, a.p.y - 1);
    front(w, b.p.x, b.p.y - 1);
    predation(w);
    expect(w.stats.teams[0].foodEaten).toBe(2);
    expect(w.foodCount).toBe(1);
  });

  it('敵をかじっても休み、消化中は敵もかじれない', () => {
    const w = arena(d('m^'), d('g^'), { digestSteps: 2, omniMouth: 1 });
    addOrganism(w, 0, 8, 8, 0, 1);
    addOrganism(w, 1, 8, 7, 0, 3);
    addOrganism(w, 1, 8, 9, 0, 3);
    const count: number[] = [];
    for (w.tick = 1; w.tick <= 4; w.tick++) {
      predation(w);
      count.push(w.stats.teams[0].cellsEaten);
    }
    expect(count).toEqual([1, 1, 1, 2]);
  });

  it('移動の途中でも、消化中の口は食べない', () => {
    const w = arena(d('m^', 'v^', 'v^'), undefined, { massMovement: 1, thrustFactor: 4, unlimitedSpeed: 1, feedWhileMoving: 1, digestSteps: 1 });
    addOrganism(w, 0, 8, 13, 0, 1);
    for (let y = 0; y < 12; y++) putFood(w, 8, y);
    w.tick = 1;
    movement(w);
    expect(w.stats.teams[0].foodEaten).toBe(1);
    w.tick = 2;
    movement(w);
    expect(w.stats.teams[0].foodEaten).toBe(1);
    w.tick = 3;
    movement(w);
    expect(w.stats.teams[0].foodEaten).toBe(2);
  });

  it('体の一部を失っても、残った口の消化は続く', () => {
    const w = arena(d('m^', 'v^', 'g^'), undefined, { digestSteps: 5 });
    const o = addOrganism(w, 0, 8, 8, 0, 1);
    const mouth = o.cells.find((c) => c.type === 'mouth')!;
    const head = worldCell(o, mouth);
    putFood(w, head.x, head.y - 1);
    w.tick = 1;
    predation(w);
    const tail = worldCell(o, o.cells.find((c) => c.type === 'gonad')!);
    biteOff(w, o, tail.x, tail.y);
    expect(isReady(w, o.cells.find((c) => c.type === 'mouth')!)).toBe(false);
  });
});
