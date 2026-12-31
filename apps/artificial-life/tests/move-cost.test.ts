import { describe, expect, it } from 'vitest';
import { createMatch, isFinished, step } from '../src/sim/match.ts';
import { createStats } from '../src/sim/stats.ts';
import { findPreset } from '../src/sim/presets.ts';
import { moveCostOf, movement } from '../src/sim/rules/movement.ts';
import { biteOff } from '../src/sim/rules/predation.ts';
import { reasonsFor } from '../src/sim/review.ts';
import { V3_SAMPLES } from '../src/sim/samples.ts';
import { addOrganism, worldCell } from '../src/sim/world.ts';
import { arena, d, putFood } from './helpers.ts';

const RULES = { massMovement: 1, thrustFactor: 4, unlimitedSpeed: 1, moveCostPerCell: 0.1 };

describe('移動コスト', () => {
  it('進んだマス数 × 細胞数だけ払う', () => {
    const w = arena(d('v^ v^ m^ g^'), undefined, RULES); // 速さ2
    const o = addOrganism(w, 0, 5, 12, 0, 10);
    movement(w);
    expect(o.y).toBe(10);
    expect(o.energy).toBeCloseTo(10 - 2 * 4 * 0.1);
  });

  it('ふさがれて進めなければ払わない', () => {
    const w = arena(d('v^'), d('g^'), RULES);
    const o = addOrganism(w, 0, 0, 0, 0, 3);
    addOrganism(w, 1, 1, 0, 0, 3);
    addOrganism(w, 1, 0, 1, 0, 3);
    movement(w);
    expect([o.x, o.y, o.energy]).toEqual([0, 0, 3]);
  });

  it('足りなければ途中で止まる。残量は0以下にならず、進みもため込まない', () => {
    const w = arena(d('v^ v^ v^ v^'), undefined, RULES); // 速さ4、1マス0.4
    const o = addOrganism(w, 0, 5, 12, 0, 1);
    movement(w);
    expect(o.y).toBe(10);
    expect(o.energy).toBeCloseTo(0.2);
    expect(o.progress).toBe(0);
    movement(w);
    expect(o.y).toBe(10);
  });

  it('途中で食べた分は、残りの移動に使える', () => {
    const w = arena(d('m^', 'v^', 'v^', 'v^'), undefined, { ...RULES, feedWhileMoving: 1, foodEnergy: 4 }); // 速さ3
    const o = addOrganism(w, 0, 5, 10, 0, 0.5);
    const head = worldCell(o, o.cells.find((c) => c.type === 'mouth')!);
    putFood(w, head.x, head.y - 2);
    movement(w);
    expect(o.y).toBe(7);
    expect(o.energy).toBeCloseTo(0.5 + 4 - 3 * 0.4);
  });

  it('細胞を失うと、1マスの費用も下がる', () => {
    const w = arena(d('v^', 'm^'), undefined, RULES);
    const o = addOrganism(w, 0, 5, 5, 0, 5);
    expect(moveCostOf(o.cells, w.params)).toBeCloseTo(0.2);
    const c = worldCell(o, o.cells[1]);
    biteOff(w, o, c.x, c.y);
    expect(moveCostOf(o.cells, w.params)).toBeCloseTo(0.1);
  });

  it('試合を通して、残量がマイナスの個体は現れない', () => {
    const [a, , b] = V3_SAMPLES;
    const w = createMatch({ designs: [a.cells, b.cells], params: { ...findPreset('v3')!.params, moveCostPerCell: 0.05 }, seed: 5 });
    while (!isFinished(w) && w.tick < 300) {
      step(w);
      for (const o of w.organisms.values()) expect(o.energy).toBeGreaterThan(0);
    }
  });

  it('移動の負担で差がついたら、敗因に挙げる。コストが0なら挙げない', () => {
    const s = { ...createStats().teams[0], initial: 6, births: 40, starved: 0, eaten: 0, foodEaten: 100, cellsEaten: 0, moves: 1000, lifeSteps: 1000, birthsBlocked: 0 };
    const x = d('m^', 'v^', 'gv');
    const ids = (moveCostPerCell: number) => reasonsFor({ design: x, stats: { ...s, moves: 2000 } }, { design: x, stats: s },
      { ...findPreset('v3')!.params, moveCostPerCell }).map((r) => r.id);
    expect(ids(0.05)).toEqual(['travel']);
    expect(ids(0)).toEqual(['close']);
  });
});
