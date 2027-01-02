import { describe, expect, it } from 'vitest';
import { CELLS } from '../src/life/cells.ts';
import { BEARS, cleanCells, compile, designErrors, DIRECT, eggCost, LAYS, moveOf, traitsOf, wombCost, type Dna, type MoveRule } from '../src/life/dna.ts';
import { forecast, tryOut } from '../src/life/forecast.ts';
import { cleanParams, LIFE_DEFAULTS } from '../src/life/params.ts';
import { BREED_SAMPLES, draw, findSample, SAMPLES } from '../src/life/samples.ts';
import { buildWorld, findScenario, OLD_SHOWCASE, SHOWCASE_13 } from '../src/life/scenarios.ts';
import { cleanWeights, dnaOf, PRESETS, rank, totalTally } from '../src/life/score.ts';
import { openSnapshot, takeSnapshot } from '../src/life/snapshot.ts';
import { createWorld, fetusState, holding, lives, place, stepWorld, storedEnergy, type Life, type LifeWorld } from '../src/life/world.ts';
import { fingerprint } from '../scripts/fingerprint.ts';
import { FEATURES } from '../src/life/features.ts';

FEATURES.brood = FEATURES.moves = true; // 第11回のしくみは、通常版では使えない

const small = (seed = 1, over = {}) => createWorld(cleanParams({ width: 96, height: 96, contrast: 0, ...over }), seed);
const run = (w: LifeWorld, n: number) => { for (let i = 0; i < n; i++) stepWorld(w); return w; };
const dna = (name: string, rows: string[], move?: MoveRule): Dna => ({ name, color: '#ffffff', cells: draw(...rows), ...(move ? { move } : {}) });
const EGG = dna('卵生', ['fsf', '^^^', 'eo.']), WOMB = dna('胎生', ['fsf', '^^^', 'wo.']);
const feed = (o: Life, rate = 1) => { o.energy = o.capacity * rate; };
/** 帳簿の収支。外から足したエネルギー extra を含めて、残っている量と合うか */
const gap = (w: LifeWorld, extra = 0) => { const l = w.ledger; return Math.abs(l.sun + l.placed + extra - l.upkeep - l.move - l.waste - l.decay - storedEnergy(w)); };
/** 集計を、体・卵・胎児から数え直す */
const recount = (w: LifeWorld) => w.species.map((s) => {
  const t = CELLS.map(() => 0), part = (n: number) => { for (let j = 0; j < n; j++) t[s.body.kind[s.body.order[j]]]++; };
  for (const o of w.list) if (o.dna === s.id) { for (let i = 0; i < s.body.n; i++) if (o.hp[i]) t[s.body.kind[i]]++; for (const f of o.wombs ?? []) part(f.count); }
  for (const e of w.eggs.values()) if (e.dna === s.id) part(e.count);
  return t;
});
/** 盤面と、個体・卵の位置が合っているか */
const checkGrid = (w: LifeWorld) => {
  let used = 0;
  for (const o of w.list) { const b = w.species[o.dna].body, g = b.rooted ? w.ground : w.surface; for (let i = 0; i < b.n; i++) if (o.hp[i]) { used++; expect(g[(o.y + b.ry[o.dir][i]) * w.width + o.x + b.rx[o.dir][i]]).toBe(o.slot + 1); } }
  for (const e of w.eggs.values()) { used++; expect((w.species[e.dna].body.rooted ? w.ground : w.surface)[e.y * w.width + e.x]).toBe(-e.id); }
  expect(w.ground.filter(Boolean).length + w.surface.filter(Boolean).length).toBe(used);
  w.species.forEach((s) => { expect(s.eggs).toBe([...w.eggs.values()].filter((e) => e.dna === s.id).length); expect(s.pop).toBe(w.list.filter((o) => o.dna === s.id).length); });
};
/** 1体だけを置き、満腹にして、卵を1つ産ませる */
const laidOne = (seed = 1) => { const w = small(seed); place(w, EGG, 48, 48, 1, 1); feed(w.list[0]); for (let i = 0; i < 40 && !w.eggs.size; i++) { feed(w.list[0]); stepWorld(w); } return w; };
const pregnant = (seed = 1, rows = ['fsf', '^^^', 'wo.']) => { const w = small(seed); place(w, dna('胎生', rows), 48, 48, 1, 1); for (let i = 0; i < 40 && !w.list[0].wombs; i++) { feed(w.list[0]); stepWorld(w); } return w; };

