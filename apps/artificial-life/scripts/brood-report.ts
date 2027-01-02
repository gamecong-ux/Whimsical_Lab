/** scripts/brood.ts の結果を集計し、docs/data/report-11-tables.md と report-11.json（1試行1行分の値）を作る。 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { DESIGNS, OUT, SETS } from './brood.ts';
import { compile, eggCost, traitsOf, wombCost } from '../src/life/dna.ts';
import { LIFE_DEFAULTS as P } from '../src/life/params.ts';
import { draw } from '../src/life/samples.ts';

type Sum = Record<string, number>;
interface Row { set: string; id: string; seed: number; place: string; spot?: string; move?: string; keep?: number; womb?: number; each?: number; placed: number; before: Sum; gone: number | null; share: number; pop: number; eggArea: number; waiting: number; groups: Sum;
  roots: { n: number; dead: number; life: number | null; never: number; neverDead: number; kids: number; heirs: number; by: Sum }; parents: { events: number; starved100: number; low: number | null; pregnantDeaths: number; deaths: number };
  brood: { began: number; eaten: number; dry: number; lostParent: number; lostOrgan: number; inside: number; independent: number; eggBy: Sum; took?: number | null; tookMax?: number | null; tookN?: number; state?: Sum };
  kids: { n: number; by: Sum; watched: number; alive: number; fed: number; fedLive: number; firstCarrion: number; toFood: number | null; starvedUnfed: number; eatenUnfed: number; parentsIn: number; everMeat: number; ended: number };
  walk: { toSpot: number | null; spotToFood: number | null; blindFood: number; starvedUnseen: number; dist: number; energy: number } }

const rows = readdirSync(OUT).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(`${OUT}/${f}`, 'utf8')) as Row);
const NAME: Record<string, string> = { 直: '直接出生', 重: '直接出生（卵の細胞つき・内部対照）', 卵: '卵生', 胎: '胎生' }, BASE: Record<string, string> = { 狐: 'カケギツネ型', 虎: 'オオトラ型', 虫: 'ハネムシ型', 殻虫: 'ハネムシ型・殻2' };
const name = (id: string) => `${BASE[id.slice(0, -1)]}・${NAME[id.slice(-1)]}`;
const avg = (v: number[]) => v.reduce((a, b) => a + b, 0) / Math.max(1, v.length), sd = (v: number[]) => { const m = avg(v); return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, v.length - 1)); };
const out: string[] = ['# 第11回の集計表', '', '`npm run brood-report` が作る。測り方と読み方は [report-11.md](../report-11.md)。占有率はすべてD2。'];
const table = (title: string, head: string[], body: (string | number)[][]) => { out.push('', `## ${title}`, '', `| ${head.join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`, ...body.map((r) => `| ${r.join(' | ')} |`)); };
const pct = (a: number, b: number) => (b ? `${(a / b * 100).toFixed(0)}%` : '—'), n1 = (v: number | null) => (v === null || Number.isNaN(v) ? '—' : v.toFixed(1)), n2 = (v: number) => v.toFixed(2);
const groupsOf = (set: string[]) => { const g = new Map<string, Row[]>(); for (const s of set) for (const j of SETS[s]) { const r = rows.find((x) => x.set === s && x.id === j.id && x.seed === j.seed && x.place === j.place && x.spot === j.spot && x.move === j.move && x.keep === j.keep && x.each === j.each && x.womb === j.womb); if (!r || !j.id) continue; const k = JSON.stringify([j.place, j.id, j.spot, j.move, j.keep, j.each, j.womb]); g.set(k, [...(g.get(k) ?? []), r]); } return [...g.values()]; };
const MOVE: Record<string, string> = { always: '常時', hungry: '空腹時', food: '食料感知時' };
const label = (r: Row) => [r.place !== '通常' ? r.place : '', name(r.id), r.spot ? `獲物の${r.spot}い場所` : '', r.move ? MOVE[r.move] : '', r.keep ? `親に残す量${r.keep * 100}%` : '', r.womb ? `妊娠で親に残す量${r.womb * 100}%` : '', r.each ? `1か所${r.each}体` : ''].filter(Boolean).join('／');
const S = (v: Row[], f: (r: Row) => number) => v.reduce((a, r) => a + f(r), 0), W = (v: Row[], f: (r: Row) => number | null, k: (r: Row) => number) => { const l = v.filter((r) => f(r) !== null && k(r)); return l.length ? S(l, (r) => f(r)! * k(r)) / S(l, k) : null; };

table('比べた設計', ['設計', '形', '細胞', '速さ', '容量', '口', '感覚', '独立時の細胞', '親が払う量', '子が残りを払う量', '最短の時間'], Object.entries(DESIGNS).map(([id, r]) => {
  const c = draw(...r), b = compile(c), t = traitsOf(c, P), n = b.mode === 1 ? b.hatch : b.mode === 2 ? b.n : b.seed, k = (x: string) => c.filter((v) => v.kind === x).length;
  const rest = [...b.order.slice(n)].reduce((a, i) => a + ({ photo: 2, graze: 3, fang: 4, rot: 2.5, motor: 3, sense: 3, gonad: 3, store: 2, shell: 3, egg: 3, womb: 3 })[c[i].kind], 0);
  return [name(id), `\`${r.join('/')}\``, b.n, t.speed.toFixed(2), t.capacity, k('graze') + k('fang'), k('sense'), n, t.birth.toFixed(1), rest, b.mode === 1 ? eggCost(b, P).time : b.mode === 2 ? wombCost(b, P).time : 0];
}));
{
  // 体数をそろえた18シード（11〜28）のまとめ。直接出生との差は、同じシード同士で引く
  const pick = (id: string) => rows.filter((r) => r.place === '通常' && r.id === id && !r.keep && !r.womb && (id[0] === '虎' ? r.set === 'even' : id === '虫直' ? r.set === 'even' : r.set === 'base' || r.set === 'check')).sort((a, b) => a.seed - b.seed);
  table('まとめ：体数をそろえた18シード（11〜28、8,000ステップ）', ['設計', '試行', '投入体数', '占有率 平均±ばらつき', '絶滅', '同じシードの直接出生より 多い／少ない／同じ', '一度も始められない親', '投入親1体あたり独立した子', '同・自分も子を独立させた子', '独立から500ステップ後の生存', '食べずに餓死'], ['狐', '虎', '虫'].flatMap((f) => ['直', '重', '卵', '胎'].map((k) => {
    const v = pick(f + k), base = pick(`${f}直`), d = v.map((r, i) => r.share - base[i].share), R = S(v, (r) => r.roots.n), K = S(v, (r) => r.kids.watched), near = (x: number) => Math.abs(x) < 0.05;
    return [name(f + k), v.length, [...new Set(v.map((r) => r.placed))].join('・'), `${n1(avg(v.map((r) => r.share)))}±${n1(sd(v.map((r) => r.share)))}`, `${v.filter((r) => r.gone !== null).length}/${v.length}`, k === '直' ? '—' : `${d.filter((x) => x > 0 && !near(x)).length}／${d.filter((x) => x < 0 && !near(x)).length}／${d.filter(near).length}`, pct(S(v, (r) => r.roots.never), R), n2(S(v, (r) => r.roots.kids) / R), n2(S(v, (r) => r.roots.heirs) / R), pct(S(v, (r) => r.kids.alive), K), pct(S(v, (r) => r.kids.starvedUnfed), K)];
  })));
}
for (const [title, set] of [['繁殖の比較・シード11〜16（8,000ステップ）', ['base']], ['繁殖の再確認・シード17〜28（8,000ステップ）', ['check']], ['放す体数をそろえた組（通常はシード11〜28・8,000ステップ、ほかは11〜16・4,000ステップ）', ['even']], ['親に残す量・シード17〜28', ['keep']], ['妊娠で親に残す量50%（通常はシード11〜28・8,000、いまの14種は11〜16・8,000、ほかは11〜16・4,000ステップ）', ['womb']], ['長期・30,000ステップ（シード11〜16）', ['long']], ['長期・妊娠で親に残す量50%（シード11〜16）', ['womblong']], ['いまの14種の世界（シード11〜16）', ['now']], ['ハエトリの多い・いない環境（4,000ステップ）', ['trap']], ['獲物の少ない環境の大型肉食（4,000ステップ）', ['scarce']], ['いつ動くか（4,000ステップ・直接出生に固定）', ['move']]] as [string, string[]][]) {
  const g = groupsOf(set);
  if (!g.length) continue;
  table(`${title}：広がり`, ['設計', '試行', '投入体数', '占有率 平均±ばらつき', '最小〜最大', '絶滅', '卵の面積（マス）', '孵化待ちの卵'], g.map((v) => [label(v[0]), v.length, [...new Set(v.map((r) => r.placed))].join('・'), `${n1(avg(v.map((r) => r.share)))}±${n1(sd(v.map((r) => r.share)))}`, `${n1(Math.min(...v.map((r) => r.share)))}〜${n1(Math.max(...v.map((r) => r.share)))}`, `${v.filter((r) => r.gone !== null).length}/${v.length}`, n1(avg(v.map((r) => r.eggArea))), n1(avg(v.map((r) => r.waiting)))]));
  table(`${title}：親`, ['設計', '投入親の寿命（死んだ親の平均）', '一度も始められない親', '直後の残量', '100ステップ以内の餓死', '妊娠中の死亡／全死亡', '投入親1体あたり独立した子', '同・自分も子を独立させた子'], g.map((v) => { const R = S(v, (r) => r.roots.n); return [label(v[0]), W(v, (r) => r.roots.life, (r) => r.roots.dead)?.toFixed(0) ?? '—', pct(S(v, (r) => r.roots.never), R), `${((W(v, (r) => r.parents.low, (r) => r.parents.events) ?? 0) * 100).toFixed(0)}%`, `${pct(S(v, (r) => r.parents.starved100), S(v, (r) => r.parents.events))}`, `${S(v, (r) => r.parents.pregnantDeaths)}/${S(v, (r) => r.parents.deaths)}`, n2(S(v, (r) => r.roots.kids) / R), n2(S(v, (r) => r.roots.heirs) / R)]; }));
  table(`${title}：子`, ['設計', '開始', '独立', '途中で失った（食べられた卵／枯渇／親の死／胎盤）', '終了時に途中', '500ステップ追えた子', '500ステップ後も生存', '何か食べた', '生きた獲物・植物・卵を食べた', '最初が死骸', '初食まで', '食べずに餓死', '食べずに被食', '子を独立させた'], g.map((v) => { const K = S(v, (r) => r.kids.watched), q = (f: (r: Row) => number) => pct(S(v, f), K), b = (f: (r: Row) => number) => S(v, f); return [label(v[0]), b((r) => r.brood.began) || '—', b((r) => r.brood.independent), v[0].id.match(/[卵胎]$/) ? `${b((r) => r.brood.eaten)}／${b((r) => r.brood.dry)}／${b((r) => r.brood.lostParent)}／${b((r) => r.brood.lostOrgan)}` : '—', v[0].id.match(/[卵胎]$/) ? b((r) => r.brood.inside) : '—', K, q((r) => r.kids.alive), q((r) => r.kids.fed), q((r) => r.kids.fedLive), q((r) => r.kids.firstCarrion), W(v, (r) => r.kids.toFood, (r) => r.kids.fed)?.toFixed(0) ?? '—', q((r) => r.kids.starvedUnfed), q((r) => r.kids.eatenUnfed), q((r) => r.kids.parentsIn)]; }));
}
{
  const g = groupsOf(['move']);
  table('いつ動くか：探し方', ['設計', '初めて見つけるまで', '見つけてから初食まで', '見つける前に触れて食べた', '一度も見つけずに餓死', '1ステップの移動（マス）', '1ステップの移動の費用'], g.map((v) => { const K = S(v, (r) => r.kids.watched); return [label(v[0]), n1(W(v, (r) => r.walk.toSpot, (r) => r.kids.watched)), n1(W(v, (r) => r.walk.spotToFood, (r) => r.kids.watched)), pct(S(v, (r) => r.walk.blindFood), K), pct(S(v, (r) => r.walk.starvedUnseen), K), W(v, (r) => r.walk.dist, (r) => r.kids.n)?.toFixed(3) ?? '—', W(v, (r) => r.walk.energy, (r) => r.kids.n)?.toFixed(4) ?? '—']; }));
  const pace = groupsOf(['pace']);
  if (pace.length) {
    const ST = [['growing', '育っている'], ['hungry', '親の栄養不足'], ['port', '生殖細胞がない'], ['space', '空きがない'], ['due', '出産の直前']] as const;
    table('独立までの時間と、妊娠が止まる理由（シード11〜16）', ['設計', '独立した子', '開始から独立まで 平均', '最長', ...ST.map(([, n]) => n)], pace.map((v) => { const all = S(v, (r) => Object.values(r.brood.state ?? {}).reduce((a, b) => a + b, 0)); return [label(v[0]), S(v, (r) => r.brood.tookN ?? 0), W(v, (r) => r.brood.took ?? null, (r) => r.brood.tookN ?? 0)?.toFixed(0) ?? '—', Math.max(...v.map((r) => r.brood.tookMax ?? 0)), ...ST.map(([k]) => pct(S(v, (r) => r.brood.state?.[k] ?? 0), all))]; }));
    const same = rows.filter((r) => r.set === 'pace').every((r) => { const b = rows.find((x) => x.set === 'base' && x.id === r.id && x.seed === r.seed); return b?.share === r.share && b.brood.independent === r.brood.independent; });
    out.push('', `同じ試行の測り直しで、占有率と独立数が最初の測定と${same ? '一致した' : '一致しなかった'}。`);
  }
  const t = groupsOf(['trap']), of = (m: Sum) => { const all = Object.values(m).reduce((a, b) => a + b, 0); return `${m['ハエトリ'] ?? 0}/${all}`; }, add = (l: Sum[]) => l.reduce<Sum>((a, m) => { for (const [k, v] of Object.entries(m)) a[k] = (a[k] ?? 0) + v; return a; }, {});
  table('ハエトリに食べられた数／全死因', ['設計', '投入時のハエトリ（平均）', '投入した親', '卵', '独立した子'], t.map((v) => [label(v[0]), avg(v.map((r) => r.before['ハエトリ'] ?? 0)).toFixed(0), of(add(v.map((r) => r.roots.by))), v[0].id.endsWith('卵') ? of(add(v.map((r) => r.brood.eggBy))) : '—', of(add(v.map((r) => r.kids.by)))]));
  const world = [['base', 11, 16], ['check', 17, 28]] as const, kinds = ['植物', '食虫植物', '草食', '肉食', '雑食', '分解'];
  for (const [set, a, z] of world) { const zero = rows.filter((r) => r.set === set && !r.id); table(`世界への影響・シード${a}〜${z}（後半2,000ステップの平均D2量。調査対象は除く）`, ['放した設計', ...kinds], [['なし', ...kinds.map((k) => avg(zero.map((r) => r.groups[k] ?? 0)).toFixed(0))], ...groupsOf([set]).map((v) => [label(v[0]), ...kinds.map((k) => avg(v.map((r) => r.groups[k] ?? 0)).toFixed(0))])]); }
  const pre = rows.filter((r) => r.set === 'scarce'), norm = rows.filter((r) => r.set === 'base' && !r.id);
  const herb = (r: Row) => ['コダニ', 'ハネムシ', 'ヨロイガメ'].reduce((a, k) => a + (r.before[k] ?? 0), 0);
  out.push('', `投入時の草食の数（平均）：通常 ${avg(norm.map(herb)).toFixed(0)}体、獲物少 ${avg(pre.map(herb)).toFixed(0)}体。`);
  table('シードごとの占有率', ['組', '設計', 'シードごとの値（シード:%。×は絶滅）'], Object.keys(SETS).flatMap((s) => groupsOf([s]).map((v) => [s, label(v[0]), v.map((r) => `${r.seed}:${n1(r.share)}${r.gone !== null ? '×' : ''}`).join(' ')])));
}
writeFileSync('docs/data/report-11-tables.md', `${out.join('\n')}\n`);
writeFileSync('docs/data/report-11.json', `[\n${rows.map((r) => JSON.stringify(r)).join(',\n')}\n]\n`);
console.log(`${rows.length}試行を集計。足りない試行：${Object.entries(SETS).map(([k, v]) => [k, v.length - rows.filter((r) => r.set === k).length] as const).filter(([, n]) => n > 0).map(([k, n]) => `${k} ${n}`).join('、') || 'なし'}`);

