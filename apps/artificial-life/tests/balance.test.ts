import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Design } from '../src/sim/design.ts';
import { runMatch } from '../src/sim/match.ts';
import { DEFAULT_PARAMS, sanitizeParams } from '../src/sim/params.ts';
import { findPreset, matchPreset, RULE_PRESETS } from '../src/sim/presets.ts';
import { movement, theoreticalSpeed } from '../src/sim/rules/movement.ts';
import { biteOff } from '../src/sim/rules/predation.ts';
import { upkeep, upkeepOf } from '../src/sim/rules/upkeep.ts';
import { SAMPLES } from '../src/sim/samples.ts';
import { addOrganism } from '../src/sim/world.ts';
import { loadSettings, saveSettings } from '../src/ui/storage.ts';
import { arena, d } from './helpers.ts';

describe('変更A：捕食細胞の維持コスト', () => {
  const shape = d('m^ m^ m^', '.. v^ ..', '.. gv ..');
  it('倍率1なら従来どおり、上げると捕食細胞のぶんだけ増える', () => {
    const cost = (mouthUpkeepFactor: number) => upkeepOf(shape, { ...DEFAULT_PARAMS, mouthUpkeepFactor });
    expect(cost(1)).toBe(5 * 0.05);
    expect(cost(1.5)).toBeCloseTo(0.325);
    expect(cost(2)).toBeCloseTo(0.4);
    expect(cost(3)).toBeCloseTo(0.55);
  });

  it('自分の体を向いた捕食細胞にもかかり、損傷で失うと減る', () => {
    const w = arena(d('m^', 'm^', 'v^'), undefined, { mouthUpkeepFactor: 3 });
    const o = addOrganism(w, 0, 8, 8, 0, 10);
    upkeep(w);
    expect(o.energy).toBeCloseTo(10 - 0.35);
    biteOff(w, o, 8, 7);
    upkeep(w);
    expect(o.energy).toBeCloseTo(10 - 0.35 - 0.2);
  });
});

describe('変更B：重さと推進力による速さ', () => {
  const rules = (thrustFactor: number) => ({ ...DEFAULT_PARAMS, massMovement: 1, thrustFactor });
  const speed = (design: Design, k = 2) => theoreticalSpeed(design, rules(k));

  it('仕様書の例と一致し、上限は1', () => {
    expect(speed(d('v^ m^ m^ m^ m^'))).toBeCloseTo(0.4);
    expect(speed(d('v^ v^ m^ m^ m^'))).toBeCloseTo(0.8);
    expect(speed(d('v^ v^ v^ m^ m^'))).toBe(1);
    expect(speed(d('v^ m^ m^ m^ m^ m^ m^ m^ m^ m^'))).toBeCloseTo(0.2);
    expect(speed(d('v^ m^ m^'))).toBeCloseTo(0.667, 3);
  });

  it('反対向きは打ち消し合い、合力がなければ0。固定速度方式では常に1', () => {
    expect(speed(d('v^ v^ vv m^ m^'))).toBeCloseTo(0.4);
    expect(speed(d('v> v<'))).toBe(0);
    expect(speed(d('m^ g^'))).toBe(0);
    expect(theoreticalSpeed(d('v^ m^ m^ m^ m^'), DEFAULT_PARAMS)).toBe(1);
  });

  it('平均の移動回数が理論速度に一致し、進みはたまり続けない', () => {
    for (const [design, k] of [[d('v^ m^ m^ m^ m^'), 2], [d('v^ m^ m^'), 2],
      [d('v^ m^ m^ m^ m^ m^ m^ m^ m^ m^'), 1], [d('v^ v^ m^ m^ m^'), 2]] as const) {
      const w = arena(design, undefined, { worldSize: 160, massMovement: 1, thrustFactor: k });
      const o = addOrganism(w, 0, 80, 150, 0, 1);
      for (let i = 0; i < 100; i++) {
        movement(w);
        expect(o.progress).toBeGreaterThanOrEqual(0);
        expect(o.progress).toBeLessThan(1);
      }
      expect(Math.abs(150 - o.y - 100 * theoreticalSpeed(design, w.params))).toBeLessThanOrEqual(1);
      expect(w.stats.teams[0].moves).toBe(150 - o.y);
    }
  });

  it('ふさがれても進みを使い、移動を試みたステップにだけ回る', () => {
    const w = arena(d('v^', 'm^'), undefined, { massMovement: 1, thrustFactor: 1 }); // 速さ0.5
    const o = addOrganism(w, 0, 5, 0, 0, 1);
    movement(w);
    expect(o.rot).toBe(0);
    movement(w);
    expect(o.rot).not.toBe(0);
    expect(o.progress).toBe(0);
    expect([o.x, o.y]).toEqual([5, 0]);
  });

  it('損傷すると、残った体から速さを計算し直す', () => {
    const w = arena(d('m^ v^ v^ m^'), undefined, { massMovement: 1, thrustFactor: 1 });
    const o = addOrganism(w, 0, 8, 8, 0, 1); // x=7..10
    expect(theoreticalSpeed(o.cells, w.params)).toBe(0.5);
    biteOff(w, o, 7, 8);
    expect(theoreticalSpeed(o.cells, w.params)).toBeCloseTo(2 / 3);
    biteOff(w, o, 9, 8);
    expect(o.cells).toHaveLength(1);
  });
});