describe('設計と繁殖のしかた', () => {
  it('補助器官で決まり、外に面した生殖細胞の、上下左右のとなりだけではたらく', () => {
    const b = (...r: string[]) => compile(draw(...r));
    expect([b('fsf', '^^^', '.o.'), b('fsf', '^^^', 'eo.'), b('fsf', '^^^', 'wo.')].map((v) => [v.mode, v.vents])).toEqual([[DIRECT, 1], [LAYS, 1], [BEARS, 1]]);
    expect(b('e^.', '^o^').vents).toBe(0); // 斜め
    expect(b('p.p', 'oeo', 'p.p').vents).toBe(2); // 1つの卵に2つの生殖
    expect(b('eoe', '.p.')).toMatchObject({ vents: 1 }); // となり合う辺の数では増えない
    expect(b('.p.', 'poe', '.p.').vents).toBe(0); // 右の卵にさえぎられ、外に面していない
    expect(b('.ppp.', '.pep.', '..o..').vents).toBe(1); // 卵は体の中でもよい
    expect(b('oppe', 'o..o').ports.length).toBe(1); // となりに卵がない生殖は休む
    expect(traitsOf(draw('e^.', '^o^'), LIFE_DEFAULTS).warnings.join()).toContain('卵を、外に面した生殖細胞のとなり');
    expect(traitsOf(draw('oppe', 'o..o'), LIFE_DEFAULTS).warnings.join()).toContain('2個は、となりに卵がないため休みます');
  });
  it('卵と胎盤の両方を含む設計は、離れていても、放すことも試すことも開くこともできない', () => {
    const mix = dna('混合', ['eoppppow']);
    expect(designErrors(mix.cells).join()).toContain('併用できません');
    const w = small();
    expect(place(w, mix, 48, 48, 3, 9)).toBe(0);
    expect(w.species.length).toBe(0);
    expect(() => tryOut(takeSnapshot(w), mix, 0)).toThrow();
    expect(cleanCells(mix.cells)).toEqual(mix.cells); // 元の設計は消さない
    place(w, EGG, 48, 48, 1, 1);
    const raw = takeSnapshot(w) as { species: { cells: unknown }[] };
    raw.species[0].cells = mix.cells;
    expect(openSnapshot(raw)).toBeNull();
  });
  it('かえる大きさは、設計の約半分か、ふつうに生まれる大きさより1つ多い体', () => {
    for (const s of [...SAMPLES, ...BREED_SAMPLES]) {
      const b = compile(s.cells);
      expect(b.hatch).toBeGreaterThanOrEqual(b.seed);
      expect(b.hatch).toBeGreaterThanOrEqual(Math.min(b.n, Math.ceil(b.n / 2)));
      if (b.seed * 2 >= b.n) expect(b.hatch).toBe(Math.min(b.n, b.seed + 1));
    }
  });
  it('ためる量が足りないと、あといくつ要るかを出す。その分を足せば足りる', () => {
    const cells = draw('fsf', '^^^', 'eo.'), p = cleanParams({ eggShell: 20, seedEnergy: 0.5 }), f = forecast(cells, p, { plant: 0, meat: 0, corpse: 0 }), t = traitsOf(cells, p);
    expect(f.brood!.short).toBeGreaterThan(0);
    expect(t.warnings.join()).toContain('産卵にあと');
    const cap = t.capacity + f.brood!.short;
    expect(eggCost(compile(cells), p).total + cap * p.broodKeep).toBeCloseTo(cap, 6);
  });
});

describe('新しい器官のない世界', () => {
  // 第11回の変更を入れる前に、scripts/fingerprint.ts で取った記録
  const GOLD: [string, number, string[]][] = [
    ['old', 20, ['658ed8171aad534d', 'c218b658b67ba213']], ['showcase-13', 26, ['95dd159df99439ae', '93926832c6fc450e']],
    ['twilight', 12, ['a6f53a12ab17f10b', 'f812550fb008534d']], ['meadow', 3, ['96a69cb542016ef8', 'c4c3c185edb16086']],
  ];
  it.each(GOLD)('%s・シード%i は、変更前と完全に一致する', (id, seed, want) => {
    const sc = id === 'old' ? OLD_SHOWCASE : id === 'showcase-13' ? SHOWCASE_13 : findScenario(id), w = buildWorld(sc, cleanParams(sc.params), seed);
    expect(want.map(() => fingerprint(run(w, 1000)))).toEqual(want);
    expect(w.eggs.size).toBe(0);
  }, 60_000);
});

