import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CELLS, KINDS, shownCells } from '../src/life/cells.ts';
import { compile, type Dna } from '../src/life/dna.ts';
import { tryOut } from '../src/life/forecast.ts';
import { cleanParams, LIFE_DEFAULTS } from '../src/life/params.ts';
import { draw, findSample } from '../src/life/samples.ts';
import { buildWorld, findScenario, OLD_SHOWCASE } from '../src/life/scenarios.ts';
import { cleanWeights, DEFAULT_WEIGHTS, dnaOf, percentOf, PRESETS, presetOf, rank, series, tallyCells, totalTally, validWeight, valueOf, wholeOf } from '../src/life/score.ts';
import { openSnapshot, takeSnapshot } from '../src/life/snapshot.ts';
import { createWorld, HISTORY_MAX, place, stepWorld, storedEnergy, type LifeWorld } from '../src/life/world.ts';
import { loadSaved, save } from '../src/life-ui/store.ts';

const [D0, D1, D2, D3] = PRESETS.map((p) => p.weights);
const small = (seed = 1, over = {}) => createWorld(cleanParams({ width: 64, height: 64, contrast: 0, ...over }), seed);
const run = (w: LifeWorld, n: number) => { for (let i = 0; i < n; i++) stepWorld(w); return w; };
const state = (w: LifeWorld) => createHash('sha256').update(JSON.stringify([w.tick, (w.rng as unknown as { state: number }).state, w.nextId, w.ledger, w.species.map((s) => [s.name, s.pop, s.mass, s.peak, s.births, s.placed, s.deaths, s.gained]), w.list.map((l) => [l.id, l.dna, l.x, l.y, l.dir, l.energy, [...l.hp], l.born, l.dies, l.nextBirth])])).digest('hex').slice(0, 16);
/** 集計を、個体の実体から数え直した値と比べる */
const recount = (w: LifeWorld) => w.species.map((s) => { const t = CELLS.map(() => 0); for (const o of w.list) if (o.dna === s.id) for (let i = 0; i < s.body.n; i++) if (o.hp[i]) t[s.body.kind[i]]++; return t; });

