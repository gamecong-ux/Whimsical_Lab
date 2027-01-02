import { beforeEach, describe, expect, it } from 'vitest';
import { designKey, moveOf, traitsOf, type Dna } from '../src/life/dna.ts';
import { FEATURES } from '../src/life/features.ts';
import { forecast, tryOut } from '../src/life/forecast.ts';
import { cleanParams, LIFE_DEFAULTS as P } from '../src/life/params.ts';
import { draw, findSample } from '../src/life/samples.ts';
import { buildWorld, findScenario, SCENARIOS, SHEEP, starterOf, startersIn } from '../src/life/scenarios.ts';
import { openSnapshot, takeSnapshot } from '../src/life/snapshot.ts';
import { DEFAULT_WEIGHTS as W, dnaOf, PRESETS, tallyCells } from '../src/life/score.ts';
import { axesOf, changeOf, gradeText, isOver, TYPICAL } from '../src/life/stats.ts';
import { place, RULES, stepWorld, type LifeWorld } from '../src/life/world.ts';
import { TOPICS } from '../src/life-ui/rules.ts';
import { favKey, isFav, loadSaved, MOVES_KEPT, recordRelease, released, save, SHOWN, toggleFav, uniqueName } from '../src/life-ui/store.ts';
import { fingerprint } from '../scripts/fingerprint.ts';
import { sets } from '../scripts/move-plan.ts';
import { start } from '../scripts/starter.ts';

const now = findScenario('showcase'), KEY = 'artificial-life:biosphere:v2';
const make = (name: string, rows: string[], more: Partial<Dna> = {}): Dna => ({ name, color: '#abcdef', cells: draw(...rows), mine: true, ...more });
const run = (w: LifeWorld, n: number) => { for (let i = 0; i < n; i++) stepWorld(w); return w; };
const small = (seed = 3) => buildWorld({ ...findScenario('meadow'), lead: undefined }, cleanParams({ width: 96, height: 96 }), seed);
const withMoves = <T>(f: () => T): T => { FEATURES.moves = true; try { return f(); } finally { FEATURES.moves = false; } };
const axis = (cells: Dna['cells'], id: string) => axesOf(cells, P, W).find((a) => a.id === id)!;

describe('ステータスの6つの指標', () => {
  it('見積もり・出生判定・DNA集計と同じ値で、初期生物は10段階に収まる', () => {
    for (const d of startersIn(now)) {
      const t = traitsOf(d.cells, P), f = forecast(d.cells, P, TYPICAL), a = axesOf(d.cells, P, W);
      expect(a.map((v) => v.id)).toEqual(['dna', 'breed', 'endure', 'speed', 'size', 'feed']);
      expect(a.map((v) => v.value)).toEqual([dnaOf(tallyCells(d.cells), W), t.birth + f.child!.full, f.adult, t.speed, d.cells.length, f.meals.reduce((s, m) => s + m.gain * m.max, 0)]);
      for (const v of a) expect([d.name, v.id, v.grade! >= 0 && v.grade! <= 10]).toEqual([d.name, v.id, true]);
    }
    const grades = (id: string) => axesOf(starterOf(now)(id).cells, P, W).map(gradeText).join(' ');
    expect([axesOf(SHEEP.cells, P, W).map(gradeText).join(' '), grades('tiger')]).toEqual(['3 5 4 2 4 4', '9 1 8 6 9 8']);
    expect([axis(SHEEP.cells, 'speed').text, axis(SHEEP.cells, 'size').text]).toEqual(['0.14マス', '7細胞']);
  });
  it('どの数え方でも、初期生物のDNA量は目盛りに収まる。すべて0点でも壊れない', () => {
    for (const { weights } of PRESETS) for (const d of startersIn(now)) expect(isOver(axesOf(d.cells, P, weights)[0])).toBe(false);
    const zero = Object.fromEntries(Object.keys(W).map((k) => [k, 0])) as typeof W;
    expect(axesOf(SHEEP.cells, P, zero)[0]).toMatchObject({ value: 0, grade: 0 });
  });
  it('殻1個を運動にかえると変化が出て、戻すと消える', () => {
    const base = axesOf(SHEEP.cells, P, W), cells = SHEEP.cells.map((c, i) => (i === 0 ? { ...c, kind: 'motor' as const } : c)), next = axesOf(cells, P, W);
    expect(SHEEP.cells[0].kind).toBe('shell');
    const diff = next.map((a, i) => changeOf(a, base[i]));
    expect([diff[0][0], diff[3][0], diff[4], diff[5]]).toEqual(['+', '+', '', '']);
    expect(axesOf(SHEEP.cells, P, W).map((a, i) => changeOf(a, base[i])).join('')).toBe('');
  });
  it('繁殖しやすさは、必要なエネルギーが少ないほど高い', () => {
    const list = startersIn(now).map((d) => axis(d.cells, 'breed')).sort((a, b) => a.value! - b.value!);
    for (let i = 1; i < list.length; i++) expect(list[i].grade!).toBeLessThanOrEqual(list[i - 1].grade!);
  });
  it('食事量は、口を足すと増え、口がなければ0。混ぜると専門より減る', () => {
    const feed = (...rows: string[]) => axis(draw(...rows), 'feed').value!;
    expect([feed('p', 'o'), axis(draw('p', 'o'), 'feed').text]).toEqual([0, '口がない']);
    expect(feed('ggg', '^o^')).toBeCloseTo(feed('gs.', '^o^') * 3);
    expect(feed('gf', '^o')).toBeLessThan(feed('gs', '^o') + feed('fs', '^o'));
  });
  it('計算できないときは「—」と理由。0は0のまま。目盛りを超えたら実数を残す', () => {
    expect(axesOf([], P, W).every((a) => a.value === null && a.grade === null && a.text === '—' && gradeText(a) === '—' && a.why)).toBe(true);
    expect([axis(draw('po'), 'speed').value, gradeText(axis(draw('po'), 'speed'))]).toEqual([0, '0']);
    expect([axis(draw('gs', '^.'), 'breed').value, axis(draw('gs', '^.'), 'breed').why]).toEqual([null, '子を産めない']);
    const split = draw('g.o'); expect([axis(split, 'speed').value, axis(split, 'size').value]).toEqual([null, 2]);
    const big = axis(draw('gggggg', 'gggggg', 'gggggg', 'gggggg', '^^^^^o'), 'size'); expect([gradeText(big), big.text]).toEqual(['10+', '30細胞']);
  });
});

