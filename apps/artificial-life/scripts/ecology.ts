/**
 * 相性の探索と評価。
 *   npm run ecology -- --rule hi --search 8 --batch 1 --save 結果.json
 *     今の強豪の組み合わせに勝てる設計を探して加える、を8回くり返す。どのルールでも試合数はほぼ同じ
 *     --start 出発点.json（省くと、使えるサンプルと無作為の設計から始める）
 *   npm run ecology -- --rule hi --matrix 設計.json --seeds 10 --from 21001 --save 結果.json（--brief で表を省く）
 *     総当たり。勝率指標・実際の勝ち・引き分け・両者絶滅を分けて数え、三すくみを探す
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { convertEaters, type Design } from '../src/sim/design.ts';
import { theoreticalSpeed } from '../src/sim/rules/movement.ts';
import { Rng } from '../src/sim/rng.ts';
import { parseDesign, SAMPLE_GROUPS } from '../src/sim/samples.ts';
import type { TeamStats } from '../src/sim/stats.ts';
import { designer, mixOf, rowsOf } from './designs.ts';
import { designsFrom, flag, number, rulesFromArgs, text, type Named } from './options.ts';
import { closePool, playAll, scoreA, type Job, type Result } from './pool.ts';

const params = rulesFromArgs();
const pct = (v: number) => `${Math.round(v * 100)}%`;

/** 打ち切った試合の点。生き残っても餌を食べられない設計は、やがて餓死して引き分けになる。 */
function judge(r: Result, [a, b]: Job['designs']): number {
  const lasts = (d: Design) => d.some((c) => c.type === 'graze' || c.type === 'mouth');
  const v = scoreA(r);
  return (v === 1 && !lasts(a)) || (v === 0 && !lasts(b)) ? 0.5 : v;
}

async function search(rounds: number): Promise<void> {
  const rng = new Rng(number('--batch', 1) * 104729);
  const kit = designer(params, rng);
  const quick = { ...params, maxSteps: 1000 };
  let seed = 100_000 * number('--batch', 1);
  type Entry = { cells: Design; from: string };
  const given = designsFrom('--start');
  const base: Entry[] = given.length ? given.map((g) => ({ cells: g.cells, from: g.name })) : [
    ...SAMPLE_GROUPS.flatMap((g) => g.samples)
      .filter((s) => ['fortress', 'trio', 'twin', 'sprint', 'stagger', 'scatter', 'trident'].includes(s.id))
      .flatMap((s): Entry[] => (params.splitMouth
        ? (['graze', 'mix'] as const).map((to) => ({ cells: convertEaters(s.cells, to), from: `${s.name}・${to}` }))
        : [{ cells: s.cells, from: s.name }])),
    ...Array.from({ length: params.splitMouth ? 4 : 11 }, () => ({ cells: kit.random(), from: '無作為' })),
  ];
  const pool: Entry[] = [];
  const rate: number[][] = [];
  let games = 0;
  const play = async (pairs: [Design, Design][], times: number): Promise<number[]> => {
    const jobs = pairs.flatMap(([a, b]) => Array.from({ length: times }, (_, s): Job => ({
      designs: s % 2 ? [b, a] : [a, b], params: quick, seed: seed + (s >> 1), quick: true,
    })));
    seed += times;
    games += jobs.length;
    const results = await playAll(jobs);
    return pairs.map((_, p) => Array.from({ length: times }, (_, s) => {
      const i = p * times + s;
      const v = judge(results[i], jobs[i].designs);
      return s % 2 ? 1 - v : v;
    }).reduce((x, y) => x + y, 0) / times);
  };
  const add = async (entries: Entry[]) => {
    const seen = new Set(pool.map((p) => kit.keyOf(p.cells)));
    const fresh = entries.filter((e) => { const k = kit.keyOf(e.cells); return !seen.has(k) && seen.add(k); });
    const old = pool.length;
    pool.push(...fresh);
    const pairs: [number, number][] = [];
    for (let i = old; i < pool.length; i++) for (let j = 0; j < i; j++) pairs.push([i, j]);
    const scores = await play(pairs.map(([i, j]) => [pool[i].cells, pool[j].cells]), 8);
    pool.forEach((_, i) => { rate[i] ??= []; rate[i][i] = 0.5; });
    pairs.forEach(([i, j], k) => { rate[i][j] = scores[k]; rate[j][i] = 1 - scores[k]; });
  };
  await add(base);
  for (let r = 1; r <= rounds; r++) {
    const mix = mixOf(rate);
    const order = mix.map((_, i) => i).sort((a, b) => mix[b] - mix[a]);
    const drawFrom = (weights: number[]) => {
      let v = rng.next() * weights.reduce((a, b) => a + b, 0);
      return Math.max(0, weights.findIndex((w) => (v -= w) <= 0));
    };
    // 相手は、読み合いの配合と、いちばん使われる1つ。出発点は、その相手に強いもの・多様なもの・無作為
    const single = pool.map((_, i) => (i === order[0] ? 1 : 0));
    const climbs = [mix, single].flatMap((foe) => {
      const against = pool.map((_, i) => foe.reduce((t, w, j) => t + w * rate[i][j], 0));
      const best = against.map((_, i) => i).sort((a, b) => against[b] - against[a]).find((i) => i !== order[0])!;
      return [pool[best], pool[rng.int(pool.length)], { cells: kit.random(), from: '無作為' }]
        .map((start) => ({ foe, best: start.cells, from: start.from }));
    });
    for (let g = 0; g < 6; g++) {
      const options = climbs.map((c) => {
        const found = new Map([[kit.keyOf(c.best), c.best]]);
        for (let i = 0; found.size < 7 && i < 100; i++) { const m = kit.mutate(c.best); found.set(kit.keyOf(m), m); }
        const foes = Array.from({ length: 4 }, () => pool[drawFrom(c.foe)].cells);
        return { list: [...found.values()], foes };
      });
      const scores = await play(options.flatMap((o) => o.list.flatMap((d) => o.foes.map((f): [Design, Design] => [d, f]))), 2);
      let at = 0;
      options.forEach((o, i) => {
        const means = o.list.map(() => scores.slice(at, at += 4).reduce((a, b) => a + b, 0));
        climbs[i].best = o.list[means.indexOf(Math.max(...means))];
      });
    }
    await add(climbs.map((c) => ({ cells: c.best, from: `${c.from}→${r}` })));
    // 増えすぎたら、勝率も使用率も低いものから外す
    while (pool.length > 40) {
      const worst = rate.map((row, i) => row.reduce((a, b) => a + b, 0) / row.length + 10 * mix[i]).reduce((m, v, i, all) => (v < all[m] ? i : m), 0);
      pool.splice(worst, 1); rate.splice(worst, 1); rate.forEach((row) => row.splice(worst, 1)); mix.splice(worst, 1);
    }
    const now = mixOf(rate);
    console.log(`${r}回目：${pool.length}設計、使用率 ${now.map((v, i) => [v, i]).filter(([v]) => v >= 0.05).sort((a, b) => b[0] - a[0])
      .map(([v, i]) => `${rowsOf(pool[i].cells).join('/').replace(/([medkg])[<>v^]/g, '$1').replaceAll('..', '.').replaceAll(' ', '')} ${pct(v)}`).join('、')}`);
  }
  const last = mixOf(rate);
  const mean = rate.map((row) => row.reduce((a, b) => a + b, 0) / row.length);
  const list = pool.map((p, i) => ({ from: p.from, rows: rowsOf(p.cells), share: +last[i].toFixed(3), mean: +mean[i].toFixed(3) }))
    .sort((a, b) => b.share - a.share || b.mean - a.mean).map((p, i) => ({ name: `${text('--tag') ?? ''}${i + 1}`, ...p }));
  console.log(`${games}試合`);
  if (text('--save')) writeFileSync(text('--save')!, JSON.stringify(list, null, 1));
}

