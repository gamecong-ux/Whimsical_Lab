/**
 * 第10回の調査をまとめて測る。1つの測定が1ファイルで、済んだものは飛ばすので、止めても同じコマンドで続きから再開できる。
 *   npm run survey -- density            評価方法の比較（自動240種、上位の測り直し、一部変更22種）
 *   npm run survey -- world              サンプル11種だけの世界（シード7〜30、30,000ステップ）
 *   npm run survey -- laws 11-16         殻と肉食の案（S0〜S5、M1〜M4）。シードは変えられる
 *   npm run survey -- candidates         新しいサンプル生物の候補探し（12系統）
 *   npm run survey -- laws 17-22 S0,S4   案をしぼって別のシードで確かめる
 * 結果は survey-out/（Git に入れない）。集計は npm run survey-report。同時に動かす数は JOBS=8 で変えられる。
 */
import { spawn } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { SAMPLES } from '../src/life/samples.ts';
import { mutate, NICHES, randomCandidate, type Candidate } from './candidates.ts';
import { LAWS } from './laws.ts';

const OUT = 'survey-out', JOBS = Number(process.env.JOBS ?? 8);
mkdirSync(OUT, { recursive: true });
type Job = [file: string, args: string[]];
async function runAll(jobs: Job[]): Promise<void> {
  const queue = jobs.filter(([f]) => !existsSync(`${OUT}/${f}`)), start = Date.now();
  let done = 0;
  const worker = async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      const [file, args] = job, part = `${OUT}/${file}.part`;
      await new Promise<void>((ok, fail) => {
        const p = spawn(process.execPath, ['--experimental-strip-types', '--no-warnings', 'scripts/advantage.ts', ...args], { stdio: ['ignore', 'pipe', 'inherit'] }), out = createWriteStream(part);
        p.stdout.pipe(out);
        let code: number | null = null;
        p.on('close', (c) => { code = c; if (out.writableFinished) end(); });
        out.on('finish', () => { if (code !== null) end(); });
        const end = () => { if (code) fail(new Error(`${file} が失敗（${code}）`)); else { renameSync(part, `${OUT}/${file}`); ok(); } };
      });
      done++;
    }
  };
  await Promise.all(Array.from({ length: JOBS }, worker));
  console.log(`${done}件を測定、${jobs.length - done}件は済み（${Math.round((Date.now() - start) / 1000)}秒）`);
}
const range = (s: string) => s.split(',').flatMap((p) => { const [a, b] = p.split('-').map(Number); return Array.from({ length: (b ?? a) - a + 1 }, (_, i) => a + i); });
interface Row { id: string; cells: unknown; D: number[]; gone: number | null; popAvg: number }
const read = (prefix: string): Row[] => readdirSync(OUT).filter((f) => f.startsWith(prefix) && f.endsWith('.jsonl')).flatMap((f) => readFileSync(`${OUT}/${f}`, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Row));

