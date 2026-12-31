import { describe, expect, it } from 'vitest';
import type { Dir } from '../src/sim/geometry.ts';
import { growFood } from '../src/sim/rules/food.ts';
import { movement } from '../src/sim/rules/movement.ts';
import { biteOff, predation } from '../src/sim/rules/predation.ts';
import { reproduction } from '../src/sim/rules/reproduction.ts';
import { upkeep } from '../src/sim/rules/upkeep.ts';
import { addOrganism, fits, worldCell } from '../src/sim/world.ts';
import { arena, d, putFood } from './helpers.ts';

describe('維持と死亡', () => {
  it('細胞数に応じて減り、0以下で死ぬ', () => {
    const w = arena(d('m^ v^'));
    const o = addOrganism(w, 0, 5, 5, 0, 0.15);
    upkeep(w);
    expect(o.energy).toBeCloseTo(0.05);
    upkeep(w);
    expect(w.organisms.size).toBe(0);
    expect(w.stats.teams[0].starved).toBe(1);
    expect(w.occupant.every((v) => v === 0)).toBe(true);
  });
});

describe('捕食', () => {
  it('どの向きでも正面の餌だけを食べ、容量を超えた分は捨てる', () => {
    const front = [[5, 4], [6, 5], [5, 6], [4, 5]];
    for (const rot of [0, 1, 2, 3] as Dir[]) {
      const w = arena(d('m^'));
      const o = addOrganism(w, 0, 5, 5, rot, 1);
      for (const [x, y] of front) putFood(w, x, y);
      predation(w);
      expect(w.foodCount).toBe(3);
      expect(w.food[front[rot][1] * w.size + front[rot][0]]).toBe(0);
      expect(o.energy).toBe(3);
      o.energy = 4.5;
      putFood(w, front[rot][0], front[rot][1]);
      predation(w);
      expect(o.energy).toBe(5);
    }
  });

  it('敵の1細胞を除去してエネルギーを得る。同じチームは食べない', () => {
    const w = arena(d('m^'), d('v^ v^'));
    const hunter = addOrganism(w, 0, 5, 5, 0, 1);
    const prey = addOrganism(w, 1, 5, 4, 0, 10);
    predation(w);
    expect(hunter.energy).toBe(3);
    expect(prey.cells).toHaveLength(1);
    expect(prey.energy).toBe(5); // 減った容量に合わせて切り詰める

    const same = arena(d('m^'));
    addOrganism(same, 0, 5, 5, 0, 1);
    addOrganism(same, 0, 5, 4, 0, 1);
    predation(same);
    expect(same.organisms.size).toBe(2);
    expect(same.stats.teams[0].cellsEaten).toBe(0);
  });

  it('最後の細胞を食べられると死ぬ', () => {
    const w = arena(d('m^'), d('v^'));
    addOrganism(w, 0, 5, 5, 0, 1);
    addOrganism(w, 1, 5, 4, 0, 1);
    predation(w);
    expect(w.organisms.size).toBe(1);
    expect(w.stats.teams[1].eaten).toBe(1);
  });

  it('捕食細胞がなければ食べない。生物の下の餌も食べられない', () => {
    const w = arena(d('v^'));
    addOrganism(w, 0, 5, 5, 0, 1);
    putFood(w, 5, 4);
    predation(w);
    expect(w.foodCount).toBe(1);

    const covered = arena(d('m^'));
    addOrganism(covered, 0, 5, 5, 0, 1);
    addOrganism(covered, 0, 5, 4, 2, 1);
    covered.food[4 * covered.size + 5] = 1;
    predation(covered);
    expect(covered.food[4 * covered.size + 5]).toBe(1);
  });

  it('分離したら最大のまとまりだけが残る', () => {
    const w = arena(d('v^ v^ v^ v^'));
    const o = addOrganism(w, 0, 5, 5, 0, 1); // x=4..7
    biteOff(w, o, 5, 5);
    expect(o.cells.map((c) => worldCell(o, c).x)).toEqual([6, 7]);
    expect(w.occupant[5 * w.size + 4]).toBe(0);
    expect(w.occupant.filter((v) => v === o.id)).toHaveLength(2);
  });

  it('同じ大きさに割れたら、設計上の座標が小さい側が残る（体の向きによらない）', () => {
    for (const rot of [0, 1, 2, 3] as Dir[]) {
      const w = arena(d('m^ v^ g^'));
      const o = addOrganism(w, 0, 5, 5, rot, 1);
      biteOff(w, o, 5, 5);
      expect(o.cells.map((c) => c.type)).toEqual(['mouth']);
    }
  });
});