describe('初期生物・放したDNA・お気に入り', () => {
  const box = new Map<string, string>(); let full = false;
  beforeEach(() => { box.clear(); full = false; Object.assign(globalThis, { localStorage: { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => { if (full) throw new Error('空きがない'); box.set(k, v); } } }); });
  const first = make('はじめ', ['gsg', '^o^']);
  it('初期生物は「はじまりの大地」の定義から15種を1件ずつ作る', () => {
    const list = startersIn(now), w = buildWorld(now, cleanParams({}), 26);
    expect(list).toHaveLength(15);
    for (const s of w.species) { const d = list.find((v) => v.name === s.name)!; expect([d.color, designKey(d.cells)]).toEqual([s.color, designKey(s.cells)]); }
    expect(list.find((d) => d.name === 'カケギツネ')!.cells).toHaveLength(7);
    expect(list.find((d) => d.name === 'オオトラ')!.cells).toHaveLength(18);
  });
  it('放したDNAは新しい順に12件。元の記録は消えず、放し直すと先頭に移る', () => {
    let mine: Dna[] = [];
    for (let i = 0; i < 45; i++) mine = recordRelease(mine, make(`種${i}`, ['gsg', '^o^']));
    expect([mine.length, released(mine).length, released(mine)[0].name]).toEqual([45, SHOWN, '種44']);
    mine[2].bests = { D2: 12 };
    mine = recordRelease(mine, make('種2', ['gsg', '^o^']));
    expect([mine.length, released(mine)[0].name, released(mine)[0].bests]).toEqual([45, '種2', { D2: 12 }]);
  });
  it('同じ名前の別DNAは番号で分け、同じ形でも名前が違えばまとめない', () => {
    const a = make('ア', ['gsg', '^o^']), b = make('ア', ['gsg', 'ho^']), two = uniqueName(b, [a]);
    expect([uniqueName(a, [a]).name, two.name]).toEqual(['ア', 'ア 2']);
    expect(released(recordRelease(recordRelease(recordRelease([], a), two), { ...a, name: 'イ' })).map((d) => d.name)).toEqual(['イ', 'ア 2', 'ア']);
  });
  it('お気に入りは登録した時点の写し。履歴の12件から外れても、開き直しても残る', () => {
    const s = loadSaved(first), pet = make('お気に', ['gsg', '^o^']);
    s.favs = toggleFav(s.favs, pet);
    s.favs = toggleFav(s.favs, SHEEP);
    for (let i = 0; i < 14; i++) s.mine = recordRelease(s.mine, i ? make(`種${i}`, ['gsg', '^o^']) : pet);
    pet.cells[0].kind = 'shell';
    expect([isFav(s.favs, pet), released(s.mine).some((d) => d.name === 'お気に')]).toEqual([false, false]);
    s.base = SHEEP; s.draft = { ...first, name: '下書き' }; s.chart = 'hex'; s.shelf = 'fav'; s.arrange.wide = 'column';
    expect(save(s)).toBe(true);
    const again = loadSaved(first);
    expect(again.favs.map((d) => [d.name, d.cells[0].kind, d.mine])).toEqual([['ヒツジ', 'shell', undefined], ['お気に', 'graze', true]]);
    expect(favKey(again.favs[0])).toBe(favKey(SHEEP));
    expect([again.base!.name, again.draft.name, again.chart, again.shelf, again.arrange, again.mine.length]).toEqual(['ヒツジ', '下書き', 'hex', 'fav', { wide: 'column', narrow: null }, 14]);
    expect([toggleFav(again.favs, SHEEP).length, again.mine.length]).toEqual([1, 14]);
  });
  it('保存できなければ false を返す', () => { const s = loadSaved(first); full = true; expect(save(s)).toBe(false); });
  it('前の版の保存は、動く条件だけを外して読む。新しく保存しても条件は戻らない', () => {
    box.set(KEY, JSON.stringify({ scenario: 'showcase', seed: 26, mine: [make('待つ', ['fsf', '^^^', '.o.'], { move: 'food' }), make('休む', ['gsg', '^o^'], { move: 'hungry' })], draft: make('下書き', ['fsf', '^^^', '.o.'], { move: 'food' }) }));
    const raw = box.get(KEY), s = loadSaved(first);
    expect([s.mine.map((d) => [d.name, d.move]), s.draft.move, s.base, s.favs]).toEqual([[['待つ', undefined], ['休む', undefined]], undefined, null, []]);
    expect(box.get(KEY)).toBe(raw); // 読むだけでは書き換えない
    save(s);
    expect(box.get(KEY)).not.toMatch(/"move"/);
    expect(box.get(MOVES_KEPT)).toBe(raw); // 元の保存は、写しとして残る
    save(s);
    expect(box.get(MOVES_KEPT)).toBe(raw);
  });
});