async function matrix(entrants: Named[]): Promise<void> {
  const seeds = number('--seeds', 5);
  const from = number('--from', 20_001);
  const n = entrants.length;
  const jobs: (Job & { a: number; b: number })[] = [];
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) for (let s = 0; a !== b && s < seeds; s++) {
    jobs.push({ a, b, designs: [entrants[a].cells, entrants[b].cells], params, seed: from + s });
  }
  const results = await playAll(jobs);
  const grid = () => Array.from({ length: n }, () => new Array<number>(n).fill(0));
  const [win, draw, both] = [grid(), grid(), grid()];
  const sums = entrants.map(() => ({} as Record<keyof TeamStats, number>));
  const ends: number[] = [];
  let capped = 0;
  results.forEach((r, i) => {
    const { a, b } = jobs[i];
    const v = scoreA(r);
    if (v === 1) win[a][b]++;
    if (v === 0) win[b][a]++;
    if (v === 0.5) { draw[a][b]++; draw[b][a]++; }
    if (r.populations[0] + r.populations[1] === 0) { both[a][b]++; both[b][a]++; }
    if (r.extinctAt) ends.push(r.extinctAt);
    if (r.capped) capped++;
    [a, b].forEach((who, side) => {
      for (const [k, x] of Object.entries(r.contest[side]) as [keyof TeamStats, number][]) sums[who][k] = (sums[who][k] ?? 0) + x;
    });
  });
  const games = 2 * seeds;
  const score = grid().map((row, a) => row.map((_, b) => (a === b ? 0.5 : (win[a][b] + draw[a][b] / 2) / games)));
  const per = games * (n - 1);
  const mean = (row: number[], a: number) => row.reduce((t, v, b) => t + (a === b ? 0 : v), 0) / (n - 1);
  const mix = mixOf(score);
  console.log(`シード ${from}〜${from + seeds - 1}、各組 ${seeds}×両側、全${jobs.length}試合`);
  console.table(Object.fromEntries(entrants.map((e, a) => {
    const s = sums[a];
    const others = score[a].map((v, b) => ({ v, b })).filter((o) => o.b !== a).sort((x, y) => x.v - y.v);
    return [e.name, {
      指標: pct(mean(score[a], a)), 勝ち: pct(mean(win[a], a) / games), 引分: pct(mean(draw[a], a) / games), 共倒れ: pct(mean(both[a], a) / games),
      使用率: pct(mix[a]), 最も苦手: `${entrants[others[0].b].name} ${pct(others[0].v)}`,
      速さ: `${+theoreticalSpeed(e.cells, params).toFixed(2)}→${+(s.moves / Math.max(1, s.lifeSteps)).toFixed(2)}`,
      出生: +(s.births / per).toFixed(1), 餓死: +(s.starved / per).toFixed(1), 傷つき餓死: +(s.starvedHurt / per).toFixed(1), 被食: +(s.eaten / per).toFixed(1),
      餌E: Math.round(s.foodGain / per), 敵E: Math.round(s.preyGain / per), 攻撃: +(s.attacks / per).toFixed(1),
      防御被弾: +(s.guardStruck / per).toFixed(1), 防いだ: +(s.guardHeld / per).toFixed(1),
    }];
  })));
  if (n <= 16 && !flag('--brief')) {
    const show = (m: number[][], by: number) => console.table(Object.fromEntries(entrants.map((e, a) =>
      [e.name, Object.fromEntries(entrants.map((o, b) => [o.name, a === b ? '-' : pct(m[a][b] / by)]))])));
    console.log('勝率指標（引き分け0.5）'); show(score, 1);
    console.log('実際に勝った割合'); show(win, games);
  }
  // A→B→C→A。勝率指標が60%以上で、勝ちが負けを上回る組だけをたどる
  const beats = (a: number, b: number) => score[a][b] >= 0.6 && win[a][b] > win[b][a];
  const cycles: { ids: [number, number, number]; weakest: number; level: number }[] = [];
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) for (let c = 0; c < n; c++) {
    if (a >= b || a >= c || b === c || !beats(a, b) || !beats(b, c) || !beats(c, a)) continue;
    cycles.push({ ids: [a, b, c], weakest: Math.min(score[a][b], score[b][c], score[c][a]), level: Math.min(...[a, b, c].map((i) => mean(score[i], i))) });
  }
  cycles.sort((x, y) => y.weakest - x.weakest || y.level - x.level);
  let close = 0;
  for (let a = 0; a < n; a++) for (let b = 0; b < a; b++) if (Math.min(win[a][b], win[b][a]) >= 0.2 * games) close++;
  ends.sort((a, b) => a - b);
  const top = score.map((row, i) => mean(row, i));
  const share = (m: number[][]) => pct(m.flat().reduce((a, b) => a + b, 0) / 2 / jobs.length);
  console.log(`首位 ${entrants[top.indexOf(Math.max(...top))].name} ${pct(Math.max(...top))}／どちらも2割以上勝つ組 ${close}/${(n * (n - 1)) / 2}` +
    `／引き分け ${share(draw)}／両者絶滅 ${share(both)}／最初の絶滅の中央値 ${ends[ends.length >> 1]}／上限到達 ${pct(capped / jobs.length)}` +
    `／負け越す相手のいない設計 ${entrants.filter((_, a) => score[a].every((v) => v >= 0.5)).map((e) => e.name).join('・') || 'なし'}`);
  console.log(`三すくみの候補 ${cycles.length}組`);
  cycles.slice(0, 8).forEach(({ ids: [a, b, c], level }) => {
    const edge = (x: number, y: number) => `${entrants[x].name}→${entrants[y].name} ${pct(score[x][y])}（${win[x][y]}勝${win[y][x]}敗${draw[x][y]}分）`;
    console.log(`  ${edge(a, b)}  ${edge(b, c)}  ${edge(c, a)}  3つの指標の最小 ${pct(level)}`);
  });
  if (text('--save')) {
    writeFileSync(text('--save')!, JSON.stringify({
      params, seeds, from, entrants: entrants.map((e) => ({ name: e.name, rows: rowsOf(e.cells) })), score, win, draw, both, mix, cycles, sums, per,
    }));
  }
}

const file = text('--matrix');
if (file) {
  const wanted = text('--only')?.split(',');
  const list = file.split(',').flatMap((f) => (JSON.parse(readFileSync(f, 'utf8')) as { name: string; rows: string[] }[])
    .map((e) => ({ name: e.name, cells: parseDesign(e.rows, 0, 0) })));
  await matrix(wanted ? wanted.map((w) => list.find((e) => e.name === w)!) : list.slice(0, number('--top', 99)));
} else await search(number('--search', 6));
await closePool();
