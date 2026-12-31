import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CellType } from '../src/sim/cells.ts';
import { checkDesign, convertEaters, hasFacing, thrustOf } from '../src/sim/design.ts';
import { createMatch, isFinished, runMatch, step } from '../src/sim/match.ts';
import { DEFAULT_PARAMS, sanitizeParams, type Params } from '../src/sim/params.ts';
import { findPreset } from '../src/sim/presets.ts';
import { reasonsFor } from '../src/sim/review.ts';
import { movement, theoreticalSpeed } from '../src/sim/rules/movement.ts';
import { predation } from '../src/sim/rules/predation.ts';
import { reproduction } from '../src/sim/rules/reproduction.ts';
import { upkeepOf } from '../src/sim/rules/upkeep.ts';
import { G_SAMPLES, parseDesign, SAMPLE_GROUPS } from '../src/sim/samples.ts';
import { createStats } from '../src/sim/stats.ts';
import { addOrganism, createEmptyWorld, indexOf, PlacementError, type Organism, type World } from '../src/sim/world.ts';
import { loadSettings, saveSettings } from '../src/ui/storage.ts';
import { d, putFood } from './helpers.ts';

/** 実験のルールで、自発的な回転と餌の追加を止めた小さな世界を作る。 */
function world(rule: string, a = d('e^', 'g^'), b = a, params: Partial<Params> = {}): World {
  return createEmptyWorld([a, b], { ...findPreset(rule)!.params, worldSize: 16, turnChance: 0, foodPerStep: 0, ...params }, 1);
}
/** 時刻を1つ進めて捕食だけを行う。 */
const bite = (w: World) => { w.tick++; predation(w); };
const types = (o: Organism) => o.cells.map((c) => c.type).sort();

describe('採餌と捕食の分離（H）', () => {
  it('採餌細胞は餌だけを食べ、となりの敵には何もしない', () => {
    const w = world('h', d('e^'), d('g^'));
    const o = addOrganism(w, 0, 8, 8, 0, 1);
    const foe = addOrganism(w, 1, 9, 8, 0, 1);
    bite(w);
    expect(foe.cells.length).toBe(1);
    expect(w.stats.teams[0].attacks).toBe(0);
    putFood(w, 8, 7);
    bite(w);
    expect(w.stats.teams[0].foodEaten).toBe(1);
    expect(o.energy).toBe(5); // 容量5。あふれた分は捨てる
    expect(w.stats.teams[0].foodGain).toBe(4);
  });

  it('捕食細胞は敵だけを食べ、となりの餌には何もしない', () => {
    const w = world('h', d('k^'), d('g^', 'g^'));
    const o = addOrganism(w, 0, 8, 8, 0, 1);
    putFood(w, 8, 7);
    bite(w);
    expect(w.foodCount).toBe(1);
    addOrganism(w, 1, 9, 8, 0, 1);
    bite(w);
    expect(w.stats.teams[0]).toMatchObject({ foodEaten: 0, cellsEaten: 1, attacks: 1, preyGain: 2 });
    expect(o.energy).toBe(3);
  });

  it('同じチームと、斜めや2マス先は対象にしない', () => {
    const w = world('h', d('k^'), d('g^'));
    addOrganism(w, 0, 8, 8, 0, 1);
    addOrganism(w, 0, 8, 7, 0, 1);
    addOrganism(w, 1, 9, 9, 0, 1);
    addOrganism(w, 1, 10, 8, 0, 1);
    bite(w);
    expect(w.organisms.size).toBe(4);
    expect(w.stats.teams[0].attacks).toBe(0);

    const v = world('h', d('e^'));
    addOrganism(v, 0, 8, 8, 0, 1);
    putFood(v, 9, 9);
    putFood(v, 8, 6);
    bite(v);
    expect(v.foodCount).toBe(2);
  });

  it('どちらも、食べた次の1ステップを休む。四方の向きは区別しない', () => {
    for (const [cell, kind] of [['e^', 'foodEaten'], ['k^', 'cellsEaten']] as const) {
      const w = world('h', d(cell), d('g^'));
      addOrganism(w, 0, 8, 8, 0, 1);
      const eaten: number[] = [];
      for (let i = 0; i < 5; i++) {
        const [x, y] = [[8, 7], [9, 8], [8, 9], [7, 8]][i % 4];
        if (kind === 'foodEaten') { if (!w.food[indexOf(w, x, y)]) putFood(w, x, y); } else if (!w.occupant[indexOf(w, x, y)]) addOrganism(w, 1, x, y, 0, 1);
        const before = w.stats.teams[0][kind];
        bite(w);
        if (w.stats.teams[0][kind] > before) eaten.push(w.tick);
      }
      expect(eaten).toEqual([1, 3, 5]);
    }
  });

  it('維持コストの倍率は別々に変えられる。初めは従来の口と同じ', () => {
    const v4 = findPreset('v4')!.params;
    expect(upkeepOf(d('e^'), v4)).toBe(upkeepOf(d('m^'), v4));
    expect(upkeepOf(d('k^'), v4)).toBe(upkeepOf(d('m^'), v4));
    expect(upkeepOf(d('e^ k^ d^'), { ...v4, grazeUpkeepFactor: 1, fangUpkeepFactor: 3, guardUpkeepFactor: 2 })).toBeCloseTo(0.02 * 6);
  });

  it('全部を採餌にした型と、相手のいない従来の口は同じ動きをする', () => {
    // 敵に触れない限り、採餌細胞は従来の口と同じでなければならない
    const run = (rule: string, cells: ReturnType<typeof d>) => {
      const w = world(rule, cells, cells, { worldSize: 32 });
      addOrganism(w, 0, 16, 16, 0, 10);
      for (let i = 0; i < 60; i++) putFood(w, w.rng.int(32), w.rng.int(32));
      for (let i = 0; i < 100; i++) step(w);
      return [w.stats.teams[0].foodEaten, w.foodCount, [...w.organisms.values()].map((o) => [o.x, o.y, o.energy])];
    };
    const old = G_SAMPLES[0].cells;
    expect(run('h', convertEaters(old, 'graze'))).toEqual(run('v4', old));
  });
});