describe('DNA量', () => {
  it('成体の値が仕様どおり。D0は細胞数と同じ', () => {
    const v = (id: string, w = D2) => dnaOf(tallyCells(findSample(id).cells), w);
    expect(v('moss')).toBeCloseTo(0.3, 9);
    expect(v('hopper')).toBeCloseTo(5.2, 9);
    expect(v('fox')).toBeCloseTo(6.2, 9);
    expect(v('hopper', D0)).toBe(6);
    expect([D1.photo, D1.graze, D1.gonad, D3.photo, D3.shell, D3.gonad]).toEqual([0.1, 0.8, 0.5, 0.025, 0.025, 0.2]);
  });
  it('成長・欠損・死亡のたびに、今ある細胞の数と一致する。D0の合計は生存細胞数になる', () => {
    const w = buildWorld(findScenario('showcase'), cleanParams({}), 9);
    for (let i = 0; i < 6; i++) {
      run(w, 100);
      expect(w.species.map((s) => s.tally)).toEqual(recount(w));
      for (const s of w.species) expect(dnaOf(s.tally, D0)).toBe(s.mass);
      expect(wholeOf(w, 'dna', D0)).toBe(w.list.reduce((a, o) => a + o.count, 0));
    }
    expect(w.list.some((o) => o.count < w.species[o.dna].body.n)).toBe(true);
    expect(w.species.some((s) => s.deaths.eaten)).toBe(true);
    const sum = w.species.reduce((a, s) => a + percentOf(valueOf(s, 'dna', D2), wholeOf(w, 'dna', D2)), 0);
    expect(sum).toBeCloseTo(100, 6);
  }, 30_000);
  it('幼体は、持って生まれた細胞だけを数える', () => {
    const w = small(1, { sun: 0.4 }), s = findSample('fern');
    place(w, s, 32, 32, 1, 1);
    while (w.list.length < 2) stepWorld(w);
    const b = compile(s.cells), born = tallyCells([...b.order.slice(0, b.seed)].map((i) => s.cells[i]));
    expect(b.seed).toBeLessThan(b.n);
    expect(w.species[0].tally).toEqual(tallyCells(s.cells).map((v, k) => v + born[k]));
  });
  it('全滅すると0%。同じ名前でも設計が違えば別に数え、名前や色では統合しない', () => {
    const w = small(), one: Dna = { name: '同じ', color: '#ffffff', cells: draw('fsf', '^^^', '.o.') }, two: Dna = { ...one, cells: draw('gsg', '^o^') };
    place(w, one, 32, 32, 3, 10);
    place(w, two, 32, 32, 2, 10);
    expect(w.species.map((s) => s.mass)).toEqual([21, 12]);
    expect(valueOf(w.species[0], 'dna', D2)).toBeCloseTo(18.6, 9);
    run(w, 4000);
    expect(w.list.length).toBe(0);
    expect(w.species.map((s) => percentOf(valueOf(s, 'dna', D2), wholeOf(w, 'dna', D2)))).toEqual([0, 0]);
    expect(rank(w, 'dna', D2).alive).toEqual([]);
    expect(rank(w, 'dna', D2).gone.length).toBe(2);
  });
  it('順位は指標の多い順、同じ値なら現れた順。自作も固定しない。世界の並びは変えない', () => {
    const w = small();
    place(w, findSample('moss'), 32, 32, 9, 25);
    place(w, { ...findSample('mite'), mine: true }, 20, 32, 2, 8);
    place(w, findSample('fox'), 44, 32, 2, 8);
    place(w, { ...findSample('fox'), name: '写し' }, 32, 50, 2, 8);
    const names = (m: 'dna' | 'pop') => rank(w, m, D2).alive.map((s) => s.name), fox = findSample('fox').name, moss = findSample('moss').name, mite = findSample('mite').name;
    expect(names('dna')).toEqual([fox, '写し', mite, moss]);
    expect(names('pop')).toEqual([moss, mite, fox, '写し']);
    expect(w.species.map((s) => s.id)).toEqual([0, 1, 2, 3]);
  });
  it('負数や数でない値は受け取らず、標準値で補う', () => {
    for (const v of [-0.1, NaN, Infinity, -Infinity, 1001, '1', null, undefined]) expect(validWeight(v)).toBe(false);
    expect(validWeight(0)).toBe(true);
    expect(cleanWeights({ photo: -1, shell: NaN, motor: 2 })).toEqual({ ...DEFAULT_WEIGHTS, motor: 2 });
    expect(cleanWeights(null)).toEqual(D2);
    expect(PRESETS.map((p) => presetOf({ ...p.weights })?.id)).toEqual(['D0', 'D1', 'D2', 'D3']);
    expect(presetOf({ ...D2, motor: 2 })).toBeNull();
    const none = Object.fromEntries(KINDS.map((k) => [k, 0])) as typeof D2;
    expect(percentOf(dnaOf([1, 1, 1, 1, 1, 1, 1, 1, 1], none), 0)).toBe(0);
  });
});

it('ルール文書の点の表が、実際の値と合っている', () => {
  const doc = readFileSync('docs/rules-life.md', 'utf8');
  for (const c of shownCells()) expect(doc).toContain(`| ${c.label} | ${PRESETS.map((p) => p.weights[c.kind]).join(' | ')} |`);
});

