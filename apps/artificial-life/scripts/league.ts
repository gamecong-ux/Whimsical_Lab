/**
 * 描画なしの総当たり戦。全組を両側入れ替えて行い、相性・絶滅・行動の指標を数字で見る。
 *   npm run league -- --rule v3 --seeds 20 --from 1001
 *   npm run league -- --seeds 5 mouthUpkeepFactor=2 foodEnergy=4
 *   --spec 仕様書の仮値／--brief 表を省く／--sides チームA・B別の表も出す
 *   --all    第2回で見つかった設計も加える
 *   --v3     第3回で見つかった設計も加える
 *   --f      実験F（移動コスト）で見つかった設計も加える
 *   --g      実験G（消化時間）で見つかった設計も加える
 *   --extra ファイル.json  設計を追加（形式は options.ts）／--only-extra サンプル6種を外す
 */
import { checkDesign } from '../src/sim/design.ts';
import { F_SAMPLES, FOUND_SAMPLES, G_SAMPLES, SAMPLES, V3_SAMPLES } from '../src/sim/samples.ts';
import { designsFrom, flag, number, rulesFromArgs } from './options.ts';
import { closePool, playAll, scoreA, type Job } from './pool.ts';

const seeds = number('--seeds', 10);
const from = number('--from', 1);
const params = rulesFromArgs();
const entrants = [
  ...(flag('--only-extra') ? [] : SAMPLES.map((s) => ({ name: s.name, cells: s.cells }))),
  ...(flag('--all') ? FOUND_SAMPLES.map((s) => ({ name: s.name, cells: s.cells })) : []),
  ...(flag('--v3') ? V3_SAMPLES.map((s) => ({ name: s.name, cells: s.cells })) : []),
  ...(flag('--f') ? F_SAMPLES.map((s) => ({ name: s.name, cells: s.cells })) : []),
  ...(flag('--g') ? G_SAMPLES.map((s) => ({ name: s.name, cells: s.cells })) : []),
  ...designsFrom('--extra'),
].filter((e) => !checkDesign(e.cells, params).errors.length); // ルールで使えない細胞を持つ設計は外す
const n = entrants.length;
const jobs: (Job & { a: number; b: number })[] = [];
for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) for (let s = 0; s < seeds; s++) {
  jobs.push({ a, b, designs: [entrants[a].cells, entrants[b].cells], params, seed: from + s });
}
const results = await playAll(jobs);
await closePool();

const grid = () => Array.from({ length: n }, () => new Array<number>(n).fill(0));
const asA = grid();
const won = grid();
const popA = grid();
const popB = grid();
const sum = entrants.map(() => ({ births: 0, starved: 0, eaten: 0, food: 0, prey: 0, blocked: 0, draws: 0, moves: 0, life: 0, alive: 0 }));
const extinctAt: number[] = [];
let both = 0;
let late = 0;
let one = 0;
let capped = 0;
let draws = 0;
let mirror = 0;
results.forEach((r, i) => {
  const { a, b } = jobs[i];
  asA[a][b] += scoreA(r) / seeds;
  popA[a][b] += r.populations[0] / seeds;
  popB[a][b] += r.populations[1] / seeds;
  if (scoreA(r) === 1) won[a][b]++;
  if (scoreA(r) === 0) won[b][a]++;
  if (r.populations[0] + r.populations[1] === 0 && r.firstOut !== null) late++;
  if (a === b) mirror += scoreA(r);
  if (r.populations[0] + r.populations[1] === 0) both++;
  else if (r.populations.includes(0)) one++;
  if (r.extinctAt) extinctAt.push(r.extinctAt);
  if (r.capped) capped++;
  if (scoreA(r) === 0.5) draws++;
  [a, b].forEach((who, side) => {
    const t = r.teams[side];
    const s = sum[who];
    s.births += t.births; s.starved += t.starved; s.eaten += t.eaten; s.food += t.foodEaten;
    s.blocked += t.birthsBlocked;
    if (a !== b && scoreA(r) === 0.5) s.draws++;
    s.prey += t.cellsEaten; s.moves += t.moves; s.life += t.lifeSteps; s.alive += r.populations[side];
  });
});

const pct = (v: number) => `${Math.round(v * 100)}%`;
const table = (cell: (a: number, b: number) => string) =>
  Object.fromEntries(entrants.map((e, a) => [e.name, Object.fromEntries(entrants.map((o, b) => [o.name, cell(a, b)]))]));
/** 両側を合わせた勝率。A側の点と、相手がA側のときの残り点を平均する。 */
const rate = (a: number, b: number) => (asA[a][b] + 1 - asA[b][a]) / 2;

console.log(`設定 ${JSON.stringify(params)}\nシード ${from}〜${from + seeds - 1}、各組 ${seeds}×両側、全${jobs.length}試合`);
if (!flag('--brief')) {
  console.log('行の設計の勝率（引き分け0.5、両側合計）');
  console.table(table((a, b) => (a === b ? '-' : pct(rate(a, b)))));
  if (flag('--sides')) {
    console.log('行＝チームA、列＝チームB。Aの勝率と終了時の平均個体数');
    console.table(table((a, b) => `${pct(asA[a][b])} (${Math.round(popA[a][b])}-${Math.round(popB[a][b])})`));
  }
}
const matches = 2 * n * seeds;
console.table(Object.fromEntries(entrants.map((e, a) => {
  const others = entrants.map((_, b) => b).filter((b) => b !== a);
  const s = sum[a];
  return [e.name, {
    総合勝率: pct(others.reduce((t, b) => t + rate(a, b), 0) / others.length),
    [`対${entrants[0].name}`]: a === 0 ? '-' : pct(rate(a, 0)),
    引き分け: pct(s.draws / (matches - 2 * seeds)),
    終了時個体: +(s.alive / matches).toFixed(1),
    出生: Math.round(s.births / matches), 場所なし: Math.round(s.blocked / matches), 餓死: Math.round(s.starved / matches), 被食: Math.round(s.eaten / matches),
    餌: Math.round(s.food / matches), 敵細胞: Math.round(s.prey / matches),
    平均速度: +(s.moves / Math.max(1, s.life)).toFixed(2),
  }];
})));
extinctAt.sort((a, b) => a - b);
const quartile = (q: number) => extinctAt[Math.floor((extinctAt.length - 1) * q)] ?? '-';
const share = (v: number) => pct(v / jobs.length);
console.log(`引き分け ${share(draws)}（うち両者絶滅 ${share(both)}）／両者絶滅 ${share(both)}／片方絶滅 ${share(one)}／両者生存 ${share(jobs.length - both - one)}／上限到達 ${share(capped)}` +
  `／最初の絶滅 中央値 ${quartile(0.5)}（四分位 ${quartile(0.25)}〜${quartile(0.75)}）` +
  `／同じ設計どうしのA側勝率 ${pct(mirror / (n * seeds))}（${n * seeds}試合）`);
// 引き分けは0.5勝なので、共倒れが多いと勝率は50%に寄る。実際に両方が勝っている組を別に数える
let open = 0;
for (let a = 0; a < n; a++) for (let b = 0; b < a; b++) if (Math.min(won[a][b], won[b][a]) >= 0.2 * 2 * seeds) open++;
console.log(`どちらも2割以上勝つ組 ${open}/${(n * (n - 1)) / 2}／両者絶滅のうち、片方が先に絶滅していた試合 ${late}/${both}`);
