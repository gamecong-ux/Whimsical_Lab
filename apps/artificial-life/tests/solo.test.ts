import { describe, expect, it } from 'vitest';
import { designKey, type Dna } from '../src/life/dna.ts';
import { LIFE_DEFAULTS } from '../src/life/params.ts';
import { buildWorld, findScenario } from '../src/life/scenarios.ts';
import { tryOut } from '../src/life/forecast.ts';
import { openSnapshot, takeSnapshot } from '../src/life/snapshot.ts';
import { buildStage, dnaNow, GOAL, judge, launch, pointsOf, releaseCount, SHOW, stageParams, standing, startRace, wild, type Race } from '../src/life/solo.ts';
import { findStage, STAGES } from '../src/life/stages.ts';
import { addSpecies, createWorld, lives, place, stepWorld, type LifeWorld } from '../src/life/world.ts';
import { cleanRecords, withResult } from '../src/life-ui/solo-store.ts';
import { uniqueName } from '../src/life-ui/store.ts';

const sheep: Dna = { ...wild('sheep'), name: 'ヒツジ', color: '#ffffff', mine: true };
/** 2系統だけの、止めたままの世界。tally を直に書きかえて順位を作る */
function duel(): { w: LifeWorld; race: Race; set: (own: number, other: number) => void } {
  const w = createWorld({ ...LIFE_DEFAULTS, width: 96, height: 96 }, 1);
  place(w, wild('sheep'), 24, 24, 3, 8);
  const own = addSpecies(w, { ...sheep, name: '自作' });
  place(w, { ...sheep, name: '自作' }, 70, 70, 3, 8);
  const race = startRace(w, own);
  const fill = (id: number, n: number) => { w.species[id].tally.fill(0); w.species[id].tally[1] = n; };
  return { w, race, set: (a, b) => { fill(own, a); fill(0, b); } };
}
const run = (w: LifeWorld, r: Race, n: number) => { for (let i = 0; i < n; i++) { w.tick++; judge(w, r); } };
/** 世界の今の中身を、比べられる形にする */
const print = (w: LifeWorld) => JSON.stringify([w.tick, w.list.map((o) => [o.id, o.dna, o.x, o.y, o.dir, o.energy, o.count]), w.species.map((s) => [s.name, s.tally, s.births])]);

describe('首位の累計', () => {
  it('400＋中断＋600で達成する。落ちている間は増えず、減りもしない', () => {
    const { w, race, set } = duel();
    set(5, 3); run(w, race, 400);
    expect(race.total).toBe(400);
    set(2, 3); run(w, race, 777);
    expect([race.total, race.rank, race.state]).toEqual([400, 2, 'run']);
    set(5, 3); run(w, race, 599);
    expect([race.total, race.state]).toEqual([999, 'run']);
    run(w, race, 1);
    expect([race.total, race.state, race.end, race.first]).toEqual([GOAL, 'clear', 1777, 1]);
  });
  it('達成は一度だけで、そのあと進めても記録は動かない', () => {
    const { w, race, set } = duel();
    set(5, 3); run(w, race, 1000);
    const at = { ...race };
    run(w, race, 500); set(0, 9); run(w, race, 5);
    expect(race).toEqual(at);
  });
  it('同率の首位も数え、同率だと分かる', () => {
    const { w, race, set } = duel();
    set(4, 4); run(w, race, 3);
    expect([race.total, race.rank, race.tie]).toEqual([3, 1, true]);
  });
  it('丸めた表示が同じでも、0.05点の差を見分ける', () => {
    const { w, race } = duel(), shell = w.species[0].tally.length; // 下で最小の点の細胞を探す
    const unit = Array.from({ length: shell }, (_, i) => pointsOf(w.species[0].tally.map((_v, k) => (k === i ? 1 : 0)))), small = unit.indexOf(1);
    expect(small).toBeGreaterThanOrEqual(0); // 光合成か殻。0.05点
    for (const s of w.species) { s.tally.fill(0); s.tally[1] = 5000; }
    w.species[0].tally[small] = 1;
    run(w, race, 1);
    expect([race.total, race.rank, race.tie]).toEqual([0, 2, false]);
    w.species[race.own].tally[small] = 1;
    run(w, race, 1);
    expect([race.total, race.rank, race.tie]).toEqual([1, 1, true]);
  });
  it('全員のDNA量が0なら、同じ値でも数えない', () => {
    const { w, race, set } = duel();
    set(0, 0); run(w, race, 10);
    expect(race.total).toBe(0);
  });
  it('放した直後の時点0は数えない', () => {
    const { w, race, set } = duel();
    set(5, 1);
    const fresh = startRace(w, race.own);
    expect([fresh.total, fresh.rank, fresh.first]).toEqual([0, 1, null]);
  });
  it('自分の系統が絶えたら、累計を残したまま終わる', () => {
    const { w, race, set } = duel();
    set(5, 3); run(w, race, 250);
    w.species[race.own].pop = 0;
    expect(lives(w.species[race.own])).toBe(false);
    run(w, race, 10);
    expect([race.state, race.total, race.end]).toEqual(['extinct', 250, 251]);
  });
});

