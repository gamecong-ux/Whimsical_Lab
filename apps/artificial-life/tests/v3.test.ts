import { describe, expect, it } from 'vitest';
import { checkDesign, sanitizeDesign, type Design } from '../src/sim/design.ts';
import { createMatch, isFinished, runMatch, step } from '../src/sim/match.ts';
import { findPreset } from '../src/sim/presets.ts';
import { movement, theoreticalSpeed } from '../src/sim/rules/movement.ts';
import { biteOff, predation } from '../src/sim/rules/predation.ts';
import { reproduction } from '../src/sim/rules/reproduction.ts';
import { FOUND_SAMPLES, SAMPLES } from '../src/sim/samples.ts';
import { addOrganism, indexOf, worldCell } from '../src/sim/world.ts';
import { arena, d, putFood } from './helpers.ts';

const FAST = { massMovement: 1, thrustFactor: 4, unlimitedSpeed: 1 };

describe('変更C：速さの上限なし', () => {
  it('100%を超え、上限ありに戻すと1で止まる', () => {
    const rules = findPreset('v3')!.params;
    const speed = (design: Design, unlimitedSpeed = 1) => theoreticalSpeed(design, { ...rules, unlimitedSpeed });
    expect(speed(d('v^ v^ m^ g^'))).toBe(2);
    expect(speed(d('v^ m^ m^ m^ m^'))).toBeCloseTo(0.8);
    expect(speed(d('v^ v^ v^ v^'))).toBe(4);
    expect(speed(d('v^ v^ m^ g^'), 0)).toBe(1);
  });

  it('端数を繰り越し、進んだ合計が理論速度に一致する', () => {
    for (const [design, expected] of [[d('v^ v^ v^ m^ m^'), 2.4], [d('v^ v^ m^'), 8 / 3], [d('v^ m^ m^'), 4 / 3]] as const) {
      const w = arena(design, undefined, { ...FAST, worldSize: 160 });
      const o = addOrganism(w, 0, 80, 158, 0, 1);
      for (let i = 1; i <= 40; i++) {
        movement(w);
        expect(158 - o.y).toBe(Math.floor(expected * i + 1e-6));
        expect(o.progress).toBeGreaterThanOrEqual(0);
        expect(o.progress).toBeLessThan(1);
      }
    }
  });

  it('壁も生物もすり抜けず、ふさがれた分をため込まない', () => {
    const w = arena(d('v^'), d('g^'), FAST); // 速さ4
    const o = addOrganism(w, 0, 5, 6, 0, 1);
    addOrganism(w, 1, 5, 3, 0, 1);
    movement(w);
    expect(o.rot).not.toBe(0); // 2マス進んでぶつかり、回った向きへ残りの1マスを進む
    expect(o.y).toBe(4);
    expect(Math.abs(o.x - 5)).toBe(1);
    expect(o.progress).toBe(0);
  });

  it('何度ぶつかっても、回るのは1ステップに1回', () => {
    const w = arena(d('v^'), d('g^'), FAST);
    const o = addOrganism(w, 0, 0, 0, 0, 1);
    addOrganism(w, 1, 1, 0, 0, 1);
    addOrganism(w, 1, 0, 1, 0, 1);
    movement(w);
    expect([o.x, o.y]).toEqual([0, 0]);
    expect([1, 3]).toContain(o.rot);
  });

  it('運動細胞を失うと、残った体で速さを求め直す', () => {
    const w = arena(d('v^', 'm^'), d('v> m^'), FAST);
    const prey = addOrganism(w, 1, 8, 8, 0, 5);
    expect(theoreticalSpeed(prey.cells, w.params)).toBe(2);
    biteOff(w, prey, worldCell(prey, prey.cells[0]).x, 8);
    const x = prey.x;
    movement(w);
    expect(prey.x).toBe(x);
    expect(prey.progress).toBe(0);
  });

  it('通り道の餌を途中で食べる。1ステップに1回まで。「移動の前だけ」では食べない', () => {
    for (const feedWhileMoving of [0, 1]) {
      const w = arena(d('m^', 'v^', 'v^'), undefined, { ...FAST, feedWhileMoving }); // 速さ8/3
      const o = addOrganism(w, 0, 8, 12, 0, 1);
      putFood(w, 8, 9);
      putFood(w, 8, 8);
      w.tick = 1;
      predation(w);
      movement(w);
      expect(w.stats.teams[0].foodEaten).toBe(feedWhileMoving);
      expect(o.y).toBe(10);
    }
  });

  it('移動の前に食べた捕食細胞は、途中では食べない', () => {
    const w = arena(d('m^', 'v^', 'v^'), undefined, { ...FAST, feedWhileMoving: 1 });
    addOrganism(w, 0, 8, 12, 0, 1);
    for (const y of [10, 9, 8]) putFood(w, 8, y);
    w.tick = 1;
    predation(w);
    movement(w);
    expect(w.stats.teams[0].foodEaten).toBe(1);
  });
});