describe('全種が常時移動', () => {
  it('どの設計も条件を持たず、画面の説明からも消えている', () => {
    for (const s of SCENARIOS) for (const d of startersIn(s)) expect([d.name, d.move, moveOf(d)]).toEqual([d.name, undefined, 'always']);
    for (const move of ['food', 'hungry'] as const) expect(moveOf({ cells: draw('fsf', '^^^', '.o.'), move })).toBe('always');
    expect(TOPICS.map(([id]) => id)).not.toContain('move');
  });
  it('条件を付けて放しても、試しても、常時と同じ結果になる', () => {
    const go = (move?: 'food' | 'hungry') => { const w = small(5); place(w, findSample('mite'), 30, 30, 10, 20); place(w, { ...make('狐', ['fsf', '^^^', '.o.']), ...(move ? { move } : {}) }, 60, 60, 6, 20); return w; };
    expect(go('food').species.at(-1)!.move).toBeUndefined();
    const same = fingerprint(run(go(), 300));
    for (const m of ['food', 'hungry'] as const) expect(fingerprint(run(go(m), 300))).toBe(same);
    const snap = takeSnapshot(go()), d = make('試す', ['fsf', '^^^', '.o.']);
    expect(tryOut(snap, { ...d, move: 'food' }, 0, undefined, 200)).toEqual(tryOut(snap, d, 0, undefined, 200));
  });
  it('餌が見えなくても歩き、植物は動かない', () => {
    const w = small(7); place(w, { ...starterOf(now)('tiger'), move: 'food' }, 48, 48, 1, 1); place(w, findSample('moss'), 20, 20, 1, 1);
    const [tiger, moss] = w.list, at = [tiger.x, tiger.y, moss.x, moss.y];
    run(w, 40);
    expect([tiger.x, tiger.y]).not.toEqual(at.slice(0, 2));
    expect([moss.x, moss.y]).toEqual(at.slice(2));
  });
  it('前の版の世界は、体・エネルギーをそのままに、条件だけを外して開く。元のデータは変わらない', () => {
    const raw = withMoves(() => { const w = small(9); w.rules = 11; place(w, findSample('mite'), 30, 30, 10, 20); place(w, make('待つ', ['fsf', '^^^', '.o.'], { move: 'food' }), 60, 60, 6, 20); place(w, make('休む', ['gsg', '^o^'], { move: 'hungry' }), 40, 60, 6, 20); return takeSnapshot(run(w, 100)); }), copy = structuredClone(raw);
    const old = withMoves(() => openSnapshot(raw)!), w = openSnapshot(raw)!, body = (v: LifeWorld) => v.list.map((o) => [o.id, o.x, o.y, o.energy, [...o.hp], o.count, o.born]);
    expect(old.species.map((s) => s.move)).toEqual([undefined, 'food', 'hungry']);
    expect(w.species.map((s) => s.move)).toEqual([undefined, undefined, undefined]);
    expect(body(w)).toEqual(body(old));
    expect([w.rules < RULES, raw]).toEqual([true, copy]);
    run(w, 50);
    expect(JSON.stringify((takeSnapshot(w) as { species: object[] }).species.map((s) => 'move' in s))).toBe('[false,false,false]');
  });
  it('ゲームの通常の開始は、比較のBと同じ世界', () => {
    const w = buildWorld(now, cleanParams(now.params), 26);
    expect(fingerprint(run(w, 300))).toBe(fingerprint(run(start(sets.B[0]), 300)));
  }, 30_000);
  it('設計の計算と表示用の一覧は、世界の乱数を使わない', () => {
    const w = small(4); place(w, findSample('mite'), 48, 48, 10, 20);
    const before = fingerprint(w);
    axesOf(SHEEP.cells, w.params, W); startersIn(now); tryOut(takeSnapshot(w), make('試す', ['gsg', '^o^']), 1, undefined, 50);
    expect(fingerprint(w)).toBe(before);
  });
});
