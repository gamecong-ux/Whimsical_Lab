import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { runMatch } from '../src/sim/match.ts';
import { findPreset, matchPreset, nearestVersion, ruleName, RULE_PRESETS, VERSIONS } from '../src/sim/presets.ts';
import { F_SAMPLES, FOUND_SAMPLES, G_SAMPLES, SAMPLES, V3_SAMPLES } from '../src/sim/samples.ts';

/**
 * 確定した版の設定と試合結果の記録。過去の版が変わると一致しなくなる。値を書き換えて合わせないこと。
 * 新しい版を確定したら、設定と結果の記録を書き足す。
 */
const SHARED = {
  upkeepPerCell: 0.05, capacityPerCell: 5, foodEnergy: 4, preyEnergy: 2, initialEnergyRatio: 0.6,
  birthThreshold: 0.7, childEnergyPerCell: 1.5, birthCostPerCell: 0.5, turnChance: 0.05,
  initialFood: 600, foodPerStep: 3, initialPerTeam: 6, maxPopulation: 500, maxSteps: 2000, worldSize: 96,
};
const FINAL: Record<string, Record<string, number>> = {
  v1: { ...SHARED, mouthUpkeepFactor: 1, massMovement: 0, thrustFactor: 3 },
  v2: { ...SHARED, mouthUpkeepFactor: 2.5, massMovement: 1, thrustFactor: 4 },
  a: { ...SHARED, mouthUpkeepFactor: 2.5, massMovement: 0, thrustFactor: 3 },
  b: { ...SHARED, mouthUpkeepFactor: 1, massMovement: 1, thrustFactor: 4 },
  v4: {
    ...SHARED, mouthUpkeepFactor: 2.5, massMovement: 1, thrustFactor: 4, upkeepPerCell: 0.02, moveCostPerCell: 0.04, digestSteps: 1,
    unlimitedSpeed: 1, omniMouth: 1, feedWhileMoving: 1, omniGonad: 1,
  },
};
/** 第3回の変更を入れる前のコードで記録した、試合終了時の状態の指紋。Ver.1 の分は legacy.test.ts にある。 */
const BEFORE: Record<string, string> = {
  'a:hunter-sessile': '2e56c1b1682e09f5',
  'a:forager-trio': '3961a178858d7fdd',
  'a:diagonal-twin': '19055c7bb89797bd',
  'a:duo-maw': '215999477da742f4',
  'a:guard-fortress': 'b932215bc2d65b21',
  'a:heavy-sweeper': '11afb52b037eb82e',
  'b:hunter-sessile': 'add1791413a22966',
  'b:forager-trio': 'af0b9999da2eebaf',
  'b:diagonal-twin': '26b16e1369ff0f06',
  'b:duo-maw': 'ab2ff0a83a60390a',
  'b:guard-fortress': '42d5237596469e66',
  'b:heavy-sweeper': 'c4cfec4757b314c6',
  'v2:hunter-sessile': 'fafd99c573533010',
  'v2:fortress-duo': '1a3057ec18879f62',
  'v2:forager-trio': '3961a178858d7fdd',
  'v2:sweeper-guard': '7607e957710c1510',
  'v2:diagonal-twin': '8fca4497fdef627d',
  'v2:sessile-heavy': 'f54e9d13e7ffeeb9',
  'v2:duo-maw': '61561f1f923bf91c',
  'v2:trio-hunter': '70b4675e604d73cc',
  'v2:guard-fortress': '941cfc1592fb9e77',
  'v2:twin-forager': 'b951113bb35c3a04',
  'v2:heavy-sweeper': '680e22d6ea609054',
  'v2:maw-diagonal': '0acc3cfa00d8d79b',
};
/** 採餌・捕食・防御細胞を入れる前のコードで、実験G として記録した指紋。Ver.4 はこれと一致しなければならない。 */
const BEFORE_V4: Record<string, string> = {
  'v4:hunter-sessile': '7346e002a8e37804',
  'v4:forager-trio': 'a0ca9f761ed8bcff',
  'v4:trident-stagger': 'af6d7560d92e049d',
  'v4:scatter-trio': '53fd8fdc16ce6835',
  'v4:comb-heavy': '477ca5f37849f258',
  'v4:dash-abreast': 'e79bea420fbeff71',
  'v4:guard-sprint': '8e2177b9f1cb7fbd',
  'v4:quad-maw': 'c0cfd32000f84021',
};
const DESIGNS = [...SAMPLES, ...FOUND_SAMPLES, ...V3_SAMPLES, ...F_SAMPLES, ...G_SAMPLES];
const LATER = { splitMouth: 0, guardHits: 0, grazeUpkeepFactor: 2.5, fangUpkeepFactor: 2.5, guardUpkeepFactor: 1 };

