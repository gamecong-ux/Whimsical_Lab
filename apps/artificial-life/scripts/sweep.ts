/**
 * 設定の候補を並べて、同じ設計・同じシードの総当たりで比べる。値を決める前の下調べ用。
 *   npm run sweep -- --rule v3 --seeds 2 --from 5001 --try moveCostPerCell=0.02 --try moveCostPerCell=0.02,upkeepPerCell=0.03
 *   --try を付けない土台のルールも、最初の列に出る／--extra ファイル.json  設計を追加（形式は options.ts）
 *
 * 引き分けは0.5勝なので、共倒れが多いと勝率は50%に寄り、釣り合って見える。
 * そのため「どちらも勝つ組」（両方が2割以上の試合で実際に勝った組）を別に数える。
 */
import { PARAM_SPECS, sanitizeParams } from '../src/sim/params.ts';
import { checkDesign } from '../src/sim/design.ts';
import { SAMPLE_GROUPS } from '../src/sim/samples.ts';
import { designsFrom, number, rulesFromArgs } from './options.ts';
import { closePool, playAll, scoreA, type Job } from './pool.ts';

const seeds = number('--seeds', 2);
const from = number('--from', 1);
const tries = process.argv.flatMap((v, i, all) => (all[i - 1] === '--try' ? [v] : []));
const base = rulesFromArgs();
// 土台のルールで使えない細胞を持つサンプルは外す
const entrants = [...SAMPLE_GROUPS.flatMap((g) => g.samples).map(({ name, cells }) => ({ name, cells })), ...designsFrom('--extra')]
  .filter((e) => !checkDesign(e.cells, base).errors.length);
const n = entrants.length;
const pct = (v: number) => `${Math.round(v * 100)}%`;

const summary: Record<string, Record<string, string | number>> = {};
const wins: Record<string, Record<string, string>> = Object.fromEntries(entrants.map((e) => [e.name, {}]));
for (const text of ['', ...tries]) {
  const changes = Object.fromEntries(text.split(',').filter(Boolean).map((v) => {
    const [key, value] = v.split('=');
    if (!PARAM_SPECS.some((s) => s.key === key)) throw new Error(`知らない設定です：${key}`);
    return [key, Number(value)];
  }));
  const params = sanitizeParams({ ...base, ...changes });
  const jobs: (Job & { a: number; b: number })[] = [];
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) for (let s = 0; a !== b && s < seeds; s++) {
    jobs.push({ a, b, designs: [entrants[a].cells, entrants[b].cells], params, seed: from + s });
  }
  const results = await playAll(jobs);
  const won = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  const score = new Array<number>(n).fill(0);
  let both = 0;
  let late = 0;
  results.forEach((r, i) => {
    const { a, b } = jobs[i];
    const v = scoreA(r);
    score[a] += v;
    score[b] += 1 - v;
    if (v === 1) won[a][b]++;
    if (v === 0) won[b][a]++;
    if (r.populations[0] + r.populations[1] === 0) {
      both++;
      if (r.firstOut !== null) late++;
    }
  });
  const need = 0.2 * 2 * seeds;
  let open = 0;
  for (let a = 0; a < n; a++) for (let b = 0; b < a; b++) if (won[a][b] >= need && won[b][a] >= need) open++;
  const rates = score.map((v) => v / (2 * seeds * (n - 1)));
  const best = rates.indexOf(Math.max(...rates));
  const ends = results.map((r) => r.extinctAt || params.maxSteps).sort((x, y) => x - y);
  const name = text || '土台';
  summary[name] = {
    首位: `${entrants[best].name} ${pct(rates[best])}`, どちらも勝つ組: `${open}/${(n * (n - 1)) / 2}`,
    両者絶滅: pct(both / jobs.length), うち片方が先: pct(late / jobs.length), 最初の絶滅: ends[ends.length >> 1],
  };
  entrants.forEach((e, i) => { wins[e.name][name] = pct(rates[i]); });
}
await closePool();
console.log(`シード ${from}〜${from + seeds - 1}、各組 ${seeds}×両側`);
console.table(summary);
console.table(wins);