describe('防御細胞（I）', () => {
  it('耐久値の回数だけ攻撃を受けると壊れ、エネルギーは壊したときだけ得る', () => {
    for (const guardHits of [1, 2, 3]) {
      const w = world('i', d('m^'), d('d^'), { guardHits });
      const o = addOrganism(w, 0, 8, 8, 0, 1);
      const foe = addOrganism(w, 1, 9, 8, 0, 1);
      const log: number[] = [];
      while (w.organisms.has(foe.id) && w.tick < 20) { bite(w); log.push(o.energy); }
      // 防がれた攻撃のあとも1ステップ休むので、2ステップに1回しか当たらない
      expect(w.tick).toBe(guardHits * 2 - 1);
      expect(log.slice(0, -1).every((e) => e === 1)).toBe(true);
      expect(o.energy).toBe(3);
      expect(w.stats.teams[0]).toMatchObject({ attacks: guardHits, cellsEaten: 1 });
      expect(w.stats.teams[1]).toMatchObject({ guardStruck: guardHits, guardHeld: guardHits - 1, eaten: 1 });
    }
  });

  it('ほかの細胞は、防御細胞がとなりにあっても1回で失われる', () => {
    const w = world('i', d('m^'), d('g^ d^'));
    addOrganism(w, 0, 7, 8, 0, 1);
    const foe = addOrganism(w, 1, 8, 8, 0, 1);
    bite(w);
    expect(types(foe)).toEqual(['guard']);
  });

  it('壊れて体が分かれたら、大きいほうだけが残る。傷は残った細胞に引き継がれる', () => {
    const w = world('i', d('m^'), d('g^ d^ v^ d^'));
    const foe = addOrganism(w, 1, 8, 8, 0, 5);
    const [g, mid, , far] = foe.cells;
    far.struck = 1;
    addOrganism(w, 0, foe.x + mid.x, 9, 0, 1);
    bite(w);
    expect(foe.cells.length).toBe(4);
    expect(mid.struck).toBe(1);
    w.tick++;
    bite(w);
    expect(foe.cells).not.toContain(g);
    expect(types(foe)).toEqual(['guard', 'motor']);
    expect(foe.cells.find((c) => c.type === 'guard')!.struck).toBe(1);
    expect(w.stats.teams[1].cellsSevered).toBe(1);
  });

  it('子は、傷のない防御細胞で生まれる', () => {
    const w = world('i', d('d^', 'g^'), undefined, { worldSize: 24 });
    const parent = addOrganism(w, 0, 12, 12, 0, 10);
    parent.cells.find((c) => c.type === 'guard')!.struck = 1;
    reproduction(w);
    const child = [...w.organisms.values()].find((o) => o !== parent)!;
    expect(child.cells.find((c) => c.type === 'guard')!.struck).toBeUndefined();
  });

  it('高速で進む途中でも、同じ口が続けて削ることはない', () => {
    // 200%で動く口が、横に長い敵の防御の列に沿って進む
    const w = world('i', d('m^', 'v^'), d('d^', 'd^', 'd^', 'd^', 'd^'));
    addOrganism(w, 0, 8, 12, 0, 10);
    addOrganism(w, 1, 9, 9, 0, 10);
    w.tick++;
    movement(w);
    expect(w.stats.teams[0].moves).toBe(2);
    expect(w.stats.teams[0].attacks).toBe(1);
    w.tick++;
    movement(w);
    expect(w.stats.teams[0].attacks).toBe(1);
  });

  it('重さ・維持コスト・繁殖費に入り、推進力は持たない', () => {
    const p = findPreset('i')!.params;
    expect(theoreticalSpeed(d('m^', 'v^', 'gv', 'd^'), p)).toBe(1);
    expect(upkeepOf(d('d^'), p)).toBe(upkeepOf(d('g^'), p));
    expect(thrustOf(d('d^ d^'))).toEqual({ x: 0, y: 0 });
  });
});