describe('確定した版', () => {
  it('設定が記録と同じで、あとから増えた設定は当時の動きのまま', () => {
    for (const [id, values] of Object.entries(FINAL)) {
      expect(findPreset(id)!.params).toEqual({
        unlimitedSpeed: 0, omniMouth: 0, feedWhileMoving: 0, omniGonad: 0, moveCostPerCell: 0, digestSteps: 0, ...LATER, ...values,
      });
      expect(findPreset(id)!.status).toBe('final');
    }
  });

  for (const [key, hash, seed] of [
    ...Object.entries(BEFORE).map(([k, v]) => [k, v, 140 + DESIGNS.findIndex((s) => s.id === k.split(/[:-]/)[1])] as const),
    ...Object.entries(BEFORE_V4).flatMap(([k, v], i) => [[k, v, 500 + i], [k.replace('v4:', 'g:'), v, 500 + i]] as const),
  ]) it(`${key} の試合結果が変更前と完全に一致する`, () => {
    const [rule, pair] = key.split(':');
    const i = DESIGNS.findIndex((s) => s.id === pair.split('-')[0]);
    const b = DESIGNS.find((s) => s.id === pair.split('-')[1])!;
    const w = runMatch({
      designs: [DESIGNS[i].cells, b.cells], params: { ...findPreset(rule)!.params }, seed,
    });
    const organisms = [...w.organisms.values()].map((v) => [
      v.id, v.team, v.x, v.y, v.rot, v.energy, v.bornAt, v.progress, v.cells.map((c) => [c.x, c.y, c.type, c.dir]),
    ]);
    const teams = w.stats.teams.map((s) => [
      s.initial, s.births, s.starved, s.eaten, s.foodEaten, s.cellsEaten, s.moves, s.lifeSteps,
    ]);
    const state = JSON.stringify([w.tick, organisms, [...w.food], teams, w.stats.history]);
    expect(createHash('sha256').update(state).digest('hex').slice(0, 16)).toBe(hash);
  }, 20000);
});

describe('版の管理', () => {
  it('識別子は重ならず、定義は外から書き換えられない', () => {
    expect(new Set(RULE_PRESETS.map((p) => p.id)).size).toBe(RULE_PRESETS.length);
    for (const p of RULE_PRESETS) {
      expect(() => { (p.params as Record<string, number>).foodEnergy = 99; }).toThrow();
      expect(matchPreset({ ...p.params }, p)?.id).toBe(p.id);
    }
  });

  it('C・D・E は Ver.2 から、対象の設定だけを変える', () => {
    const v2 = findPreset('v2')!.params;
    const changed = (id: string) => Object.entries(findPreset(id)!.params)
      .filter(([k, v]) => v !== v2[k as keyof typeof v2]).map(([k]) => k).sort();
    expect(changed('c')).toEqual(['feedWhileMoving', 'unlimitedSpeed']);
    expect(changed('d')).toEqual(['omniMouth']);
    expect(changed('e')).toEqual(['omniGonad']);
    expect(changed('v3')).toEqual(['feedWhileMoving', 'omniGonad', 'omniMouth', 'unlimitedSpeed']);
  });

  it('Ver.4 と G は同じ設定。選んでいたほうの名前で表示する', () => {
    const [g, v4] = [findPreset('g')!, findPreset('v4')!];
    expect(g.params).toEqual(v4.params);
    expect(matchPreset({ ...g.params })?.id).toBe('v4');
    expect(ruleName(g.params, g)).toContain('G：');
    expect(ruleName(g.params, v4)).toBe('Ver.4');
  });

  it('H・I・H+I は Ver.4 から、対象の設定だけを変える', () => {
    const v4 = findPreset('v4')!.params;
    expect(findPreset('h')!.params).toEqual({ ...v4, splitMouth: 1 });
    expect(findPreset('i')!.params).toEqual({ ...v4, guardHits: 2 });
    expect(findPreset('hi')!.params).toEqual({ ...v4, splitMouth: 1, guardHits: 2 });
    expect(findPreset('hi11')!.params).toEqual({ ...v4, splitMouth: 1, guardHits: 2, preyEnergy: 11 });
  });

  it('G は F に消化時間だけを足す', () => {
    expect(findPreset('g')!.params).toEqual({ ...findPreset('f')!.params, digestSteps: 1 });
  });

  it('F は Ver.3 から、移動コストと維持コストだけを変える。土台が暫定の間は暫定', () => {
    const v3 = findPreset('v3')!;
    const f = findPreset('f')!;
    expect(f.params).toEqual({ ...v3.params, moveCostPerCell: 0.04, upkeepPerCell: 0.02 });
    expect(f.status).toBe(v3.status);
  });

  it('以前の呼び名 ab は Ver.2 を指し、知らない名前は見つからない', () => {
    expect(findPreset('ab')?.id).toBe('v2');
    expect(findPreset('v99')).toBeUndefined();
    expect(findPreset(3)).toBeUndefined();
  });

  it('手で変えた設定は、土台の版を添えて表示する', () => {
    const [v1, v2] = VERSIONS;
    expect(ruleName(v2.params, v1)).toBe('Ver.2');
    expect(ruleName({ ...v2.params, foodEnergy: 5 }, v2)).toBe('カスタム（Ver.2ベース）');
    expect(nearestVersion({ ...v2.params, foodEnergy: 5 }).id).toBe('v2');
    expect(nearestVersion({ ...v1.params, foodEnergy: 5 }).id).toBe('v1');
  });
});
