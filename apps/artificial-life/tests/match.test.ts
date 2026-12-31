import { describe, expect, it } from 'vitest';
import { convertEaters } from '../src/sim/design.ts';
import { createMatch, isFinished, populations, runMatch, step, winner } from '../src/sim/match.ts';
import { DEFAULT_PARAMS } from '../src/sim/params.ts';
import { RULE_PRESETS } from '../src/sim/presets.ts';
import { SAMPLES } from '../src/sim/samples.ts';
import { indexOf, inside, worldCell, type World } from '../src/sim/world.ts';
import { d } from './helpers.ts';

const params = { ...DEFAULT_PARAMS };
const designs = [SAMPLES[0].cells, SAMPLES[1].cells] as const;

/** 占有マスと個体の細胞が1対1で対応し、数え上げと合うか。 */
function assertConsistent(w: World): void {
  const seen = new Set<number>();
  for (const o of w.organisms.values()) {
    if (o.cells.length === 0 || o.energy <= 0) throw new Error('死んだ個体が残っている');
    for (const c of o.cells) {
      const p = worldCell(o, c);
      if (!inside(w, p.x, p.y)) throw new Error('壁の外にいる');
      const at = indexOf(w, p.x, p.y);
      if (seen.has(at)) throw new Error('細胞が重なっている');
      if (w.occupant[at] !== o.id) throw new Error('占有マスがずれている');
      seen.add(at);
    }
  }
  expect(w.occupant.reduce((n, v) => n + (v ? 1 : 0), 0)).toBe(seen.size);
  expect(w.food.reduce((n, v) => n + v, 0)).toBe(w.foodCount);
  populations(w).forEach((count, team) => {
    const s = w.stats.teams[team];
    expect(count).toBe(s.initial + s.births - s.starved - s.eaten);
  });
}

describe('試合', () => {
  for (const rule of RULE_PRESETS) it(`${rule.name}：全サンプルの組で、毎ステップ重複や数え間違いがない`, () => {
    for (let i = 0; i < SAMPLES.length; i++) {
      // 口を分けるルールでは、同じ形のまま採餌と捕食を交互に割り当てて試す
      const cells = (s: (typeof SAMPLES)[number]) => (rule.params.splitMouth ? convertEaters(s.cells, 'mix') : s.cells);
      const pair = [cells(SAMPLES[i]), cells(SAMPLES[(i + 1) % SAMPLES.length])] as const;
      const w = createMatch({ designs: pair, params: { ...rule.params, maxSteps: 300 }, seed: i });
      assertConsistent(w);
      while (!isFinished(w)) {
        step(w);
        assertConsistent(w);
      }
    }
  }, 30000);

  it('同じシード・設計・設定なら同じ結果、シードを変えると変わる', () => {
    const snap = (seed: number) => {
      const w = runMatch({ designs, params: { ...params, maxSteps: 500 }, seed });
      return JSON.stringify([[...w.organisms.values()], [...w.food], w.stats]);
    };
    const first = snap(7);
    expect(snap(7)).toBe(first);
    expect(snap(8)).not.toBe(first);
  });

  it('異なる構造の2チームで、両方の個体数が変動する', () => {
    const w = runMatch({ designs, params, seed: 1 });
    for (const line of w.stats.history) expect(new Set(line).size).toBeGreaterThan(3);
    expect(w.stats.teams[0].births).toBeGreaterThan(0);
    expect(w.stats.teams[1].births).toBeGreaterThan(0);
  });

  it('初期配置は各チーム同数。置ききれなければ始める前に知らせる', () => {
    expect(populations(createMatch({ designs, params, seed: 3 }))).toEqual([
      params.initialPerTeam, params.initialPerTeam,
    ]);
    const crowded = { ...params, worldSize: 16, initialPerTeam: 60 };
    expect(() => createMatch({ designs, params: crowded, seed: 1 })).toThrow('置ききれません');
    expect(() => createMatch({ designs: [[], designs[1]], params, seed: 1 })).toThrow('細胞がありません');
  });

  it('片方の絶滅では終わらず、両方の絶滅で引き分けとして終わる', () => {
    const w = createMatch({
      designs: [d('v^'), d('v^ v^')],
      params: { ...params, initialEnergyRatio: 0.6, foodPerStep: 0 },
      seed: 1,
    });
    const [first] = [...w.organisms.values()].filter((o) => o.team === 0);
    for (const o of w.organisms.values()) if (o.team === 0) o.energy = 0.01;
    expect(first).toBeDefined();
    step(w);
    expect(populations(w)[0]).toBe(0);
    expect(isFinished(w)).toBe(false);
    expect(winner(w)).toBe(1);
    while (!isFinished(w)) step(w);
    expect(w.tick).toBeLessThan(params.maxSteps);
    expect(winner(w)).toBeNull();
    const tick = w.tick;
    step(w);
    expect(w.tick).toBe(tick);
  });
});