describe('プリセットと保存', () => {
  afterEach(() => vi.unstubAllGlobals());
  const store = (initial: unknown) => {
    const data = new Map([['artificial-life:v1', JSON.stringify(initial)]]);
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, v),
    });
    return () => JSON.parse(data.get('artificial-life:v1')!);
  };

  it('プリセットは互いに区別でき、A・Bは対象の値しか変えない', () => {
    for (const p of RULE_PRESETS) expect(matchPreset({ ...p.params }, p)?.id).toBe(p.id);
    expect(matchPreset({ ...DEFAULT_PARAMS, foodEnergy: 7 })).toBeUndefined();
    const changed = (id: string) => Object.entries(RULE_PRESETS.find((p) => p.id === id)!.params)
      .filter(([k, v]) => v !== DEFAULT_PARAMS[k as keyof typeof DEFAULT_PARAMS]).map(([k]) => k);
    expect(changed('v1')).toEqual([]);
    expect(changed('a')).toEqual(['mouthUpkeepFactor']);
    expect(changed('b')).toContain('massMovement');
    expect(changed('b')).not.toContain('mouthUpkeepFactor');
  });

  it('第1回の保存データは、値を保ったまま従来のルールで開く', () => {
    const old: Record<string, number> = { ...DEFAULT_PARAMS, foodEnergy: 6 };
    for (const key of ['mouthUpkeepFactor', 'massMovement', 'thrustFactor']) delete old[key];
    store({ designs: [SAMPLES[2].cells, SAMPLES[3].cells], params: old, seed: 9 });
    const s = loadSettings();
    expect(s.designs[0]).toEqual(SAMPLES[2].cells);
    expect(s.seed).toBe(9);
    expect(s.params).toMatchObject({ foodEnergy: 6, mouthUpkeepFactor: 1, massMovement: 0 });
  });

  it('使ったルールの版を保存する。記録のない古いデータには、一致する版か近い版を当てる', () => {
    const read = store({});
    expect(loadSettings()).toMatchObject({ rule: 'v1' });
    saveSettings({ ...loadSettings(), rule: 'v3', params: { ...findPreset('v3')!.params, foodEnergy: 5 } });
    expect(read()).toMatchObject({ rule: 'v3', params: { foodEnergy: 5, omniMouth: 1 } });
    expect(loadSettings()).toMatchObject({ rule: 'v3', params: { foodEnergy: 5, omniMouth: 1 } });
    // 第2回の保存データ：版の記録と、第3回で増えた設定がない
    const old: Record<string, number> = { ...findPreset('v2')!.params };
    for (const key of ['unlimitedSpeed', 'omniMouth', 'feedWhileMoving', 'omniGonad']) delete old[key];
    store({ params: old });
    expect(loadSettings().rule).toBe('v2');
    expect(loadSettings().params).toEqual(findPreset('v2')!.params);
    store({ params: { ...old, foodEnergy: 9 } });
    expect(loadSettings().rule).toBe('v2');
  });

  it('知らない項目は、保存し直しても消えない', () => {
    const read = store({ future: 'keep', params: { futureParam: 5 } });
    saveSettings({ ...loadSettings(), seed: 3 });
    expect(read()).toMatchObject({ future: 'keep', seed: 3, params: { futureParam: 5, foodEnergy: 4 } });
  });

  it('壊れた値は安全な値に直す', () => {
    expect(sanitizeParams({ massMovement: 7, thrustFactor: -1, mouthUpkeepFactor: 'x' }))
      .toMatchObject({ massMovement: 1, thrustFactor: 0.5, mouthUpkeepFactor: 1 });
  });
});

it('A+Bでも、同じ入力なら同じ結果になる', () => {
  const { params } = findPreset('ab')!;
  const run = () => {
    const w = runMatch({
      designs: [SAMPLES[0].cells, SAMPLES[1].cells], params: { ...params, maxSteps: 500 }, seed: 5,
    });
    return JSON.stringify([[...w.organisms.values()], [...w.food], w.stats]);
  };
  expect(run()).toBe(run());
});