describe('変更D：捕食の向きなし', () => {
  const rules = { omniMouth: 1 };
  it('上下左右のどこからでも食べ、斜めは食べない', () => {
    for (const [x, y, eaten] of [[8, 7, 1], [9, 8, 1], [8, 9, 1], [7, 8, 1], [7, 7, 0], [9, 9, 0]]) {
      const w = arena(d('m^'), undefined, rules);
      addOrganism(w, 0, 8, 8, 0, 1);
      putFood(w, x, y);
      predation(w);
      expect(w.stats.teams[0].foodEaten).toBe(eaten);
    }
  });

  it('候補が複数でも食べるのは1つ。餌も敵も選ばれる', () => {
    let food = 0;
    for (let seed = 0; seed < 60; seed++) {
      const w = arena(d('m^'), d('g^'), rules);
      for (let i = 0; i < seed; i++) w.rng.next();
      addOrganism(w, 0, 8, 8, 0, 1);
      addOrganism(w, 1, 9, 8, 0, 1);
      putFood(w, 8, 7);
      putFood(w, 7, 8);
      predation(w);
      const s = w.stats.teams[0];
      expect(s.foodEaten + s.cellsEaten).toBe(1);
      food += s.foodEaten;
    }
    expect(food).toBeGreaterThan(20);
    expect(food).toBeLessThan(58);
  });

  it('自分と味方は食べず、向きありのルールでは矢印の先だけを食べる', () => {
    const w = arena(d('m^ g^'), undefined, rules);
    addOrganism(w, 0, 8, 8, 0, 1);
    addOrganism(w, 0, 8, 7, 0, 1);
    predation(w);
    expect(w.stats.teams[0].cellsEaten).toBe(0);
    const old = arena(d('m^'));
    addOrganism(old, 0, 8, 8, 0, 1);
    putFood(old, 9, 8);
    predation(old);
    expect(old.stats.teams[0].foodEaten).toBe(0);
  });

  it('体に囲まれた捕食細胞だけを警告する', () => {
    const cross = d('.. v^ ..', 'v^ m^ v^', '.. g^ ..');
    expect(checkDesign(cross, rules).warnings.join()).toContain('囲まれて');
    const facingSelf = d('v^', 'm^', 'gv');
    expect(checkDesign(facingSelf).warnings.join()).toContain('自分の体を向いた');
    expect(checkDesign(facingSelf, rules).warnings).toEqual([]);
  });
});

