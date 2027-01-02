/** 第14回の表を作る。npm run starter-report → docs/data/report-14-tables.md と report-14-seeds.csv */
import { existsSync, writeFileSync } from 'node:fs';
import { fileOf, jobsOf, load, MINE, type Result } from './starter.ts';
import { ARMS, ARMS2, ARMS4, E, NAIVE, NORMAL } from './starter-plan.ts';
import { at, avg, goneAt, groups, HERB, herbGone, MEAT, med, popOf, richness, ROTTER, settled, sum, topShare } from './starter-stat.ts';

const out: string[] = ['# 第14回の数値表', '', 'Aは変更前、Bは指示書の肉食2種（M1＋L1）だけ、B2は採用した肉食2種だけ、Cはそれにヨロイガメを加えた案、Dはさらにザッショクも変えた案、EはCのヨロイガメを控えめな形にした案。採用したのはC。時刻は、動物を置いたときを0とする。', '「定着」は、その時刻に、世界で生まれて成体になった子孫が残っている世界の数。初期の個体だけが残る世界は含めない。', ''];
const T = [5000, 10000, 30000], f = (v: number, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : '—');
const table = (title: string, head: string[], rows: (string | number)[][], note = '') => out.push(`## ${title}`, '', ...(note ? [note, ''] : []), `| ${head.join(' | ')} |`, `|${head.map(() => ' --- ').join('|')}|`, ...rows.map((r) => `| ${r.join(' | ')} |`), '');
const csv: (string | number)[][] = [['比較', '構成', 'シード', '生物', '初期体数', ...T.flatMap((t) => [`${t}の体数`, `${t}の成体の子孫`, `${t}のD2占有率`]), '絶滅時刻', '10000までの子', '10000までに成体になった子', '餓死', '被食', '寿命', '最大の世代', '最後の状態の要約']];
const SETS: Record<string, string[]> = { A: ['zA', 'yA'], C: ['zC', 'yC'], E: ['xE'] }, ARMS3 = { A: {}, C: ARMS.C, E };
for (const [set, list, round] of [['w', ARMS4, '比較4（未使用シードでの確かめ直し）'], ['x', ARMS3, '比較3（比較1・2と同じシード）'], ['z', ARMS, '比較1'], ['y', ARMS2, '比較2']] as const) {
const all = Object.fromEntries(Object.keys(list).map((k) => [k, [...new Map((set === 'x' ? SETS[k] : [`${set}${k}`]).flatMap(jobsOf).map((j) => [j.seed, j])).values()].filter((j) => existsSync(fileOf(j))).map(load)])), arms = Object.fromEntries(Object.entries(all).map(([k, v]) => [k, v.filter((r) => r.job.seed !== NORMAL)])), keys = Object.keys(list), N = arms.A.length, seeds = arms.A.map((r) => r.job.seed);
out.push(`# ${round}：${keys.join('・')}（シード${Math.min(...seeds)}〜${Math.max(...seeds)}）`, '');
const names = arms.A[0].names, each3 = (fn: (t: number) => string | number) => T.map(fn).join('／');
table(`構成の比較（${N}シード）`, ['見るもの（5,000／10,000／30,000）', ...keys], [
  ['純肉食2種がともに定着した世界', ...keys.map((k) => each3((t) => arms[k].filter((r) => MEAT.every((n) => settled(r, n, t))).length))],
  ['純肉食が1種も残らない世界', ...keys.map((k) => each3((t) => arms[k].filter((r) => popOf(r, MEAT, t) === 0).length))],
  ['草食が全滅したことがある世界', ...keys.map((k) => each3((t) => arms[k].filter((r) => herbGone(r, t)).length))],
  ['分解者3種がすべて消えた世界', ...keys.map((k) => each3((t) => arms[k].filter((r) => popOf(r, ROTTER, t) === 0).length))],
  ['動く分解者2種がともに消えた世界', ...keys.map((k) => each3((t) => arms[k].filter((r) => popOf(r, ['シデムシ', 'センチコガネ'], t) === 0).length))],
  ['残った種の数（平均）', ...keys.map((k) => each3((t) => f(avg(arms[k].map((r) => richness(r, t))))))],
  ['首位のD2占有率（平均）', ...keys.map((k) => each3((t) => `${f(avg(arms[k].map((r) => topShare(r, t).share)))}%`))],
  ['首位のD2占有率（最大）', ...keys.map((k) => each3((t) => `${f(Math.max(...arms[k].map((r) => topShare(r, t).share)))}%`))],
  ['首位が40%を超えた世界', ...keys.map((k) => each3((t) => arms[k].filter((r) => topShare(r, t).share > 40).length))],
  ['草食3種の合計体数（中央）', ...keys.map((k) => each3((t) => f(med(arms[k].map((r) => popOf(r, HERB, t))), 0)))],
  ['個体数の上限に届いた世界', ...keys.map((k) => arms[k].filter((r) => r.limited).length)],
]);
table('種ごとの定着（世界の数、5,000／10,000／30,000）', ['生物', ...keys], names.map((n) => [n, ...keys.map((k) => each3((t) => arms[k].filter((r) => settled(r, n, t)).length))]));
table('種ごとの平均体数（絶滅した世界を0として含む）', ['生物', ...keys], names.map((n) => [n, ...keys.map((k) => each3((t) => f(avg(arms[k].map((r) => at(r, n, t).pop)))))]));
table('種ごとの平均体数（残っている世界だけの平均。かっこ内は世界の数）', ['生物', ...keys], names.map((n) => [n, ...keys.map((k) => each3((t) => { const v = arms[k].map((r) => at(r, n, t).pop).filter(Boolean); return `${f(avg(v), 0)}（${v.length}）`; }))]));
table('種ごとのD2占有率（絶滅を0として含む平均、%）', ['生物', ...keys], names.map((n) => [n, ...keys.map((k) => each3((t) => f(avg(arms[k].map((r) => at(r, n, t).share)))))]));
table('子と、成体になった子（1世界あたり、5,000までと10,000まで）', ['生物', ...keys], names.map((n) => [n, ...keys.map((k) => [5000, 10000].map((t) => `${f(avg(arms[k].map((r) => at(r, n, t).flow.births)), 0)}→${f(avg(arms[k].map((r) => at(r, n, t).flow.grown)), 0)}`).join('／'))]));
for (const k of set === 'w' ? ['A', 'C'] : []) table(`${k}：10,000までの暮らし方`, ['生物', '餓死', '被食', '寿命', '初食前に餓死した子', '光', '植物', '生きた動物', '死骸・枯れた植物', '100ステップに進むマス', '攻撃を殻で受けた割合', 'おもな天敵（死なせた数）'], names.map((n) => {
  const F = arms[k].map((r) => at(r, n, 10000).flow), s = (q: 'births' | 'starved' | 'eaten' | 'aged' | 'unfed' | 'life' | 'walk' | 'hits' | 'shell' | 'plant' | 'meat' | 'carrion' | 'sun') => sum(F.map((x) => x[q])), dead = s('starved') + s('eaten') + s('aged'), got = s('sun') + s('plant') + s('meat') + s('carrion'), by: Record<string, number> = {}, p = (a: number, b: number) => (b ? `${Math.round(a / b * 100)}%` : '—');
  for (const x of F) for (const [a, b] of Object.entries(x.by)) by[a] = (by[a] ?? 0) + b;
  return [n, p(s('starved'), dead), p(s('eaten'), dead), p(s('aged'), dead), p(s('unfed'), s('births')), p(s('sun'), got), p(s('plant'), got), p(s('meat'), got), p(s('carrion'), got), f(s('walk') / s('life') * 100), p(s('shell'), s('hits')), Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([a, b]) => `${a}${b}`).join('、') || '—'];
}));
table('初期に置けた体数（全シード共通なら1つの値、違えば最小〜最大）', ['生物', ...keys], names.map((n, i) => [n, ...keys.map((k) => { const v = all[k].map((r) => r.placed[i]), a = Math.min(...v), b = Math.max(...v); return a === b ? a : `${a}〜${b}`; })]));
const normal = (k: string) => all[k].find((r) => r.job.seed === NORMAL)!;
if (keys.every(normal)) table(`通常起動のシード${NORMAL}の体数（1,000／3,000／5,000／10,000／20,000／30,000）`, ['生物', ...keys], names.map((n) => [n, ...keys.map((k) => [1000, 3000, 5000, 10000, 20000, 30000].map((t) => at(normal(k), n, t).pop).join('／'))]));
for (const k of keys) for (const r of all[k]) r.names.forEach((n, i) => { const F = at(r, n, 10000).flow; csv.push([round, k, r.job.seed, n, r.placed[i], ...T.flatMap((t) => { const x = at(r, n, t); return [x.pop, x.adults, x.share.toFixed(2)]; }), goneAt(r, n) ?? '', F.births, F.grown, F.starved, F.eaten, F.aged, r.maxGen[i], r.prints[r.prints.length - 1]]); });
}
const every: Record<string, Record<string, string>> = { ...ARMS, ...ARMS2, E }, plays = jobsOf('p').filter((j) => existsSync(fileOf(j))).map(load), armOf = (r: Result) => Object.keys(every).find((k) => JSON.stringify(Object.entries(every[k]).sort()) === JSON.stringify(Object.entries(r.job.swap).sort()))!;
if (plays.length) table('素朴な自作を、時刻3,000に8体×2か所へ放した結果（12シード）', ['自作', '世界', '食事した個体（16体のうち、平均）', '子が生まれた世界', '子が成体になった世界', '4,000で残る', '5,000で残る', '10,000で残る', '10,000で成体の子孫が残る', '成体になった子（中央）', '10,000のD2（残った世界の平均）', 'おもな死因'], Object.entries(NAIVE).flatMap(([label, rows]) => Object.keys(every).filter((k) => plays.some((r) => armOf(r) === k)).map((k) => {
  const v = plays.filter((r) => r.job.mine!.rows === rows && armOf(r) === k), a = (r: Result, t: number) => at(r, MINE, t), F = v.map((r) => a(r, 10000).flow), d = (['starved', 'eaten', 'aged'] as const).map((q) => sum(F.map((x) => x[q]))), left = v.filter((r) => a(r, 10000).pop);
  return [`${label} \`${rows}\``, k, f(avg(v.map((r) => r.mine!.fed))), F.filter((x) => x.births).length, F.filter((x) => x.grown).length, ...[4000, 5000, 10000].map((t) => v.filter((r) => a(r, t).pop).length), v.filter((r) => settled(r, MINE, 10000)).length, med(F.map((x) => x.grown)), left.length ? `${f(avg(left.map((r) => a(r, 10000).share)))}%` : '—', `餓死${f(d[0] / sum(d) * 100, 0)}%・被食${f(d[1] / sum(d) * 100, 0)}%・寿命${f(d[2] / sum(d) * 100, 0)}%`];
})));
const rankOf = (set: string, n: string, id: string, title: string, note: string) => { const rows = [...groups([set]).values()].map((rs) => { const t = rs[0].job.steps, half = Math.floor(t / 200) * 100, v = rs.map((r) => at(r, n, t)); return { rs, t, half, v, s: avg(v.map((x) => Math.log(1 + x.adults))) }; }).sort((a, b) => b.s - a.s); if (rows.length) table(title, ['順位', ...(id === 'pair' ? ['カケギツネ', 'オオトラ'] : ['形']), `定着 ${rows[0].half.toLocaleString()}→${rows[0].t.toLocaleString()}`, '両肉食（同）', '成体の子孫（シード順）', 'D2', '子の成体率'], rows.map((r, i) => { const sw = r.rs[0].job.swap, F = r.v.map((x) => x.flow); return [i + 1, ...(id === 'pair' ? [`\`${sw.fox ?? '今のまま'}\``, `\`${sw.tiger ?? '今のまま'}\``] : [`\`${sw[id] ?? '今のまま'}\``]), `${r.rs.filter((x) => settled(x, n, r.half)).length}→${r.v.filter((x) => x.adults).length}/${r.v.length}`, `${r.rs.filter((x) => MEAT.every((m) => settled(x, m, r.half))).length}→${r.rs.filter((x) => MEAT.every((m) => settled(x, m, r.t))).length}`, r.v.map((x) => x.adults).join('・'), `${f(avg(r.v.map((x) => x.share)))}%`, `${f(sum(F.map((x) => x.grown)) / Math.max(1, sum(F.map((x) => x.births))) * 100, 0)}%`]; }), note); };
out.push('# 探索の記録', '', '探索だけに使ったシード（101〜116、201〜208）の結果。順位は、終わりの時刻の「成体の子孫＋1」の相乗平均。シードが少ないので、上位の差は確かではない。', '');
rankOf('a', 'カケギツネ', 'pair', '探索1：肉食2種の入れかえ（シード101〜108）', '');
rankOf('f1', 'カケギツネ', 'fox', '探索2：L1と同居させたカケギツネ（シード101〜106）', '');
rankOf('g1', 'カケギツネ', 'pair', '探索3：オオトラを控えめにした組（シード101〜106）', '');
rankOf('f2', 'カケギツネ', 'fox', '探索4：カケギツネの自動生成64案（シード101〜103）', '');
rankOf('g2', 'カケギツネ', 'pair', '探索5：上位の組み合わせ（シード109〜116）', '');
rankOf('f3', 'カケギツネ', 'fox', '探索6：カケギツネの詰め（シード201〜208）', 'オオトラとヨロイガメは採用案。');
rankOf('f4', 'カケギツネ', 'fox', '探索7：カケギツネの最終候補（シード109〜116）', 'オオトラとヨロイガメは採用案。');
rankOf('t1', 'ヨロイガメ', 'tortoise', '探索8：ヨロイガメ96案（シード101・102）', 'オオトラはL1。');
rankOf('b1', 'ザッショク', 'bear', '探索10：ザッショク65案（シード101〜103）', 'ほかの3種はC。');
rankOf('b2', 'ザッショク', 'bear', '探索11：ザッショクの上位（シード109〜116）', 'ほかの3種はC。');
rankOf('t2', 'ヨロイガメ', 'tortoise', '探索9：ヨロイガメの上位8案（シード103〜108）', 'オオトラはL1。');
writeFileSync('docs/data/report-14-tables.md', out.join('\n'));
writeFileSync('docs/data/report-14-seeds.csv', csv.map((r) => r.join(',')).join('\n') + '\n');
console.log(out.slice(0, out.indexOf('# 探索の記録')).join('\n'));