describe('移動', () => {
  it('運動細胞の向きへ1マス進む。体が回っていれば進む向きも回る', () => {
    for (const [rot, x, y] of [[0, 5, 4], [1, 6, 5], [2, 5, 6], [3, 4, 5]] as [Dir, number, number][]) {
      const w = arena(d('v^'));
      const o = addOrganism(w, 0, 5, 5, rot, 1);
      movement(w);
      expect([o.x, o.y]).toEqual([x, y]);
    }
  });

  it('運動細胞がない、または打ち消し合うと進まない', () => {
    for (const design of [d('m^ g^'), d('v> v<')]) {
      const w = arena(design, design, { turnChance: 1 });
      const o = addOrganism(w, 0, 5, 5, 0, 1);
      for (let i = 0; i < 20; i++) movement(w);
      expect([o.x, o.y]).toEqual([5, 5]);
    }
  });

  it('強い軸を選び、個数が多くても1マスだけ進む', () => {
    const w = arena(d('v> v> v^'));
    const o = addOrganism(w, 0, 5, 5, 0, 1);
    movement(w);
    expect([o.x, o.y]).toEqual([6, 5]);
  });

  it('壁や生物でふさがれていれば進まずに回る', () => {
    const w = arena(d('v^'), d('m^'));
    const atWall = addOrganism(w, 0, 5, 0, 0, 1);
    const behind = addOrganism(w, 0, 9, 9, 0, 1);
    addOrganism(w, 1, 9, 8, 0, 1);
    movement(w);
    expect([atWall.x, atWall.y]).toEqual([5, 0]);
    expect([behind.x, behind.y]).toEqual([9, 9]);
    expect(atWall.rot).not.toBe(0);
    expect(behind.rot).not.toBe(0);
  });

  it('回る余地がなければ向きも変えない', () => {
    const w = arena(d('v^', 'm^', 'm^'), d('m^'));
    const o = addOrganism(w, 0, 0, 1, 0, 1); // 左が壁
    movement(w);
    expect([o.x, o.y, o.rot]).toEqual([0, 1, 0]);
  });
});

describe('繁殖', () => {
  const shape = d('m^', 'v^', 'gv');

  it('設計・向き・チームを引き継ぎ、親から子の分と生成費用を引く', () => {
    for (const rot of [0, 1, 2, 3] as Dir[]) {
      const w = arena(shape);
      const parent = addOrganism(w, 1, 8, 8, rot, 15);
      reproduction(w);
      expect(w.organisms.size).toBe(2);
      const child = [...w.organisms.values()][1];
      expect(parent.energy).toBeCloseTo(15 - 3 * 2);
      expect(child.energy).toBeCloseTo(4.5);
      expect([child.team, child.rot]).toEqual([1, rot]);
      expect(child.cells).toEqual(w.blueprints[1]);
      expect(w.occupant.filter((v) => v !== 0)).toHaveLength(6);
    }
  });

  it('損傷した親からも、元の設計どおりの子が生まれる', () => {
    const w = arena(shape);
    const parent = addOrganism(w, 0, 8, 8, 0, 15);
    biteOff(w, parent, 8, 7);
    reproduction(w);
    expect([...w.organisms.values()][1].cells).toHaveLength(3);
  });

  it('生殖細胞なし・エネルギー不足・上限到達では産まない', () => {
    const none = arena(d('m^', 'v^'));
    addOrganism(none, 0, 8, 8, 0, 10);
    reproduction(none);
    expect(none.organisms.size).toBe(1);

    const poor = arena(shape);
    addOrganism(poor, 0, 8, 8, 0, 10.4); // 必要量は 15×0.7=10.5
    reproduction(poor);
    expect(poor.organisms.size).toBe(1);

    const costly = arena(shape, shape, { birthThreshold: 0, childEnergyPerCell: 5 });
    addOrganism(costly, 0, 8, 8, 0, 15); // 費用16.5
    reproduction(costly);
    expect(costly.organisms.size).toBe(1);

    const full = arena(shape, shape, { maxPopulation: 1 });
    addOrganism(full, 0, 8, 8, 0, 15);
    reproduction(full);
    expect(full.organisms.size).toBe(1);
  });

  it('正面側に全身が収まらなければ産まず、エネルギーも減らない', () => {
    const w = arena(shape);
    const parent = addOrganism(w, 0, 8, 13, 0, 15); // 下の空きは1マス
    reproduction(w);
    expect(w.organisms.size).toBe(1);
    expect(parent.energy).toBe(15);
  });

  it('生殖細胞が複数でも1ステップに1体。その段階で生まれた子は動かない', () => {
    const w = arena(d('g^', 'gv'), undefined, { childEnergyPerCell: 1, birthThreshold: 0.1, birthCostPerCell: 0 });
    addOrganism(w, 0, 8, 8, 0, 10);
    reproduction(w);
    expect(w.organisms.size).toBe(2);
  });
});

describe('餌', () => {
  it('空きマスにだけ増え、小数は繰り越す', () => {
    const w = arena(d('m^'), undefined, { foodPerStep: 0.5 });
    addOrganism(w, 0, 5, 5, 0, 1);
    growFood(w);
    expect(w.foodCount).toBe(0);
    growFood(w);
    expect(w.foodCount).toBe(1);

    const flood = arena(d('m^'), undefined, { foodPerStep: 200 });
    addOrganism(flood, 0, 5, 5, 0, 1);
    growFood(flood);
    growFood(flood);
    expect(flood.foodCount).toBe(255);
    expect(flood.food[5 * 16 + 5]).toBe(0);
  });

  it('餌の上は通れて、餌はそのまま残る', () => {
    const w = arena(d('v^'));
    const o = addOrganism(w, 0, 5, 5, 0, 1);
    putFood(w, 5, 4);
    expect(fits(w, o.cells, 5, 4, 0, o.id)).toBe(true);
    movement(w);
    movement(w);
    expect(o.y).toBe(3);
    expect(w.foodCount).toBe(1);
  });
});