describe('H+I の試合', () => {
  const a = d('e^ .. e^', 'v^ v^ d^', '.. g^ ..');
  const b = d('k^ .. e^', 'v^ v^ k^', '.. g^ ..');
  const setup = { designs: [a, b] as const, params: { ...findPreset('hi')!.params, maxSteps: 400 }, seed: 5 };

  it('同じシードと設定なら、途中で区切って進めても同じ結果になる', () => {
    const snap = (w: World) => JSON.stringify([w.tick, [...w.organisms.values()], [...w.food], w.stats]);
    const w = createMatch(setup);
    while (!isFinished(w)) for (let i = 0; i < 7; i++) step(w);
    expect(snap(w)).toBe(snap(runMatch(setup)));
  });

  it('占有・食べる回数の上限・耐久値が、いつも正しい', () => {
    const w = createMatch(setup);
    const eats = () => w.stats.teams.map((t) => t.foodEaten + t.attacks);
    let held = 0;
    while (!isFinished(w)) {
      // 繁殖は捕食と移動のあとなので、ステップの始めにいた口だけが食べられる
      const mouths = [0, 0];
      for (const o of w.organisms.values()) mouths[o.team] += o.cells.filter((c) => c.type === 'graze' || c.type === 'fang').length;
      const before = eats();
      step(w);
      eats().forEach((n, t) => expect(n - before[t]).toBeLessThanOrEqual(mouths[t]));
      const taken = [...w.occupant].filter(Boolean).length;
      let cells = 0;
      for (const o of w.organisms.values()) {
        cells += o.cells.length;
        for (const c of o.cells) {
          if (c.type === 'guard') expect(c.struck ?? 0).toBeLessThan(2);
          else expect(c.struck).toBeUndefined();
        }
      }
      expect(cells).toBe(taken);
      held = w.stats.teams[0].guardHeld;
    }
    expect(held).toBeGreaterThan(0);
    // 食べた記録と攻撃の記録のつじつま
    expect(w.stats.teams[1].attacks).toBe(w.stats.teams[1].cellsEaten + w.stats.teams[0].guardHeld);
  });
});

