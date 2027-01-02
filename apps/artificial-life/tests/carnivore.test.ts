import { describe, expect, it } from 'vitest';
import { compile } from '../src/life/dna.ts';
import { draw } from '../src/life/samples.ts';
import { LIFE_DEFAULTS } from '../src/life/params.ts';
import { buildWorld, OLD_SHOWCASE } from '../src/life/scenarios.ts';
import { storedEnergy, stepWorld, type LifeWorld } from '../src/life/world.ts';
import { build, erase, NAME, run, setup, spread, swap, type Job } from '../scripts/carnivore.ts';
import { pool, problem } from '../scripts/carnivore-pool.ts';
import { fingerprint } from '../scripts/fingerprint.ts';

const others = (w: LifeWorld, skip: string[]) => w.list.filter((o) => !skip.includes(w.species[o.dna].name)).map((o) => [o.id, o.slot, o.dna, o.x, o.y, o.dir, o.energy, o.dies, o.light, [...o.hp]]);
const balance = (w: LifeWorld) => w.ledger.sun + w.ledger.placed - w.ledger.upkeep - w.ledger.move - w.ledger.waste - w.ledger.decay - storedEnergy(w);
describe('第13回の調査（scripts/carnivore.ts）', () => {
  const job: Job = { seed: 7, steps: 1000 };
  it('広さ1倍の世界は、ゲームの作り方と同じ。計測しても変わらない', () => {
    const a = buildWorld(OLD_SHOWCASE, LIFE_DEFAULTS, 7);
    expect(fingerprint(build(job))).toBe(fingerprint(a));
    for (let i = 0; i < 1000; i++) stepWorld(a);
    expect(run({ ...job, near: true }).prints).toEqual([fingerprint(a)]);
  }, 30000);
  it('ハエトリを除いても、ほかの個体・乱数・死骸は同じ。その後も現れない', () => {
    const a = build(job), b = build(job);
    erase(b, 'ハエトリ');
    expect(others(b, [])).toEqual(others(a, ['ハエトリ']));
    expect([b.rng, b.carrion, b.litter, b.soil, b.nextId]).toEqual([a.rng, a.carrion, a.litter, a.soil, a.nextId]);
    expect(Math.abs(balance(b))).toBeLessThan(1);
    for (let i = 0; i < 300; i++) stepWorld(b);
    expect(b.species.find((s) => s.name === 'ハエトリ')).toMatchObject({ pop: 0, births: 0 });
  }, 30000);
  it('候補に置きかえても、ほかの個体と乱数は同じ。体数と位置は元の枠のまま', () => {
    const a = build(job), b = build(job), r = swap(b, { ...job, rows: 'fsf/^^^/.o.', slot: 'fox' });
    expect(r).toEqual({ placed: 25, moved: expect.any(Number) });
    expect(r.moved).toBeLessThan(1);
    expect(others(b, [NAME])).toEqual(others(a, ['カケギツネ']));
    expect(b.rng).toEqual(a.rng);
    expect(setup({ ...job, rows: 'f/^/o', slot: 'tiger', count: 40 }).placed).toBe(40);
  }, 30000);
  it('画面から放す置き方では、元の生物は1体も変わらない', () => {
    const a = build(job), r = setup({ ...job, rows: 'f/^/o', slot: 'fox', drop: [8, 2] });
    expect(r.placed).toBe(16);
    expect(others(r.w, [NAME])).toEqual(others(a, []));
  }, 30000);
  it('広い世界でも、初期の数は面積に比例する', () => {
    for (const area of [2.25, 4, 9]) for (const h of OLD_SHOWCASE.herds) expect(spread([h], area).reduce((n, v) => n + v.groups * v.each, 0)).toBe(Math.round(h.groups * h.each * area));
  });
  it('L1の子の大きさは、置く順番に左右されない（第13回では14と7に分かれていた。第15回で修正）', () => {
    const cells = draw(...'ffsff/bb^bh/^^^^^/.o.o.'.split('/')), other = [...cells.slice(0, -2), cells[16], cells[15]];
    expect([compile(cells).seed, compile(other).seed]).toEqual([14, 14]);
  });
  it('候補はすべて、編集画面で組める純肉食で、重なりがない', () => {
    const list = pool();
    expect(list.every((s) => problem(s.rows) === '')).toBe(true);
    expect(new Set(list.map((s) => s.rows)).size).toBe(list.length);
  });
});