describe('生命の動きは変わらない', () => {
  // 第10回の変更を入れる前（f662cc2 と同じ法則）に取った記録。乱数・位置・エネルギー・出生死亡のすべてを含む
  const GOLD: [string, number, string[]][] = [
    ['showcase', 20, ['c750305fed531f09', '5b8dcedd2e575ce4', 'e8886642db8e9998']],
    ['showcase', 7, ['783b3684b0034ec1', '9442306e5dfeea5e', 'c2850527dee209f3']],
    ['twilight', 12, ['d43a42ec69ef13ff', '56071e9d9e748766', '3b268fc18dd83a01']],
  ];
  it.each(GOLD)('%s・シード%i が、変更前の記録と一致する。途中で係数や順位を変えて集計しても同じ', (id, seed, want) => {
    const sc = id === 'showcase' ? OLD_SHOWCASE : findScenario(id), w = buildWorld(sc, cleanParams(sc.params), seed), got: string[] = [];
    for (let i = 1; i <= 1200; i++) {
      if (i === 300) place(w, { ...findSample('fox'), name: '自作', mine: true }, 100, 100, 8, 9);
      stepWorld(w);
      if (i % 50 === 0) { const p = PRESETS[i / 50 % 4].weights; rank(w, i % 100 ? 'dna' : 'pop', p); for (const s of w.species) series(w, s, 'dna', p); takeSnapshot(w); }
      if (i % 400 === 0) got.push(state(w));
    }
    expect(got).toEqual(want);
  }, 60_000);
  it('実験用の法則は、保存した世界に残らない。使ってもエネルギーの収支が合う', () => {
    const w = buildWorld(findScenario('showcase'), cleanParams({}), 11);
    w.lab = { shellHits: 2, guardLoss: 2, shellUpkeep: 0.02, meatGain: 2, meatRest: 2, digestUpkeep: 0.5, onDeath: () => {} };
    run(w, 300);
    const l = w.ledger;
    expect(Math.abs(l.sun + l.placed - l.upkeep - l.move - l.waste - l.decay - storedEnergy(w))).toBeLessThan(0.5);
    expect(openSnapshot(takeSnapshot(w))!.lab).toBeUndefined();
  }, 30_000);
});

describe('推移の記録', () => {
  it('過去の分も今の係数で出し直す。途中で現れたDNAは、現れたところから始まる', () => {
    const w = small(1, { sun: 0.4 });
    place(w, findSample('fern'), 32, 32, 10, 25);
    run(w, 200);
    place(w, findSample('mite'), 32, 32, 5, 10);
    run(w, 100);
    const a = series(w, w.species[0], 'dna', D0), b = series(w, w.species[0], 'dna', D2);
    expect(a.ticks).toEqual(Array.from({ length: 15 }, (_, i) => (i + 1) * 20));
    expect(a.values[14]).toBe(w.species[0].mass);
    expect(b.values).toEqual(w.species[0].history.cells.map((t) => dnaOf(t, D2)));
    expect(series(w, w.species[1], 'pop', D2).ticks[0]).toBe(220);
    expect(a.cut).toBe(false);
  });
  it('放置しても記録は上限までで、間引いても時刻と値の組は変わらない', () => {
    const w = small();
    place(w, findSample('moss'), 32, 32, 5, 20);
    const log = new Map<number, number[]>();
    for (let i = 0; i < 30_000; i++) { stepWorld(w); if (w.tick % 20 === 0) log.set(w.tick, [...w.species[0].tally]); }
    const r = w.record, s = w.species[0];
    expect(r.ticks.length).toBeLessThanOrEqual(HISTORY_MAX);
    expect(r.ticks.length).toBeGreaterThan(HISTORY_MAX / 2 - 2);
    expect([s.history.pop.length, s.history.cells.length]).toEqual([r.ticks.length, r.ticks.length]);
    r.ticks.forEach((t, i) => expect(s.history.cells[i]).toEqual(log.get(t)));
    expect(r.ticks.every((t, i) => !i || t - r.ticks[i - 1] === r.step)).toBe(true);
  }, 60_000);
});