describe('自分の系統', () => {
  it('同じ形・同じ名前の野生がいても、別の系統として数える', () => {
    const s = findStage('tiger-ground')!, w = buildStage(s), before = w.species.find((v) => v.name === 'ヒツジ')!;
    const dna = uniqueName(sheep, w.species.filter((v) => !v.mine));
    expect(dna.name).not.toBe('ヒツジ');
    expect(designKey(dna.cells)).toBe(designKey(before.cells));
    const had = [...before.tally], { race } = launch(w, dna, 164, 104)!;
    expect(race.own).not.toBe(before.id);
    expect(before.tally).toEqual(had);
    expect(w.species[race.own].pop).toBe(releaseCount(dna.cells));
    expect(() => launch(buildStage(s), sheep, 164, 104)).toThrow();
  });
  it('放した個体がすべて死んでも、子孫が生きていれば続く', () => {
    const w = buildStage(STAGES[0]), { race } = launch(w, { ...sheep, name: '自作' }, 108, 68)!, first = Math.max(...w.list.map((o) => o.id));
    while (w.list.some((o) => o.dna === race.own && o.id <= first) && w.tick < 9000) { stepWorld(w); if (race.state === 'run') judge(w, race); }
    const kids = w.list.filter((o) => o.dna === race.own);
    expect(kids.length).toBeGreaterThan(0);
    expect(race.state).not.toBe('extinct');
    expect(race.total).toBeGreaterThan(0);
  });
  it('放す数は120細胞ぶんで、1〜20体に収まる', () => {
    const n = (k: number) => releaseCount(Array.from({ length: k }, () => wild('moss').cells[0]));
    expect([n(3), n(6), n(7), n(13), n(100), n(144)]).toEqual([20, 20, 17, 9, 1, 1]);
  });
  it('使えない設計や、置けない場所では始まらない', () => {
    const w = buildStage(STAGES[0]);
    expect(launch(w, { ...sheep, name: 'から', cells: [] }, 60, 60)).toBeNull();
    expect(launch(w, { ...sheep, name: '遠く' }, -500, -500)).toBeNull();
  });
});

describe('ステージ', () => {
  it('6面あり、番号と難しさが順に並び、特徴は2つまで', () => {
    expect(STAGES.map((s) => [s.no, s.stars])).toEqual([1, 2, 3, 4, 5, 6].map((n) => [n, n]));
    for (const s of STAGES) expect(s.traits.length).toBeLessThanOrEqual(2);
  });
  it('05は、いまの「はじまりの大地」とまったく同じ世界になる', () => {
    expect(print(buildStage(findStage('first-land')!))).toBe(print(buildWorld(findScenario('showcase'), stageParams(findStage('first-land')!), 26)));
    expect(SHOW.seed).toBe(26);
  });
  it('どの面も、作り直すと同じ始まりになる', () => { for (const s of STAGES) expect(print(buildStage(s))).toBe(print(buildStage(s))); }, 30000);
  it('環境は挑戦中に変わらず、ほかの面や標準値にも漏れない', () => {
    const base = JSON.stringify(LIFE_DEFAULTS), show = JSON.stringify(SHOW), all = STAGES.map((s) => JSON.stringify(stageParams(s)));
    const s = findStage('twilight-wood')!, w = buildStage(s), { race } = launch(w, { ...sheep, name: '自作' }, 172, 108)!, at = JSON.stringify(w.params);
    for (let i = 0; i < 200; i++) { stepWorld(w); judge(w, race); }
    expect(JSON.stringify(w.params)).toBe(at);
    w.params.sun = 9; // 世界の側を書きかえても、定義は変わらない
    expect(STAGES.map((v) => JSON.stringify(stageParams(v)))).toEqual(all);
    expect([JSON.stringify(LIFE_DEFAULTS), JSON.stringify(SHOW)]).toEqual([base, show]);
  });
  it('再挑戦は、同じ始まり・累計0から、同じ成り行きになる', () => {
    const play = () => { const w = buildStage(STAGES[1]), { race } = launch(w, { ...sheep, name: '自作' }, 260, 70)!; const zero = race.total; for (let i = 0; i < 300; i++) { stepWorld(w); judge(w, race); } return [zero, print(w), JSON.stringify(race)]; };
    const a = play();
    expect(a[0]).toBe(0);
    expect(play()).toEqual(a);
  });
});

