/**
 * survey-out/ の測定を集計し、表（Markdown）を画面に、数値を docs/data/report-10.json に出す。
 *   npm run survey-report
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dnaOf, percentOf, PRESETS } from '../src/life/score.ts';
import { LAWS } from './laws.ts';

const OUT = 'survey-out', DN = PRESETS.map((p) => p.id);
type Five = [number, number, number, number, number];
interface Row { id: string; seed: number; law: string; D: number[]; popAvg: number; placed: number; births: number; starved: number; eaten: number; aged: number; dead: number; young: number; adult: number; hunters: number; gone: number | null; cells: unknown[]; others: Record<string, Five> }
interface Mark { at: number; species: { births: number; placed: number; starved: number; eaten: number; aged: number; young: number; adult: number; hunters: number; meat: number }[] }
interface World { law: string; seed: number; steps: number; names: string[]; gone: (number | null)[]; marks: Mark[]; rows: number[][][]; limited: number }
const files = readdirSync(OUT).filter((f) => f.endsWith('.jsonl'));
const load = <T>(re: RegExp): T[] => files.filter((f) => re.test(f)).flatMap((f) => readFileSync(`${OUT}/${f}`, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as T));
const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);
const f1 = (v: number) => v.toFixed(1), table = (head: string[], rows: (string | number)[][]) => console.log([`| ${head.join(' | ')} |`, `|${head.map(() => ' --- ').join('|')}|`, ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n') + '\n');
const group = <T>(list: T[], key: (t: T) => string) => { const m = new Map<string, T[]>(); for (const v of list) m.set(key(v), [...(m.get(key(v)) ?? []), v]); return m; };
const data: Record<string, unknown> = {};

/** 設計ごとの、D0〜D3の平均・幅・順位 */
function designs(title: string, rows: Row[]) {
  const g = [...group(rows, (r) => r.id)].map(([id, v]) => ({ id, cells: v[0].cells.length, runs: v.length, D: DN.map((_, d) => mean(v.map((r) => r.D[d]))), low: DN.map((_, d) => Math.min(...v.map((r) => r.D[d]))), high: DN.map((_, d) => Math.max(...v.map((r) => r.D[d]))),
    pop: mean(v.map((r) => r.popAvg)), births: mean(v.map((r) => r.births)), starved: mean(v.map((r) => r.starved / Math.max(1, r.dead))), eaten: mean(v.map((r) => r.eaten / Math.max(1, r.dead))), gone: v.filter((r) => r.gone !== null).length }));
  const place = DN.map((_, d) => [...g].sort((a, b) => b.D[d] - a.D[d]).map((x) => x.id));
  console.log(`\n### ${title}\n`);
  table(['設計', '細胞', ...DN.map((n) => `${n}（順位）`), 'D2の幅', '個体数', '絶滅'], g.sort((a, b) => b.D[2] - a.D[2]).map((x) => [x.id, x.cells, ...x.D.map((v, d) => `${f1(v)}（${place[d].indexOf(x.id) + 1}）`), `${f1(x.low[2])}〜${f1(x.high[2])}`, f1(x.pop), `${x.gone}/${x.runs}`]));
  data[title] = g;
}
const random = load<Row>(/^random-/);
if (random.length) {
  console.log('\n### 自動の設計：役割ごとの平均と最高（1シードずつ）\n');
  const roles = [...group(random, (r) => r.id.replace(/\d+$/, ''))];
  table(['役割', '種', ...DN.map((n) => `${n} 平均／最高`)], roles.map(([k, v]) => [k, v.length, ...DN.map((_, d) => `${f1(mean(v.map((r) => r.D[d])))}／${f1(Math.max(...v.map((r) => r.D[d])))}`)]));
  DN.forEach((n, d) => console.log(`${n} の上位10：${[...random].sort((a, b) => b.D[d] - a.D[d]).slice(0, 10).map((r) => `${r.id} ${f1(r.D[d])}`).join('、')}`));
  data.random = random.map((r) => ({ id: r.id, seed: r.seed, n: r.cells.length, D: r.D, pop: r.popAvg }));
  designs('サンプル11種（シード11〜14）', load<Row>(/^samples-/));
  designs('自動の設計の上位（シード11〜14）', load<Row>(/^picks-\d/));
  designs('1か所だけ変えた設計（シード11〜16）', load<Row>(/^variants-/));
  console.log('選ばれ方：', (JSON.parse(readFileSync(`${OUT}/picks.json`, 'utf8')) as { id: string; by: string[] }[]).map((p) => `${p.id}[${p.by.join('')}]`).join(' '));
}