describe('前の版の保存', () => {
  /** 第9回の形に戻した写し */
  const old = (w: LifeWorld) => {
    const s = structuredClone(takeSnapshot(w)) as { rest: { record?: unknown }; species: { tally?: number[]; mass: number; history: unknown }[] };
    const n = (w.record.ticks.length);
    delete s.rest.record;
    s.species.forEach((v, i) => { const from = w.record.ticks.findIndex((t) => t > w.species[i].firstTick); delete v.tally; v.history = { from, pop: w.species[i].history.pop.slice(from), mass: w.species[i].history.cells.slice(from).map((t) => dnaOf(t, D0)) }; expect(n).toBeGreaterThan(0); });
    return s;
  };
  it('開けて、続きが同じになる。古い分のDNA量は出さず、区切って知らせる', () => {
    const w = small(1, { sun: 0.4 });
    place(w, findSample('fern'), 32, 32, 10, 25);
    run(w, 210);
    place(w, findSample('mite'), 32, 32, 5, 10);
    run(w, 105);
    const v = openSnapshot(old(w))!;
    expect(v.species.map((s) => s.tally)).toEqual(recount(w));
    expect(v.record.ticks).toEqual(w.record.ticks);
    expect(v.species.map((s) => s.history.pop)).toEqual(w.species.map((s) => s.history.pop));
    expect(series(v, v.species[0], 'dna', D2)).toMatchObject({ values: [], cut: true });
    run(v, 100);
    run(w, 100);
    expect(state(v)).toBe(state(w));
    const line = series(v, v.species[0], 'dna', D2);
    expect(line.ticks).toEqual([320, 340, 360, 380, 400]);
    expect(line.values).toEqual(series(w, w.species[0], 'dna', D2).values.slice(-5));
    expect(series(v, v.species[0], 'pop', D2).cut).toBe(false);
  });
  it('試した結果のDNA量は写しの中だけで数え、元の世界を変えない', () => {
    const w = small(1, { sun: 0.4 });
    place(w, findSample('moss'), 32, 32, 40, 28);
    run(w, 100);
    const before = state(w), t = tryOut(takeSnapshot(w), findSample('mite'), 1);
    expect(state(w)).toBe(before);
    expect(t.cells.reduce((a, v) => a + v, 0)).toBeGreaterThanOrEqual(t.left);
    expect(t.all.every((v, k) => v >= t.cells[k])).toBe(true);
    expect(totalTally(w)).not.toEqual(t.all);
  });
  describe('設定', () => {
    afterEach(() => vi.unstubAllGlobals());
    const KEY = 'artificial-life:biosphere:v1', first = { ...findSample('mite'), mine: true };
    const stub = (value?: unknown) => { const data = new Map<string, string>(value ? [[KEY, JSON.stringify(value)]] : []); vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); } }); };
    it('旧「細胞数」はDNA量へ移り、最高記録はD0の記録として残る', () => {
      stub({ rank: 'mass', mine: [{ name: '前の', color: '#123456', cells: findSample('fox').cells, best: 3.2 }], params: { sun: 0.3 }, draft: { ...first, name: '下書き' } });
      const s = loadSaved(first);
      expect(s).toMatchObject({ rank: 'dna', weights: D2, params: { ...LIFE_DEFAULTS, sun: 0.3 }, draft: { name: '下書き' } });
      expect(s.mine[0]).toMatchObject({ name: '前の', bests: { D0: 3.2 } });
    });
    it('係数と指標は読み直しても残り、壊れた係数だけが標準値に戻る', () => {
      stub();
      const s = loadSaved(first);
      expect(s).toMatchObject({ rank: 'dna', weights: D2 });
      s.rank = 'pop';
      s.weights = { ...D3, motor: 1.7 };
      save(s);
      expect(loadSaved(first)).toMatchObject({ rank: 'pop', weights: { ...D3, motor: 1.7 } });
      stub({ rank: 'dna', weights: { ...D3, photo: -5, shell: 'x' } });
      expect(loadSaved(first).weights).toEqual({ ...D3, photo: 0.05, shell: 0.05 });
    });
  });
});