describe('卵生', () => {
  it('費用を一度だけ払い、親の蓄えを残し、決まった時間で、決まった大きさの子がかえる', () => {
    const w = small(), p = w.params, c = eggCost(compile(EGG.cells), p);
    place(w, EGG, 48, 48, 1, 1);
    const o = w.list[0];
    o.energy = c.total + o.capacity * p.broodKeep - 0.5;
    run(w, 30);
    expect(w.eggs.size).toBe(0); // 蓄えを割り込むなら産まない
    while (!w.eggs.size) { feed(o); stepWorld(w); }
    const e = [...w.eggs.values()][0], after = o.energy, laid = w.tick;
    expect(after).toBeGreaterThan(o.capacity - c.total - 1);
    expect(after).toBeGreaterThanOrEqual(o.capacity * p.broodKeep);
    expect(e).toMatchObject({ count: 1, hits: 2, parent: o.id });
    expect(w.species[0]).toMatchObject({ pop: 1, eggs: 1, births: 0 });
    o.dies = laid + 5; // 親が死んでも、卵は育つ
    while (w.eggs.size) { expect(w.tick - laid).toBeLessThan(c.time + 1); stepWorld(w); checkGrid(w); expect(w.species.map((s) => s.tally)).toEqual(recount(w)); }
    expect(w.tick - laid).toBe(c.time);
    expect(w.species[0]).toMatchObject({ pop: 1, eggs: 0, births: 1 });
    expect(w.list[0].count).toBe(w.species[0].body.hatch);
    expect(w.list[0].energy).toBeCloseTo(c.gift, 6);
    expect(w.list[0].parent).toBe(o.id);
    expect(w.events.some((v) => v.kind === 'extinct')).toBe(false);
  });
  it('卵だけになっても続いている扱いで、最後の卵を失うと絶滅する', () => {
    const w = laidOne(), s = w.species[0];
    w.list[0].dies = w.tick;
    stepWorld(w);
    expect([s.pop, s.eggs, lives(s)]).toEqual([0, 1, true]);
    expect(rank(w, 'dna', PRESETS[2].weights)).toMatchObject({ alive: [s], gone: [] });
    expect(w.events.filter((e) => e.kind === 'extinct').length).toBe(0);
    [...w.eggs.values()][0].yolk = 0.0001;
    stepWorld(w);
    expect(lives(s)).toBe(false);
    expect(s.brood.eggStarved).toBe(1);
    expect(w.events.filter((e) => e.kind === 'extinct').length).toBe(1);
    expect(totalTally(w).every((v) => v === 0)).toBe(true);
  });
  it('食べられた卵：割るまで2回、得るのは1細胞分だけで、収支が合う', () => {
    const w = small();
    place(w, dna('根', ['peo']), 48, 48, 1, 1);
    const plant = w.list[0];
    let extra = 0;
    while (!w.eggs.size) { extra += plant.capacity - plant.energy; feed(plant); stepWorld(w); }
    const e = [...w.eggs.values()][0], s = w.species[0], eater = dna('草食', ['gsg', '^o^']);
    let n = 0;
    while (!n) n = place(w, eater, e.x, e.y, 1, 1); // 動く生命は、地面の卵の上に立てる
    const o = w.list[w.list.length - 1];
    let shell = e.hits;
    for (let i = 0; i < 200 && s.brood.eggEaten + s.brood.hatched === 0; i++) { extra += o.capacity * 0.6 - o.energy; o.energy = o.capacity * 0.6; stepWorld(w); shell = Math.min(shell, e.hits); }
    expect(s.brood).toMatchObject({ laid: 1, eggEaten: 1, hatched: 0 });
    expect(shell).toBe(0);
    expect(gap(w, extra)).toBeLessThan(0.05);
    checkGrid(w);
  });
  it('かえる場所がなければ待ち、卵黄を使い切ると死ぬ。押し出しも重なりもしない', () => {
    const w = laidOne(), e = [...w.eggs.values()][0];
    for (let i = 0; i < w.surface.length; i++) if (!w.surface[i]) w.surface[i] = 1_000_000; // ほかの体で埋まっている代わり
    const time = eggCost(w.species[0].body, w.params).time;
    w.slots[999_999] = { ...w.list[0], dna: 0, kinds: w.list[0].kinds } as Life;
    w.list[0].dies = w.tick;
    run(w, time + 5);
    expect(w.eggs.size).toBe(1);
    expect(e.count).toBe(w.species[0].body.hatch);
    run(w, 600);
    expect(w.species[0]).toMatchObject({ eggs: 0, births: 0, brood: { eggStarved: 1 } });
  });
});