describe('進め方によらない', () => {
  it('判定は世界を変えず、まとめて進めても同じステップで止まる', () => {
    const play = (chunk: number, judged = true) => {
      const w = buildStage(STAGES[0]), { race } = launch(w, { ...sheep, name: '自作' }, 108, 68)!;
      while (race.state === 'run') for (let i = 0; i < chunk; i++) { stepWorld(w); if (judge(w, race) !== 'run') break; }
      const end = w.tick, plain = buildStage(STAGES[0]);
      if (judged) return { race, print: print(w), end };
      launch(plain, { ...sheep, name: '自作' }, 108, 68);
      while (plain.tick < end) stepWorld(plain);
      return { race, print: print(plain), end };
    };
    const slow = play(1), fast = play(500);
    expect(slow.race.total).toBe(GOAL);
    expect(fast).toEqual(slow);
    expect(play(1, false).print).toBe(slow.print); // 判定しない世界と同じ＝乱数を使っていない
  }, 60000);
  it('「今の世界で試す」は写しで行い、累計も世界も変えない', () => {
    const w = buildStage(STAGES[0]), { race } = launch(w, { ...sheep, name: '自作' }, 108, 68)!, at = [print(w), JSON.stringify(race)];
    tryOut(takeSnapshot(w), { ...sheep, name: '試し' }, 0, () => {}, 200);
    expect([print(w), JSON.stringify(race)]).toEqual(at);
    expect(openSnapshot(takeSnapshot(w))).not.toBeNull();
  });
  it('DNA量は、生きている体の細胞から数えた値と一致する', () => {
    const w = buildStage(STAGES[3]), { race } = launch(w, { ...sheep, name: '自作' }, 264, 100)!;
    for (let i = 0; i < 120; i++) { stepWorld(w); judge(w, race); }
    const b = w.species[race.own].body, hand = w.species[race.own].tally.map(() => 0);
    for (const o of w.list) if (o.dna === race.own) for (let i = 0; i < b.n; i++) if (o.hp[i]) hand[b.kind[i]]++;
    expect(pointsOf(hand)).toBe(pointsOf(w.species[race.own].tally));
    expect(dnaNow(w, race.own) * 20).toBeCloseTo(pointsOf(hand), 6);
    expect(race.rank).toBe(standing(w, race.own).rank);
  });
});

describe('記録', () => {
  const race = (total: number, state: Race['state'], end: number): Race => ({ own: 0, from: 0, total, rank: 1, tie: false, first: 1, bestRank: 1, bestShare: 10, state, end });
  it('悪い結果では消えず、速いクリアだけが最短を塗りかえる', () => {
    let r = withResult({}, 'moss-field', race(642, 'extinct', 900), sheep, 1, 2, 17);
    expect(r['moss-field']).toEqual({ best: 642 });
    r = withResult(r, 'moss-field', race(1000, 'clear', 3000), sheep, 5, 6, 17);
    r = withResult(r, 'moss-field', race(10, 'extinct', 50), { ...sheep, name: '別' }, 1, 2, 17);
    r = withResult(r, 'moss-field', race(1000, 'clear', 4000), { ...sheep, name: '遅い' }, 1, 2, 17);
    expect([r['moss-field'].best, r['moss-field'].clear!.steps, r['moss-field'].clear!.dna.name, r['moss-field'].clear!.x]).toEqual([1000, 3000, 'ヒツジ', 5]);
    r = withResult(r, 'moss-field', race(1000, 'clear', 2000), { ...sheep, name: '速い' }, 1, 2, 17);
    expect(r['moss-field'].clear!.dna.name).toBe('速い');
  });
  it('保存した記録を読み戻せる。壊れた部分だけを捨てる', () => {
    const r = withResult({}, 'great-valley', race(1000, 'clear', 2122), sheep, 260, 70, 17);
    const back = cleanRecords(JSON.parse(JSON.stringify({ version: 1, stages: r })));
    expect([back['great-valley'].best, back['great-valley'].clear!.steps, designKey(back['great-valley'].clear!.dna.cells)]).toEqual([1000, 2122, designKey(sheep.cells)]);
    expect(cleanRecords({ stages: { 'great-valley': { best: 9999, clear: { steps: 3 } }, 'no-such': { best: 5 }, 'moss-field': 7 } })).toEqual({ 'great-valley': { best: 1000 }, 'moss-field': { best: 0 } });
    for (const bad of [null, 3, 'x', [], { stages: [] }]) expect(cleanRecords(bad)).toEqual({});
  });
});