const [mode, a, b] = process.argv.slice(2);
if (mode === 'density') {
  await runAll(Array.from({ length: 24 }, (_, i): Job => [`random-${String(i).padStart(2, '0')}.jsonl`, ['random', String(i * 10), String(i * 10 + 10)]]));
  // 役割ごとに、D0〜D3 のそれぞれで上位5種。どの数え方で選ばれたかも残す
  const all = read('random-'), picks = new Map<string, { row: Row; by: string[] }>();
  for (const [d, name] of ['D0', 'D1', 'D2', 'D3'].entries()) for (const role of new Set(all.map((r) => r.id.replace(/\d+$/, '')))) {
    for (const row of all.filter((r) => r.id.replace(/\d+$/, '') === role).sort((x, y) => y.D[d] - x.D[d]).slice(0, 5)) {
      if (!picks.has(row.id)) picks.set(row.id, { row, by: [] });
      picks.get(row.id)!.by.push(name);
    }
  }
  const list = [...picks.values()].map(({ row, by }) => ({ id: row.id, by, cells: row.cells }));
  writeFileSync(`${OUT}/picks.json`, JSON.stringify(list));
  await runAll([11, 12, 13, 14].flatMap((s): Job[] => [[`samples-${s}.jsonl`, ['samples', String(s)]], [`picks-${s}.jsonl`, ['list', `${OUT}/picks.json`, String(s)]]])
    .concat(range('11-16').map((s): Job => [`variants-${s}.jsonl`, ['list', 'scripts/data/variants.json', String(s)]])));
} else if (mode === 'world') {
  await runAll(range(a ?? '7-30').map((s): Job => [`world-${s}.jsonl`, ['world', String(s), b ?? '30000']]));
} else if (mode === 'laws') {
  const variants = JSON.parse(readFileSync('scripts/data/variants.json', 'utf8')) as Row[];
  const wanted = ['大植物・元(殻3生殖3)', '大植物・殻を光合成に', '大植物・殻を貯蔵に', '小植物・元(殻1生殖1)', '小植物・殻を光合成に', '肉食＋貯蔵'];
  const samples = SAMPLES.filter((s) => ['ハネムシ', 'ヨロイガメ', 'カケギツネ', 'オオトラ', 'ザッショク'].includes(s.name)).map((s) => ({ id: s.name, cells: s.cells }));
  writeFileSync(`${OUT}/laws.json`, JSON.stringify([...variants.filter((v) => wanted.includes(v.id)), ...samples]));
  await runAll((b ? b.split(',') : Object.keys(LAWS).filter((l) => /^[SM]/.test(l))).flatMap((law) => range(a ?? '11-16').flatMap((s): Job[] => [
    [`law-${law}-${s}.jsonl`, ['list', `${OUT}/laws.json`, String(s), law]], [`lawworld-${law}-${s}.jsonl`, ['world', String(s), '8000', law]]])));
} else if (mode === 'candidates') {
  const niches = Object.keys(NICHES), put = (name: string, list: Candidate[]) => writeFileSync(`${OUT}/${name}.json`, JSON.stringify(list));
  const known = new Map<string, Candidate>();
  /** 系統ごとに、どのシードでも生き残ったものを優先し、D2占有率の平均が高い順に取る */
  const best = (prefix: string, n: number) => {
    const g = new Map<string, Row[]>();
    for (const r of read(prefix)) g.set(r.id, [...(g.get(r.id) ?? []), r]);
    const list = [...g].map(([id, v]) => ({ c: known.get(id)!, gone: v.filter((r) => r.gone !== null).length, v: v.reduce((a, r) => a + r.D[2], 0) / v.length }));
    return niches.flatMap((k) => list.filter((x) => x.c.niche === k).sort((a, b) => a.gone - b.gone || b.v - a.v).slice(0, n).map((x) => x.c));
  };
  const remember = (list: Candidate[]) => { for (const c of list) known.set(c.id, c); return list; };
  // 1. ふるい分け：1系統28種を1シードずつ
  await runAll(niches.flatMap((k, i): Job[] => { const list = remember(Array.from({ length: 28 }, (_, n) => randomCandidate(k, n))); return [0, 1, 2, 3].map((q) => { const f = `cand1-${i}-${q}`; put(f, list.filter((_, n) => n % 4 === q)); return [`${f}.jsonl`, ['list', `${OUT}/${f}.json`, String(31 + q)]]; }); }));
  // 2. 改良：上位3種と、その1か所違いを5種ずつ。2シード
  const second = remember(best('cand1-', 3).flatMap((c) => [c, ...Array.from({ length: 5 }, (_, n) => mutate(c, n))]));
  const chunks = Array.from({ length: 24 }, (_, i) => second.filter((_, n) => n % 24 === i));
  await runAll(chunks.flatMap((list, i): Job[] => { put(`cand2-${i}`, list); return [35, 36].map((s) => [`cand2-${i}-${s}.jsonl`, ['list', `${OUT}/cand2-${i}.json`, String(s)]]); }));
  // 3. 確認：系統ごとの上位3種を、選ぶのに使っていない8シードで
  put('cand3', best('cand2-', 3));
  await runAll(range('41-48').map((s): Job => [`cand3-${s}.jsonl`, ['list', `${OUT}/cand3.json`, String(s)]]));
} else console.log('density / world / laws / candidates のどれかを指定してください');