describe('変更E：生殖の向きなし', () => {
  const rules = { omniGonad: 1, childEnergyPerCell: 1, birthCostPerCell: 0 };
  it('空いている側ならどこへでも産み、方向が偏らない', () => {
    const sides = new Map<string, number>();
    const w = arena(d('g^'), undefined, rules);
    for (let i = 0; i < 400; i++) {
      w.organisms.clear();
      w.occupant.fill(0);
      addOrganism(w, 0, 8, 8, 0, 5);
      reproduction(w);
      const child = [...w.organisms.values()][1];
      const key = `${child.x - 8},${child.y - 8}`;
      sides.set(key, (sides.get(key) ?? 0) + 1);
    }
    expect([...sides.keys()].sort()).toEqual(['-1,0', '0,-1', '0,1', '1,0']);
    for (const n of sides.values()) expect(n).toBeGreaterThan(65);
  });

  it('1方向だけ空いていればそこへ産む。全身が収まらなければ産まず、費用も払わない', () => {
    const w = arena(d('g^'), d('v^'), rules);
    const o = addOrganism(w, 0, 8, 8, 0, 5);
    for (const [x, y] of [[8, 7], [9, 8], [7, 8]]) addOrganism(w, 1, x, y, 0, 1);
    reproduction(w);
    expect([...w.organisms.values()].at(-1)).toMatchObject({ team: 0, x: 8, y: 9 });
    o.energy = 5;
    const before = w.organisms.size;
    addOrganism(w, 1, 8, 10, 0, 1); // 子どもの下をふさぎ、親は四方が埋まっている
    const energy = o.energy;
    w.organisms.forEach((v) => { if (v !== o) v.energy = 0.1; });
    reproduction(w);
    expect(w.organisms.size).toBe(before + 1);
    expect(o.energy).toBe(energy);
    expect(w.stats.teams[0].birthsBlocked).toBe(1);
  });

  it('体に囲まれた生殖細胞は産めず、向きだけがふさがる形は産める', () => {
    expect(checkDesign(d('.. v^ ..', 'm^ g^ m^', '.. m^ ..'), rules).warnings.join()).toContain('ふさがり');
    const blockedFront = d('m^', 'v^', 'g^');
    expect(checkDesign(blockedFront).warnings.join()).toContain('ふさがり');
    expect(checkDesign(blockedFront, rules).warnings).toEqual([]);
  });
});

describe('向きのない細胞の扱い', () => {
  it('捕食・生殖の向きを変えても、Ver.3の試合結果は変わらない', () => {
    const run = (turnBy: number) => {
      const spin = (design: Design) => design.map((c) =>
        c.type === 'motor' ? c : { ...c, dir: ((c.dir + turnBy) % 4) as 0 | 1 | 2 | 3 });
      const w = runMatch({
        designs: [spin(SAMPLES[0].cells), spin(FOUND_SAMPLES[0].cells)],
        params: { ...findPreset('v3')!.params, maxSteps: 300 }, seed: 5,
      });
      return JSON.stringify([w.tick, [...w.food], w.stats, [...w.organisms.values()].map((o) => [o.x, o.y, o.energy])]);
    };
    expect(run(1)).toBe(run(0));
    expect(run(2)).toBe(run(0));
  });

  it('保存データに向きがなければ、捕食は上・生殖は下で補う。運動細胞は補わない', () => {
    expect(sanitizeDesign([{ x: 1, y: 1, type: 'mouth' }, { x: 1, y: 2, type: 'gonad' }]))
      .toEqual([{ x: 1, y: 1, type: 'mouth', dir: 0 }, { x: 1, y: 2, type: 'gonad', dir: 2 }]);
    expect(sanitizeDesign([{ x: 1, y: 1, type: 'motor' }])).toBeNull();
    expect(sanitizeDesign([{ x: 1, y: 1, type: 'mouth', dir: 7 }])).toBeNull();
  });
});

it('Ver.3：捕食の回数は、捕食細胞の数を超えない', () => {
  const w = createMatch({
    designs: [FOUND_SAMPLES[5].cells, FOUND_SAMPLES[4].cells],
    params: { ...findPreset('v3')!.params, maxSteps: 200 }, seed: 3,
  });
  while (!isFinished(w)) {
    const mouths = [0, 0];
    for (const o of w.organisms.values()) mouths[o.team] += o.cells.filter((c) => c.type === 'mouth').length;
    const before = w.stats.teams.map((s) => s.foodEaten + s.cellsEaten);
    step(w);
    w.stats.teams.forEach((s, t) => expect(s.foodEaten + s.cellsEaten - before[t]).toBeLessThanOrEqual(mouths[t]));
    for (const o of w.organisms.values()) for (const c of o.cells) {
      const p = worldCell(o, c);
      expect(w.occupant[indexOf(w, p.x, p.y)]).toBe(o.id);
    }
  }
});
