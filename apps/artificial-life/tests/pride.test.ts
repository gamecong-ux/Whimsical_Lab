import { describe, expect, it } from 'vitest';
import { compile, designErrors, traitsOf } from '../src/life/dna.ts';
import { cleanParams, LIFE_DEFAULTS } from '../src/life/params.ts';
import { draw, findSample, SAMPLES } from '../src/life/samples.ts';
import { buildWorld, findScenario, SCENARIOS, SHEEP, SHOWCASE_14, starterOf } from '../src/life/scenarios.ts';
import { openSnapshot, takeSnapshot } from '../src/life/snapshot.ts';
import { stepWorld, type LifeWorld } from '../src/life/world.ts';
import { fingerprint } from '../scripts/fingerprint.ts';
import { ORDERS, predict } from '../scripts/order-check.ts';
import { CHOSEN, REDRAWN } from '../scripts/pride-plan.ts';
import { start } from '../scripts/starter.ts';

const now = findScenario('showcase'), dna = starterOf(now), run = (w: LifeWorld, n: number) => { for (let i = 0; i < n; i++) stepWorld(w); return w; };

describe('第15回の初期生物', () => {
  it('カケギツネは元の7細胞、オオトラは新しい形、ほかは第14回のまま。名前と色は変わらない', () => {
    expect(dna('fox')).toEqual(findSample('fox'));
    expect([dna('fox').cells, dna('fox').move]).toEqual([draw('fsf', '^^^', '.o.'), undefined]);
    expect([dna('tiger').name, dna('tiger').color, dna('tiger').cells]).toEqual(['オオトラ', findSample('tiger').color, draw(...REDRAWN['4'].split('/'))]);
    for (const s of SAMPLES) if (s.id !== 'fox' && s.id !== 'tiger') expect(dna(s.id)).toEqual(starterOf(SHOWCASE_14)(s.id));
    expect(now.herds.slice(0, -1)).toEqual(SHOWCASE_14.herds);
    expect([now.seed, now.params, now.lead]).toEqual([SHOWCASE_14.seed, SHOWCASE_14.params, SHOWCASE_14.lead]);
  });
  it('ヒツジは「はじまりの大地」だけに、群れの数どおり加わる。見本やほかの世界には出ない', () => {
    expect([dna('sheep'), now.herds.at(-1)]).toEqual([SHEEP, { id: 'sheep', groups: CHOSEN[0], each: CHOSEN[1], radius: 10 }]);
    expect([SHEEP.name, SHEEP.move, SHEEP.cells.map((c) => `${c.x - 4},${c.y - 4}${c.kind}${c.kind === 'motor' ? c.dir : ''}`)]).toEqual(['ヒツジ', undefined, ['0,0shell', '1,0graze', '2,0shell', '0,1graze', '1,1motor0', '2,1graze', '1,2gonad']]);
    expect(SAMPLES.some((s) => s.name === 'ヒツジ' || s.color === SHEEP.color)).toBe(false);
    for (const s of SCENARIOS.slice(1)) expect([s.starters, s.herds.some((h) => h.id === 'sheep')]).toEqual([undefined, false]);
  });
  it('編集画面で組める。置く順番を変えても、子の形と性能が同じ', () => {
    for (const id of ['fox', 'tiger', 'sheep']) { const c = dna(id).cells; expect([designErrors(c), traitsOf(c, LIFE_DEFAULTS).errors]).toEqual([[], []]); for (const f of Object.values(ORDERS)) expect(predict(f(c))).toEqual(predict(c)); }
    expect(['fox', 'tiger', 'sheep'].map((id) => { const b = compile(dna(id).cells); return [b.seed, b.n]; })).toEqual([[4, 7], [18, 18], [4, 7]]);
  });
  it('通常の開始で15種すべてが決めた数だけ現れ、3種とも子を産む。保存・再開でき、調査で比べた世界と同じ', () => {
    const w = buildWorld(now, cleanParams(now.params), now.seed), sizes = new Map<string, Set<number>>();
    expect(w.species.length).toBe(15);
    for (const s of w.species) expect([s.name, s.placed]).toEqual([s.name, [...now.herds, ...now.lead!.herds].filter((h) => dna(h.id).name === s.name).reduce((n, h) => n + h.groups * h.each, 0)]);
    expect(fingerprint(w)).toBe(fingerprint(start({ seed: now.seed, steps: 0, swap: { tortoise: 'hgsgh/h^^^h/.gog.', tiger: `${REDRAWN['4']}@food` }, sheep: CHOSEN })));
    w.lab = { onBrood: (kind, d, _p, child) => { if (kind === 'independent') { const n = w.species[d].name; sizes.set(n, (sizes.get(n) ?? new Set()).add(child!.count)); } } };
    run(w, 800);
    expect(['カケギツネ', 'オオトラ', 'ヒツジ'].map((n) => [...sizes.get(n)!])).toEqual([[4], [18], [4]]);
    const copy = openSnapshot(takeSnapshot(w))!;
    expect(fingerprint(run(copy, 200))).toBe(fingerprint(run(w, 200)));
  }, 60_000);
  it('第14回で保存した世界には、ヒツジは加わらない', () => {
    const copy = openSnapshot(takeSnapshot(buildWorld(SHOWCASE_14, LIFE_DEFAULTS, 26)))!;
    expect([copy.species.length, copy.species.some((s) => s.name === 'ヒツジ')]).toEqual([14, false]);
  }, 30_000);
});