describe('胎生', () => {
  it('少しずつ払い、大人の体で生まれる。生まれた瞬間にDNA量もエネルギーも増えない', () => {
    const w = pregnant(), o = w.list[0], p = w.params, c = wombCost(w.species[0].body, p), from = w.tick;
    expect(o.wombs).toMatchObject([{ count: 1 }]);
    const start = w.ledger.sun + w.ledger.placed - w.ledger.upkeep - w.ledger.move - w.ledger.waste - w.ledger.decay - storedEnergy(w);
    let extra = start * -1;
    while (w.list.length === 1) {
      const add = o.capacity - o.energy; extra += add; feed(o);
      const before = [...w.species[0].tally], had = o.wombs?.[0]?.count ?? 0;
      stepWorld(w);
      expect(w.species.map((s) => s.tally)).toEqual(recount(w));
      if (w.species[0].pop > 1) { expect(had).toBe(w.species[0].body.n); expect(w.species[0].tally).toEqual(before); }
      expect(w.tick - from).toBeLessThan(c.time + 20);
    }
    const child = w.list[1];
    expect(o.wombs).toBeUndefined();
    expect(w.tick - from).toBeGreaterThanOrEqual(c.time - 1);
    expect(child.count).toBe(w.species[0].body.n);
    expect(child.energy).toBeCloseTo(c.gift, 5);
    expect(child.nextBirth).toBeGreaterThan(w.tick);
    expect(child.wombs).toBeUndefined();
    expect(gap(w, extra)).toBeLessThan(0.05);
    expect(w.species[0]).toMatchObject({ births: 1, pop: 2, brood: { conceived: 1, born: 1 } });
  });
  it('蓄えを割り込むと支払いを止め、食べると再開する。維持費は払い続ける', () => {
    const w = pregnant(), o = w.list[0], f = o.wombs![0], keep = o.capacity * w.params.wombKeep;
    o.energy = keep - 1;
    run(w, 10);
    expect([f.count, f.paid]).toEqual([1, f.paid]);
    const paid = f.paid;
    expect(fetusState(w, o, f)).toBe('hungry');
    expect(o.energy).toBeLessThan(keep - 1);
    for (let i = 0; i < 25; i++) { feed(o); stepWorld(w); }
    expect(f.count * 100 + f.paid).toBeGreaterThan(100 + paid);
    expect(fetusState(w, o, f)).toBe('growing');
  });
  it('胎盤が2つなら2体まで。残量が少ないときは同じ割合で分け、蓄えより下へは払わない', () => {
    const w = small();
    place(w, dna('双子', ['.ppp.', 'wo.ow']), 48, 48, 1, 1);
    const o = w.list[0], b = w.species[0].body;
    expect(b.organs.length).toBe(2);
    for (let i = 0; i < 900 && (o.wombs?.length ?? 0) < 2; i++) { feed(o); stepWorld(w); }
    expect(new Set(o.wombs!.map((f) => f.organ)).size).toBe(2);
    const keep = o.capacity * w.params.wombKeep, sum = () => o.wombs!.map((f) => f.count * 1000 + f.paid + f.gift);
    const before = sum();
    w.params.sun = 0;
    o.light = 0;
    o.energy = keep + o.upkeep * w.params.upkeep * 3 + 0.12;
    stepWorld(w);
    expect(o.energy).toBeGreaterThanOrEqual(keep - 1e-9);
    const got = sum().map((v, i) => v - before[i]);
    expect(got.every((v) => v > 0)).toBe(true);
  });
  it('胎盤をかじり取られると、その胎児だけを失う。親は生きていて、直接出生には変わらない', () => {
    // 牙のとなりに、根を張った胎生の体は置けない（層が違う）ので、草食に胎盤をかじらせる
    for (let seed = 1; ; seed++) {
      expect(seed).toBeLessThan(60);
      const w = small(seed), plant = dna('胎の草', ['ppppp', 'pwopp']);
      place(w, plant, 48, 48, 1, 1);
      const o = w.list[0], s = w.species[0];
      let extra = 0;
      const top = (v: Life, r: number) => { extra += v.capacity * r - v.energy; feed(v, r); };
      while (!o.wombs) { top(o, 1); stepWorld(w); }
      place(w, dna('草食', ['g', '^', 'o']), 48, 50, 2, 4);
      while (!s.brood.lostOrgan && !o.dead && w.list.length > 1 && w.tick < 200) { for (const v of w.list) if (v !== o) top(v, 0.6); stepWorld(w); }
      if (!s.brood.lostOrgan || o.dead) continue;
      expect(o.wombs).toBeUndefined();
      expect(s.brood).toMatchObject({ conceived: 1, lostOrgan: 1, lostParent: 0 });
      expect(s.births).toBe(0);
      expect(w.species.map((v) => v.tally)).toEqual(recount(w));
      expect(gap(w, extra)).toBeLessThan(0.1);
      return;
    }
  });
  it('親が死ぬと胎児も失い、残った栄養は死骸に1度だけ移る', () => {
    const w = pregnant(), o = w.list[0];
    for (let i = 0; i < 60; i++) { feed(o); stepWorld(w); }
    const lost = w.species[0].brood;
    o.dies = w.tick;
    const before = storedEnergy(w), waste = w.ledger.waste + w.ledger.upkeep;
    stepWorld(w);
    expect(lost).toMatchObject({ lostParent: 1, lostOrgan: 0, born: 0 });
    expect(before - storedEnergy(w)).toBeCloseTo(w.ledger.waste + w.ledger.upkeep - waste, 3);
    expect(totalTally(w).every((v) => v === 0)).toBe(true);
    expect(w.species[0].births).toBe(0);
  });
  it('生殖口だけを失うと出産を待ち、治ると産む。空きがなくても待ち、費用を払い直さない', () => {
    const w = pregnant(), o = w.list[0], b = w.species[0].body;
    for (let i = 0; i < 400 && !(o.wombs?.[0]?.count === b.n && o.wombs[0].gift > wombCost(b, w.params).gift - 0.6); i++) { feed(o); stepWorld(w); }
    const f = o.wombs![0];
    f.gift = wombCost(b, w.params).gift;
    const port = b.ports[0], at = (o.y + b.ry[o.dir][port]) * w.width + o.x + b.rx[o.dir][port];
    w.surface[at] = 0; o.hp[port] = 0; o.count--; w.species[0].mass--; w.species[0].tally[6]--;
    o.energy = o.capacity * 0.25; // 治すには足りない
    stepWorld(w);
    expect(fetusState(w, o, f)).toBe('port');
    run(w, 8);
    expect([w.list.length, f.count, o.wombs!.length]).toEqual([1, b.n, 1]);
    for (let i = 0; i < 60 && w.list.length === 1; i++) { feed(o); stepWorld(w); }
    expect(w.list.length).toBe(2);
  });
});

