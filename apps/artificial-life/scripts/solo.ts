/**
 * ソロゲームの検証。画面と同じ launch / judge を使い、通常操作で選べる場所から放す。
 * node --experimental-strip-types scripts/solo.ts base 面の番号…       … 放さずに進め、DNA量の移り変わりを見る
 * node --experimental-strip-types scripts/solo.ts run 出力.jsonl        … 標準入力の {stage,rows|name,x,y,cap} を1行ずつ測る（JOBS で並列数）
 */
import { spawn } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import type { Dna } from '../src/life/dna.ts';
import { draw } from '../src/life/samples.ts';
import { buildStage, dnaNow, judge, launch, releaseCount, SOLO_WEIGHTS, wild, type Stage } from '../src/life/solo.ts';
import { STAGES } from '../src/life/stages.ts';
import { dnaOf } from '../src/life/score.ts';
import { stepWorld } from '../src/life/world.ts';

/** 比べる設計。見本の番号か、形をそのまま書く */
export const NAMED: Record<string, string[]> = { '殻を運動に': ['^gh', 'g^g', '.o.'] };
export function designOf(rows: string): Dna {
  const cells = NAMED[rows] ? draw(...NAMED[rows]) : /^[a-z]+$/.test(rows) && rows.length > 2 && wildOk(rows) ? wild(rows).cells : draw(...rows.split('/'));
  return { name: '挑戦者', color: '#ffffff', cells, mine: true };
}
const wildOk = (id: string) => { try { return !!wild(id).cells; } catch { return false; } };
export interface Job { stage: string; rows: string; x: number; y: number; cap?: number; more?: Partial<Stage> }
export interface Result extends Job { count: number; done: number; state: string; end: number; total: number; first: number | null; bestRank: number; bestShare: number; births: number; pop: number; top: string; dna: number }
export function play(job: Job, list: readonly Stage[] = STAGES): Result {
  const stage = { ...list.find((s) => s.id === job.stage)!, ...job.more }, w = buildStage(stage), dna = designOf(job.rows), got = launch(w, dna, job.x, job.y), cap = job.cap ?? 10000;
  if (!got) return { ...job, count: releaseCount(dna.cells), done: 0, state: 'noplace', end: 0, total: 0, first: null, bestRank: 0, bestShare: 0, births: 0, pop: 0, top: '', dna: 0 };
  const { race, done } = got;
  while (race.state === 'run' && w.tick - race.from < cap) { stepWorld(w); judge(w, race); }
  const me = w.species[race.own], top = [...w.species].sort((a, b) => dnaOf(b.tally, SOLO_WEIGHTS) - dnaOf(a.tally, SOLO_WEIGHTS)).slice(0, 3).map((s) => `${s.name}${dnaOf(s.tally, SOLO_WEIGHTS).toFixed(0)}`).join(' ');
  return { ...job, count: releaseCount(dna.cells), done, state: race.state, end: race.end || cap, total: race.total, first: race.first, bestRank: race.bestRank, bestShare: +race.bestShare.toFixed(1), births: me.births, pop: me.pop, top, dna: +dnaNow(w, race.own).toFixed(1) };
}
const keyOf = (j: Job) => JSON.stringify([j.stage, j.rows, j.x, j.y, j.cap ?? 10000, j.more ?? null]);

if (process.argv[1]?.endsWith('solo.ts')) {
  const [mode, ...rest] = process.argv.slice(2);
  const list = process.env.STAGES_FROM ? (await import(process.env.STAGES_FROM)).STAGES as Stage[] : STAGES;
  if (mode === 'base') {
    for (const no of rest) {
      const s = list.find((v) => String(v.no) === no || v.id === no)!, t0 = Date.now(), w = buildStage(s), built = Date.now() - t0, marks = [0, 250, 500, 1000, 2000, 3000, 5000, 7000, 10000], rows = w.species.map((v) => [v.name] as string[]);
      const from = w.tick;
      for (const m of marks) { while (w.tick - from < m) stepWorld(w); w.species.forEach((v, i) => rows[i].push(`${dnaOf(v.tally, SOLO_WEIGHTS).toFixed(0)}`)); }
      console.log(`== ${s.no} ${s.name} ${w.width}×${w.height} 作る${built}ms 全体${Date.now() - t0}ms\n${['　', ...marks].join('\t')}\n${rows.map((r) => r.join('\t')).join('\n')}`);
    }
  } else if (mode === 'one') {
    const [file, out, part, of] = rest;
    readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Job).forEach((j, i) => { if (i % Number(of) === Number(part)) appendFileSync(out, `${JSON.stringify(play(j, list))}\n`); });
  } else if (mode === 'run') {
    const out = rest[0], have = new Set(existsSync(out) ? readFileSync(out, 'utf8').trim().split('\n').filter(Boolean).map((l) => keyOf(JSON.parse(l) as Job)) : []);
    const jobs = readFileSync(0, 'utf8').trim().split('\n').filter(Boolean).filter((l) => !have.has(keyOf(JSON.parse(l) as Job))), todo = `${out}.todo`, n = Math.min(Number(process.env.JOBS ?? 10), jobs.length), t0 = Date.now();
    if (n) {
      writeFileSync(todo, jobs.join('\n'));
      await Promise.all(Array.from({ length: n }, (_, i) => new Promise<void>((ok, no) => spawn(process.execPath, ['--experimental-strip-types', '--no-warnings', process.argv[1], 'one', todo, out, String(i), String(n)], { stdio: 'inherit' }).on('exit', (c) => (c ? no(new Error(`終了 ${c}`)) : ok())))));
    }
    console.log(`${jobs.length}件 ${((Date.now() - t0) / 1000).toFixed(0)}秒`);
  }
}