/** 何も放さない世界の、ある時点（直前2,000ステップの平均）の様子 */
function worlds(title: string, list: World[], at: number) {
  const names = list[0].names, n = list.length;
  const view = list.map((w) => {
    const rows = w.rows.slice(at / 100 - 20, at / 100);
    const share = DN.map((_, d) => names.map((__, k) => mean(rows.map((r) => percentOf(dnaOf(r[k].slice(1), PRESETS[d].weights), r.reduce((a, s) => a + dnaOf(s.slice(1), PRESETS[d].weights), 0))))));
    const pop = names.map((_, k) => mean(rows.map((r) => r[k][0])));
    return { share, pop, now: w.rows[at / 100 - 1].map((r) => r[0]), mark: w.marks.find((m) => m.at === at)!.species };
  });
  const alive = view.map((v) => v.now.filter(Boolean).length);
  const first = (d: number, k: number) => view.filter((v) => v.share[d].indexOf(Math.max(...v.share[d])) === k).length;
  const avgRank = (d: number, k: number) => mean(view.map((v) => 1 + v.share[d].filter((x) => x > v.share[d][k]).length));
  const out = names.map((name, k) => ({ name, gone: view.filter((v) => !v.now[k]).length, D: DN.map((_, d) => mean(view.map((v) => v.share[d][k]))), rank: DN.map((_, d) => avgRank(d, k)), first: DN.map((_, d) => first(d, k)), pop: mean(view.map((v) => v.pop[k])),
    births: mean(view.map((v) => v.mark[k].births)), starved: mean(view.map((v) => v.mark[k].starved)), eaten: mean(view.map((v) => v.mark[k].eaten)), aged: mean(view.map((v) => v.mark[k].aged)), young: mean(view.map((v) => v.mark[k].young)), hunt: percentOf(mean(view.map((v) => v.mark[k].hunters)), mean(view.map((v) => v.mark[k].births))), goneAt: list.map((w) => w.gone[k]) }));
  return { title, at, n, alive: mean(alive), range: [Math.min(...alive), Math.max(...alive)], top: DN.map((_, d) => mean(view.map((v) => Math.max(...v.share[d])))), species: out };
}
const long = load<World>(/^world-\d/);
if (long.length) for (const at of [8000, 30000]) {
  const r = worlds(`通常の世界 ${at}`, long, at);
  console.log(`\n### 何も放さない世界（${r.n}シード）、${at}ステップ。生存 平均${f1(r.alive)}種（${r.range.join('〜')}）、首位の占有率 ${DN.map((n, d) => `${n} ${f1(r.top[d])}%`).join('、')}\n`);
  table(['DNA', '絶滅率', ...DN.map((n) => `${n} 占有率`), 'D0順位', 'D2順位', ...DN.map((n) => `${n}首位`), '個体数'], [...r.species].sort((a, b) => b.D[2] - a.D[2]).map((s) => [s.name, `${Math.round(s.gone / r.n * 100)}%`, ...s.D.map(f1), f1(s.rank[0]), f1(s.rank[2]), ...s.first, f1(s.pop)]));
  data[r.title] = r;
}