describe('使える細胞と、設計の置きかえ', () => {
  it('ルールに合わない細胞があると、投入を止める', () => {
    const p = (id: string) => findPreset(id)!.params;
    const old = d('m^', 'v^', 'gv');
    const split = d('e^', 'v^', 'gv');
    const armored = d('m^ d^', 'v^ ..', 'gv ..');
    expect(checkDesign(old, p('v4')).errors).toEqual([]);
    expect(checkDesign(old, p('h')).errors[0]).toContain('口（兼用）1');
    expect(checkDesign(split, p('h')).errors).toEqual([]);
    for (const id of ['v1', 'v2', 'v3', 'v4', 'i']) expect(checkDesign(split, p(id)).errors[0]).toContain('採餌1');
    for (const id of ['v1', 'v2', 'v3', 'v4', 'h']) expect(checkDesign(armored, p(id)).errors[0]).toContain('防御1');
    expect(checkDesign(armored, p('i')).errors).toEqual([]);
    expect(() => createMatch({ designs: [old, split], params: { ...p('h') }, seed: 1 })).toThrow(PlacementError);
  });

  it('置きかえは写しを作り、形も元の設計も変えない', () => {
    const old = G_SAMPLES[0].cells;
    const before = JSON.stringify(old);
    const count = (to: Parameters<typeof convertEaters>[1], type: CellType) => convertEaters(old, to).filter((c) => c.type === type).length;
    expect([count('graze', 'graze'), count('fang', 'fang'), count('mix', 'graze'), count('mix', 'fang')]).toEqual([3, 3, 2, 1]);
    expect(convertEaters(old, 'mix').map(({ x, y }) => [x, y])).toEqual(old.map(({ x, y }) => [x, y]));
    expect(convertEaters(convertEaters(old, 'mix'), 'mouth').map((c) => c.type)).toEqual(old.map((c) => c.type));
    expect(JSON.stringify(old)).toBe(before);
  });

  it('向きがあるのは運動細胞だけ', () => {
    const p = findPreset('hi')!.params;
    expect((['graze', 'fang', 'guard', 'gonad', 'motor'] as const).filter((t) => hasFacing(t, p))).toEqual(['motor']);
    // 従来の口に向きがある設定でも、分けた細胞には向きがない
    expect(hasFacing('graze', DEFAULT_PARAMS)).toBe(false);
  });

  it('捕食細胞だけの設計には、餌を食べられないと知らせる', () => {
    const p = findPreset('h')!.params;
    expect(checkDesign(d('k^', 'v^', 'gv'), p).warnings.join()).toContain('採餌細胞がない');
    expect(checkDesign(d('e^', 'v^', 'gv'), p).warnings).toEqual([]);
    const side = { design: d('k^', 'v^', 'gv'), stats: createStats().teams[0] };
    expect(reasonsFor(side, side, p)[0].id).toBe('noGraze');
  });

  it('どのサンプルも、使えるルールが1つはある。識別子は重ならない', () => {
    const all = SAMPLE_GROUPS.flatMap((g) => g.samples);
    expect(new Set(all.map((s) => s.id)).size).toBe(all.length);
    for (const s of all) expect(['v4', 'h', 'i', 'hi'].some((id) => !checkDesign(s.cells, findPreset(id)!.params).errors.length)).toBe(true);
  });
});

describe('保存と復元', () => {
  afterEach(() => vi.unstubAllGlobals());
  const store = (initial: object) => {
    let text = JSON.stringify(initial);
    vi.stubGlobal('localStorage', { getItem: () => text, setItem: (_: string, v: string) => { text = v; } });
    return () => JSON.parse(text);
  };

  it('新しい細胞・控え・選んだルールを、保存して読み直せる', () => {
    const read = store({});
    const s = loadSettings();
    expect(s.kept).toEqual([]);
    s.designs[0] = parseDesign(['e^ k^', 'v^ d^', 'g^ ..']);
    s.kept.push({ name: '控え1', cells: parseDesign(['m^', 'v^', 'g^']) });
    s.rule = 'hi';
    s.params = { ...findPreset('hi')!.params };
    saveSettings(s);
    expect(loadSettings()).toEqual(s);
    expect(read().kept.length).toBe(1);
  });

  it('以前の保存データは、設計もルールもそのまま読める', () => {
    const old = { designs: [parseDesign(['m^', 'v^', 'g>']), parseDesign(['m<', 'v^', 'gv'])], rule: 'g', seed: 7,
      params: Object.fromEntries(Object.entries(findPreset('g')!.params).filter(([k]) => !/^(splitMouth|guardHits|graze|fang|guardUp)/.test(k))) };
    store(old);
    expect(loadSettings()).toEqual({ ...old, params: findPreset('g')!.params, kept: [], shelf: {} });
  });

  it('壊れた控えは読み飛ばす', () => {
    store({ kept: [1, { name: 'x' }, { name: 'y', cells: [{ x: 1, y: 1, type: 'nazo', dir: 0 }] }, { name: 'z', cells: [] }] });
    expect(loadSettings().kept).toEqual([{ name: 'z', cells: [] }]);
    expect(sanitizeParams({ guardHits: 2.4, splitMouth: 9 })).toMatchObject({ guardHits: 2, splitMouth: 1 });
  });
});
