import { beforeEach, describe, expect, it } from 'vitest';
import { shownCells } from '../src/life/cells.ts';
import { designErrors, usesBrood, type Dna, type MoveRule } from '../src/life/dna.ts';
import { FEATURES } from '../src/life/features.ts';
import { tryOut } from '../src/life/forecast.ts';
import { cleanParams, shownSpecs } from '../src/life/params.ts';
import { draw, findSample, SAMPLES } from '../src/life/samples.ts';
import { buildWorld, findScenario, NURSERY, SCENARIOS } from '../src/life/scenarios.ts';
import { isBroodWorld, openSnapshot, takeSnapshot } from '../src/life/snapshot.ts';
import { place, stepWorld, type LifeWorld } from '../src/life/world.ts';
import { heldBack, isFirstRun, loadSaved, save } from '../src/life-ui/store.ts';
import { TOPICS } from '../src/life-ui/rules.ts';
import { survey } from '../scripts/hunt.ts';
import { OLD_SHOWCASE } from '../src/life/scenarios.ts';
import { fingerprint } from '../scripts/fingerprint.ts';

const OLD = 'artificial-life:biosphere:v1', NEW = 'artificial-life:biosphere:v2';
const dna = (name: string, rows: string[], move?: MoveRule): Dna => ({ name, color: '#abcdef', cells: draw(...rows), mine: true, ...(move ? { move } : {}) });
const egg = dna('たまご', ['fsf', '^^^', 'eo.']), womb = dna('たいばん', ['fsf', '^^^', 'wo.']), fox = dna('きつね', ['fsf', '^^^', '.o.'], 'hungry');
const run = (w: LifeWorld, n: number) => { for (let i = 0; i < n; i++) stepWorld(w); return w; };
const small = (seed = 3) => buildWorld({ ...findScenario('meadow'), lead: undefined }, cleanParams({ width: 96, height: 96 }), seed);
const withBrood = <T>(f: () => T): T => { FEATURES.brood = true; try { return f(); } finally { FEATURES.brood = false; } };

describe('第12回：卵生・胎生を通常版から外す', () => {
  it('放す・試す・選ぶのどこからも、卵と胎盤は入らない', () => {
    for (const d of [egg, womb]) {
      expect(designErrors(d.cells)).toHaveLength(1);
      const w = small();
      expect(place(w, d, 48, 48, 5, 10)).toBe(0);
      expect(w.species).toHaveLength(0);
      expect(() => tryOut(takeSnapshot(w), d, 0, undefined, 20)).toThrow();
    }
    expect(shownCells().map((c) => c.kind)).not.toContain('egg');
    expect(shownCells()).toHaveLength(9);
    expect(shownSpecs().some((s) => s.group === '卵と胎児')).toBe(false);
    expect(TOPICS.map(([id]) => id)).not.toContain('brood');
    expect(SCENARIOS.map((s) => s.id)).not.toContain('nursery');
    expect(findScenario('nursery').id).toBe('showcase');
    for (const s of SAMPLES) expect(usesBrood(s.cells)).toBe(false);
  });
  it('初期の世界を進めても、卵も妊娠も現れない', () => {
    const w = run(buildWorld(SCENARIOS[0], cleanParams({}), 26), 400);
    expect(w.eggs.size + w.list.filter((o) => o.wombs).length).toBe(0);
    expect(w.species.every((s) => s.body.mode === 0)).toBe(true);
  });
  it('第11回の世界は開かず、理由を見分けられる。元のデータは変わらない', () => {
    const raw = withBrood(() => { const w = small(); place(w, egg, 48, 48, 2, 10); return takeSnapshot(run(w, 30)); }), copy = structuredClone(raw);
    expect(isBroodWorld(raw)).toBe(true);
    expect(openSnapshot(raw)).toBeNull();
    expect(raw).toEqual(copy);
    expect(withBrood(() => openSnapshot(raw))).not.toBeNull();
    expect(NURSERY.herds.some((h) => usesBrood(findSample(h.id).cells))).toBe(true);
  });
  it('直接出生の世界は、（実験用の）3つの運動条件とも、途中で保存して開いても続きが同じ', () => {
    FEATURES.moves = true;
    try { for (const move of [undefined, 'hungry', 'food'] as const) {
      const w = small(5);
      place(w, { ...findSample('moss'), mine: false }, 48, 48, 30, 40);
      place(w, { ...findSample('mite'), mine: false }, 48, 48, 20, 40);
      place(w, { ...fox, move }, 48, 48, 6, 30);
      run(w, 150);
      const s = takeSnapshot(w), again = openSnapshot(structuredClone(s))!;
      expect(isBroodWorld(s)).toBe(false);
      expect(again.list.map((o) => o.rest)).toEqual(w.list.map((o) => o.rest));
      expect(fingerprint(run(again, 300))).toBe(fingerprint(run(w, 300)));
    } } finally { FEATURES.moves = false; }
  });
});

describe('第11回までの保存', () => {
  const box = new Map<string, string>();
  beforeEach(() => {
    box.clear();
    Object.assign(globalThis, { localStorage: { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => { box.set(k, v); } } });
  });
  const old = (o: object) => box.set(OLD, JSON.stringify({ scenario: 'showcase', seed: 9, params: cleanParams({}), mine: [egg, fox, womb], draft: egg, speed: 90, ...o }));
  it('使える設計だけを引き継ぎ、前の保存は1文字も変えない', () => {
    old({});
    const before = box.get(OLD);
    expect(isFirstRun()).toBe(true);
    const s = loadSaved(fox);
    expect(s.mine.map((d) => [d.name, d.move])).toEqual([['きつね', undefined]]); // 第16回から、動く条件は読み込まない
    expect(s).toMatchObject({ seed: 9, speed: 90, draft: { name: 'きつね' } });
    expect(heldBack()).toEqual(['たまご', 'たいばん']);
    s.mine.length = 0;
    expect(save(s)).toBe(true);
    expect(box.get(OLD)).toBe(before);
    expect(isFirstRun()).toBe(false);
    expect(loadSaved(fox).mine).toEqual([]); // 消した設計が、前の保存から戻ってこない
    expect(JSON.parse(box.get(NEW)!).mine).toEqual([]);
  });
  it('「子育ての観察」を開いていた人は、はじまりの大地を、ふつうの広さで始める', () => {
    old({ scenario: 'nursery', seed: 20, params: cleanParams(NURSERY.params) });
    const s = loadSaved(fox);
    expect([s.scenario, s.seed, s.params.width]).toEqual(['showcase', 26, 360]);
  });
});

describe('狩りの計測（scripts/hunt.ts）', () => {
  it('計測しても世界は変わらず、個体ごとの収支が合う', () => {
    const r = survey(7, 1000), w = run(buildWorld(OLD_SHOWCASE, cleanParams({}), 7), 1000);
    expect(r.prints).toEqual([fingerprint(w)]);
    expect(r.maxError).toBeLessThan(1e-9);
    const live = r.take.filter((t) => t.live).reduce((a, t) => a + t.got, 0);
    expect(r.people.reduce((a, p) => a + p.meat, 0)).toBeCloseTo(live, 6);
    expect(r.meets.every((m) => m.end >= m.start && (!m.kill || m.cells > 0))).toBe(true);
  }, 30000);
});