describe('いつ動くか', () => {
  const at = (w: LifeWorld) => w.list.map((o) => [o.x, o.y]);
  it('空腹時：75%で休み、50%で動き始め、間では直前の状態を続ける。休んでも維持費は払う', () => {
    const w = small();
    place(w, dna('空腹', ['gsg', '^o^'], 'hungry'), 48, 48, 1, 1);
    const o = w.list[0];
    o.nextBirth = 1e9;
    stepWorld(w);
    expect(holding(w, o)).toBe(false); // 70%で始まる
    o.energy = o.capacity * 0.9; stepWorld(w);
    expect(holding(w, o)).toBe(true);
    const p = at(w), e = o.energy, move = w.ledger.move;
    run(w, 10);
    expect([at(w), w.ledger.move]).toEqual([p, move]);
    expect(o.energy).toBeLessThan(e);
    o.energy = o.capacity * 0.6; stepWorld(w);
    expect(holding(w, o)).toBe(true);
    const v = openSnapshot(takeSnapshot(w))!; // 休んだまま保存しても、続きが同じ
    for (const x of [w, v]) { run(x, 5); x.list[0].energy = x.list[0].capacity * 0.49; run(x, 60); }
    expect(fingerprint(v)).toBe(fingerprint(w));
    expect(holding(w, o)).toBe(false);
    expect(at(w)).not.toEqual(p);
    expect(Math.abs(o.x - p[0][0]) + Math.abs(o.y - p[0][1])).toBeLessThan(60 * 0.32 + 2); // 止まっていた分を飛び出さない
    o.energy = o.capacity * 0.6; stepWorld(w);
    expect(holding(w, o)).toBe(false);
  });
  it('食料感知時：見えている間だけ動く。感覚を失うと、ふつうに歩く', () => {
    const w = small();
    place(w, dna('待つ', ['gsg', '^o^'], 'food'), 48, 48, 1, 1);
    const o = w.list[0], b = w.species[0].body, p = at(w);
    o.nextBirth = 1e9;
    run(w, 60);
    expect(at(w)).toEqual(p);
    place(w, findSample('moss'), o.x + 8, o.y, 12, 3);
    run(w, 60);
    expect(at(w)).not.toEqual(p);
    const lone = small();
    place(lone, dna('待つ', ['gsg', '^o^'], 'food'), 48, 48, 1, 1);
    const q = lone.list[0], eye = b.kind.indexOf(5), start = at(lone);
    lone.surface[(q.y + b.ry[q.dir][eye]) * lone.width + q.x + b.rx[q.dir][eye]] = 0;
    q.hp[eye] = 0; q.count--; q.eyes = []; q.energy = 4; q.nextBirth = 1e9;
    run(lone, 30);
    expect(at(lone)).not.toEqual(start);
  });
  it('条件が違えば別の系統で、子も引き継ぐ。常時と未指定は同じ。使えない条件は常時になる', () => {
    const w = small(), d = findSample('hopper');
    for (const move of [undefined, 'always', 'hungry', 'food'] as const) place(w, { ...d, ...(move ? { move } : {}) }, 48, 48, 1, 30);
    expect(w.species.map((s) => s.move)).toEqual([undefined, 'hungry', 'food']);
    expect(w.species[0].placed).toBe(2);
    expect(openSnapshot(takeSnapshot(w))!.species.map((s) => s.move)).toEqual([undefined, 'hungry', 'food']);
    expect(moveOf(dna('目なし', ['g^o'], 'food'))).toBe('always');
    expect(moveOf(dna('目なし', ['g^o'], 'hungry'))).toBe('hungry');
    expect(moveOf(dna('植物', ['po'], 'hungry'))).toBe('always');
  });
});

