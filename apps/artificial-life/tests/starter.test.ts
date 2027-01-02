import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { cleanCells, compile, designErrors, traitsOf } from '../src/life/dna.ts';
import { cleanParams, LIFE_DEFAULTS } from '../src/life/params.ts';
import { draw, findSample, SAMPLES } from '../src/life/samples.ts';
import { buildWorld, OLD_SHOWCASE, SCENARIOS, SHOWCASE_13, SHOWCASE_14, starterOf } from '../src/life/scenarios.ts';
import { DEFAULT_WEIGHTS, dnaOf, tallyCells } from '../src/life/score.ts';
import { openSnapshot, takeSnapshot } from '../src/life/snapshot.ts';
import { stepWorld, type LifeWorld } from '../src/life/world.ts';
import { fingerprint } from '../scripts/fingerprint.ts';
import { run as measure, start, swapped } from '../scripts/starter.ts';
import { C } from '../scripts/starter-plan.ts';

const now = SHOWCASE_14, dna = starterOf(now), IDS = ['fox', 'tiger', 'tortoise'];
const run = (w: LifeWorld, n: number) => { for (let i = 0; i < n; i++) stepWorld(w); return w; };
const shape = (id: string) => dna(id).cells;

describe('第14回の初期生物', () => {
  it('変えたのは3種の形と動く条件だけ。名前・色・体数・配置・シードは同じ', () => {
    for (const s of SAMPLES) { const d = dna(s.id); expect([d.name, d.color]).toEqual([s.name, s.color]); expect(JSON.stringify([d.cells, d.move]) === JSON.stringify([s.cells, s.move])).toBe(!IDS.includes(s.id)); }
    expect([now.herds, now.lead, now.seed, now.params]).toEqual([SHOWCASE_13.herds, SHOWCASE_13.lead, 26, {}]);
  });
  it('調査で比べた採用案と、ゲームの世界が完全に一致する', () => {
    for (const id of IDS) expect(dna(id)).toEqual(swapped(C)(id));
    expect(fingerprint(run(buildWorld(now, LIFE_DEFAULTS, 26), 300))).toBe(fingerprint(run(start({ seed: 26, steps: 300, swap: C }), 300)));
  }, 30_000);
  it('設計見本・ほかの世界・過去の世界は変わらない', () => {
    // 第14回の前に取った、見本の並びと細胞の要約
    expect(createHash('sha256').update(JSON.stringify(SAMPLES)).digest('hex').slice(0, 16)).toBe('eb32d9722a8a51ef');
    for (const s of [...SCENARIOS.filter((x) => x.id !== 'showcase'), OLD_SHOWCASE, SHOWCASE_13]) for (const h of [...s.herds, ...(s.lead?.herds ?? [])]) expect(starterOf(s)(h.id)).toEqual(findSample(h.id));
  });
  it('編集画面で組める。警告がなく、子は決まった大きさで生まれる', () => {
    const born = (id: string) => { const c = shape(id), b = compile(c); return [b.seed, b.n, Number(dnaOf(tallyCells([...b.order.slice(0, b.seed)].map((i) => c[i])), DEFAULT_WEIGHTS).toFixed(2))]; };
    for (const id of IDS) { const t = traitsOf(shape(id), LIFE_DEFAULTS); expect([cleanCells(shape(id)), designErrors(shape(id)), t.errors, t.warnings]).toEqual([shape(id), [], [], []]); }
    expect(IDS.map(born)).toEqual([[11, 11, 9.25], [14, 16, 9.85], [7, 13, 5.25]]);
    expect(dna('tiger').move).toBe('food');
  });
  it('どの順番で細胞を置いても、同じ体の子が生まれる', () => {
    for (const id of IDS) {
      const c = shape(id), child = (v: typeof c) => { const b = compile(v); return [...b.order.slice(0, b.seed)].map((i) => `${v[i].x},${v[i].y},${v[i].kind}`).sort(); };
      for (const v of [[...c].reverse(), [...c.slice(5), ...c.slice(0, 5)], [...c].sort((a, b) => a.x - b.x)]) expect(child(v)).toEqual(child(c));
    }
  });
  it('通常の開始で、決めた数がすべて出現し、実際に生まれる子も決まった大きさ。保存と再開もできる', () => {
    const w = buildWorld(now, cleanParams(now.params), now.seed), first = Object.fromEntries(w.species.map((s) => [s.name, s.placed])), sizes = new Map<string, Set<number>>();
    for (const s of SAMPLES) expect(first[s.name]).toBe([...now.herds, ...now.lead!.herds].filter((h) => h.id === s.id).reduce((n, h) => n + h.groups * h.each, 0));
    w.lab = { onBrood: (kind, d, _p, child) => { if (kind === 'independent') { const n = w.species[d].name; sizes.set(n, (sizes.get(n) ?? new Set()).add(child!.count)); } } };
    run(w, 800);
    expect(['カケギツネ', 'オオトラ', 'ヨロイガメ'].map((n) => [...sizes.get(n)!])).toEqual([[11], [14], [7]]);
    const copy = openSnapshot(takeSnapshot(w))!;
    expect(fingerprint(run(copy, 200))).toBe(fingerprint(run(w, 200)));
  }, 60_000);
  it('変更前に保存した世界は、前の形のまま続く', () => {
    const w = run(buildWorld(SHOWCASE_13, LIFE_DEFAULTS, 26), 100), copy = openSnapshot(takeSnapshot(w))!;
    for (const id of IDS) expect(copy.species.find((s) => s.name === findSample(id).name)!.cells).toEqual(findSample(id).cells.map((c) => ({ ...c })));
    expect(fingerprint(run(copy, 200))).toBe(fingerprint(run(w, 200)));
  }, 30_000);
  it('計測しても、世界の進みは変わらない', () => {
    const j = { seed: 7, steps: 1000, swap: C };
    expect(measure(j).prints).toEqual([fingerprint(run(start(j), 1000))]);
  }, 30_000);
  it('形の書き方と、動く条件の指定', () => { expect(swapped({ fox: 'f/^/o@food' })('fox')).toMatchObject({ name: 'カケギツネ', move: 'food', cells: draw('f', '^', 'o') }); });
});