for (const [label, ok] of [['11〜16', (s: number) => s <= 16], ['17以降', (s: number) => s > 16]] as const) {
  const laws = load<Row>(/^law-/).filter((r) => ok(r.seed)), lw = load<World>(/^lawworld-/).filter((r) => ok(r.seed));
  const ids = Object.keys(LAWS).filter((l) => laws.some((r) => r.law === l));
  if (!ids.length) continue;
  const names = [...new Set(laws.map((r) => r.id))], of = (l: string, id: string) => laws.filter((r) => r.law === l && r.id === id);
  for (const d of [0, 2]) { console.log(`\n### 法則の案：放した設計の${DN[d]}占有率（シード${label}）\n`); table(['設計', ...ids], names.map((id) => [id, ...ids.map((l) => f1(mean(of(l, id).map((r) => r.D[d]))))])); }
  console.log(`\n### 同：平均の個体数／のべ出生／絶滅した回数\n`);
  table(['設計', ...ids], names.map((id) => [id, ...ids.map((l) => { const v = of(l, id); return `${Math.round(mean(v.map((r) => r.popAvg)))}／${Math.round(mean(v.map((r) => r.births)))}／${v.filter((r) => r.gone !== null).length}`; })]));
  console.log(`\n### 同：死因（餓死・食べられた・寿命の%）\n`);
  table(['設計', ...ids], names.map((id) => [id, ...ids.map((l) => { const v = of(l, id), all = mean(v.map((r) => r.dead)) || 1; return ['starved', 'eaten', 'aged'].map((k) => Math.round(mean(v.map((r) => r[k as 'starved'])) / all * 100)).join('・'); })]));
  console.log(`\n### 同：捕食細胞を持つ設計の、幼体の餓死／成体の餓死（1回の平均）と、生まれた子が一度でも動物を食べた割合\n`);
  table(['設計', ...ids], names.filter((id) => laws.some((r) => r.id === id && r.hunters)).map((id) => [id, ...ids.map((l) => { const v = of(l, id); return `${Math.round(mean(v.map((r) => r.young)))}／${Math.round(mean(v.map((r) => r.adult)))}・${Math.round(percentOf(mean(v.map((r) => r.hunters)), mean(v.map((r) => r.births))))}%`; })]));
  data[`laws ${label}`] = ids.flatMap((l) => names.map((id) => { const v = of(l, id); return { law: l, id, runs: v.length, D: DN.map((_, d) => mean(v.map((r) => r.D[d]))), each: v.map((r) => [r.seed, r.D[0], r.D[2]]), pop: mean(v.map((r) => r.popAvg)), births: mean(v.map((r) => r.births)), starved: mean(v.map((r) => r.starved)), eaten: mean(v.map((r) => r.eaten)), aged: mean(v.map((r) => r.aged)), young: mean(v.map((r) => r.young)), adult: mean(v.map((r) => r.adult)), hunters: mean(v.map((r) => r.hunters)), gone: v.map((r) => r.gone) }; }));
  const ws = ids.map((l) => ({ l, r: worlds(`法則の世界 ${l}`, lw.filter((w) => w.law === l), 8000) }));
  console.log(`\n### 何も放さない世界、8,000ステップ（シード${label}）\n`);
  table(['', ...ids], [['生存種の平均', ...ws.map(({ r }) => f1(r.alive))], ['首位の占有率 D0', ...ws.map(({ r }) => f1(r.top[0]))], ['首位の占有率 D2', ...ws.map(({ r }) => f1(r.top[2]))],
    ...ws[0].r.species.flatMap((s, k) => [[`${s.name} D0・D2`, ...ws.map(({ r }) => `${f1(r.species[k].D[0])}・${f1(r.species[k].D[2])}`)], [`　個体数／絶滅`, ...ws.map(({ r }) => `${Math.round(r.species[k].pop)}／${r.species[k].gone}`)]])]);
  data[`lawworlds ${label}`] = ws.map(({ l, r }) => ({ law: l, ...r }));
}
mkdirSync('docs/data', { recursive: true });
writeFileSync('docs/data/report-10.json', JSON.stringify(data, (_, v: unknown) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v)));