describe('混ざった世界', () => {
  const crowd = (seed: number) => {
    const w = buildWorld(OLD_SHOWCASE, cleanParams({}), seed);
    const all: Dna[] = [EGG, WOMB, dna('卵の草食', ['gsg', '^oe', '^..']), dna('胎の草食', ['gsg', '^ow', '^..'], 'hungry'), dna('卵の草', ['ep', 'op']), dna('胎の草', ['wp', 'op']), dna('待つ牙', ['fsf', '^^^', '.o.'], 'food')];
    for (const d of all) for (let g = 0; g < 5; g++) place(w, d, 20 + w.rng.int(w.width - 40), 20 + w.rng.int(w.height - 40), 6, 14);
    return w;
  };
  it('盤面・集計・収支が合い続け、途中で保存して開いても続きが同じになる', () => {
    const w = crowd(5);
    let v: LifeWorld | null = null;
    for (let i = 0; i < 12; i++) {
      run(w, 100);
      if (v) run(v, 100);
      checkGrid(w);
      expect(w.species.map((s) => s.tally)).toEqual(recount(w));
      expect(w.species.map((s) => s.mass)).toEqual(recount(w).map((t) => t.reduce((a, b) => a + b, 0)));
      expect(gap(w)).toBeLessThan(1);
      for (const s of w.species) { const b = s.brood, wombs = w.list.reduce((a, o) => a + (o.dna === s.id ? o.wombs?.length ?? 0 : 0), 0); expect(b.laid).toBe(b.hatched + b.eggEaten + b.eggStarved + s.eggs); expect(b.conceived).toBe(b.born + b.lostParent + b.lostOrgan + wombs); if (s.body.mode !== DIRECT) expect(s.births).toBe(b.hatched + b.born); }
      if (i === 5) { v = openSnapshot(takeSnapshot(w)); expect(v!.eggs.size + v!.list.filter((o) => o.wombs).length).toBeGreaterThan(5); }
    }
    expect(fingerprint(v!)).toBe(fingerprint(w));
    expect([...v!.eggs.values()]).toEqual([...w.eggs.values()]);
    const sum = (k: 'hatched' | 'born' | 'eggEaten' | 'lostParent' | 'lostOrgan') => w.species.reduce((a, s) => a + s.brood[k], 0);
    for (const k of ['hatched', 'born', 'eggEaten', 'lostParent', 'lostOrgan'] as const) expect(sum(k), k).toBeGreaterThan(0);
  }, 60_000);
  it('親に残す量は、産卵と妊娠で別。分かれる前の保存は、当時の値のまま続ける', () => {
    expect([LIFE_DEFAULTS.broodKeep, LIFE_DEFAULTS.wombKeep]).toEqual([0.2, 0.5]);
    const w = pregnant(), s = structuredClone(takeSnapshot(w)) as { rest: { params: Record<string, number> } };
    expect(openSnapshot(s)!.params.wombKeep).toBe(0.5);
    delete s.rest.params.wombKeep;
    expect(openSnapshot(s)!.params.wombKeep).toBe(0.2);
  });
  it('第10回の形の保存は、卵や胎盤を足さずに開け、続きが同じになる', () => {
    const w = run(buildWorld(findScenario('showcase'), cleanParams({}), 9), 200), raw = takeSnapshot(w) as { rest: Record<string, unknown> & { list: Record<string, unknown>[] }; species: Record<string, unknown>[] };
    delete raw.rest.eggs; delete raw.rest.nextEgg; delete raw.rest.rules;
    for (const o of raw.rest.list) { delete o.parent; o.kinds = (o.kinds as Uint8Array).slice(0, 9); }
    for (const s of raw.species) { delete s.eggs; delete s.brood; s.tally = (s.tally as number[]).slice(0, 9); (s.history as { cells: number[][] }).cells = (s.history as { cells: number[][] }).cells.map((t) => t.slice(0, 9)); }
    const v = openSnapshot(raw)!;
    expect(v.rules).toBe(10);
    expect(v.species.map((s) => s.tally)).toEqual(w.species.map((s) => s.tally));
    expect(dnaOf(v.species[0].history.cells[0], PRESETS[2].weights)).toBeGreaterThan(0);
    expect(fingerprint(run(v, 300))).toBe(fingerprint(run(w, 300)));
  }, 30_000);
  it('卵と胎盤の点は生殖と同じ。前の保存に点がなければ、その人の生殖の点を使う', () => {
    for (const { weights: x } of PRESETS) expect([x.egg, x.womb]).toEqual([x.gonad, x.gonad]);
    const { egg: _e, womb: _w, ...old } = PRESETS[1].weights;
    void _e; void _w;
    expect(cleanWeights(old)).toEqual(PRESETS[1].weights);
  });
  it('試しは、始めた数・独立した数・まだ途中の数を分けて数える', () => {
    const w = run(buildWorld(findScenario('showcase'), cleanParams({}), 9), 100), t = tryOut(takeSnapshot(w), dna('胎生', ['fsf', '^^^', 'wo.']), 0);
    expect(t.begun).toBe(t.births + t.inside + t.lost);
    expect(t.births).toBeGreaterThan(0);
  }, 30_000);
  it('子育ての観察：最初の260ステップで、卵がかえり、大人の体の子が生まれる', () => {
    const sc = findScenario('nursery'), w = buildWorld(sc, cleanParams(sc.params), sc.seed), t = w.tick;
    while (w.tick < t + 260) stepWorld(w);
    const of = (n: string) => w.species.find((s) => s.name === n)!;
    expect(of('卵生ギツネ').brood.hatched).toBeGreaterThan(0);
    expect(of('胎生ギツネ').brood.born).toBeGreaterThan(0);
    expect(of('直生ギツネ').births).toBeGreaterThan(0);
  });
});
