import type { Design } from '../sim/design.ts';
import type { Params } from '../sim/params.ts';
import { scoreA, type Job } from '../sim/play.ts';
import type { ReasonId } from '../sim/review.ts';
import type { BatchReply } from './batch.worker.ts';

export const BATCH_SEEDS = 20;

export interface ReasonCount {
  id: ReasonId;
  count: number;
  /** その設計が負けた試合の数 */
  of: number;
}
/** チームAの設計から見た結果。側を入れ替えた試合も、設計に合わせて数える。 */
export interface BatchSummary {
  wins: number;
  losses: number;
  draws: number;
  /** 引き分けのうち、両チームとも絶滅した数 */
  bothExtinct: number;
  /** 引き分けを0.5とした勝率 */
  rate: number;
  /** それぞれの設計が負けた試合で、いちばん多かった理由 */
  reasons: [ReasonCount | null, ReasonCount | null];
}

/** 続き番号のシードで、1組を側を入れ替えながら戦わせる依頼を作る。偶数番目がそのまま、奇数番目が入れ替え。 */
export function batchJobs([a, b]: readonly [Design, Design], params: Params, seed: number): Job[] {
  return Array.from({ length: BATCH_SEEDS }, (_, i) => (seed + i) >>> 0).flatMap((s): Job[] => [
    { designs: [a, b], params, seed: s }, { designs: [b, a], params, seed: s },
  ]);
}

/** batchJobs の順に並んだ結果をまとめる。 */
export function summarize(replies: readonly BatchReply[]): BatchSummary {
  const s = { wins: 0, losses: 0, draws: 0, bothExtinct: 0 };
  const seen = [new Map<ReasonId, number>(), new Map<ReasonId, number>()];
  replies.forEach((r, i) => {
    const swapped = i % 2 === 1;
    const score = swapped ? 1 - scoreA(r) : scoreA(r);
    if (score === 0.5) {
      s.draws++;
      if (r.populations[0] === 0) s.bothExtinct++;
      return;
    }
    const loser = score === 1 ? 1 : 0;
    if (loser === 0) s.losses++;
    else s.wins++;
    if (r.loser === null || r.reason === null) return;
    if ((swapped ? 1 - r.loser : r.loser) === loser) seen[loser].set(r.reason, (seen[loser].get(r.reason) ?? 0) + 1);
  });
  const top = (design: 0 | 1): ReasonCount | null => {
    const best = [...seen[design]].sort((x, y) => y[1] - x[1])[0];
    return best ? { id: best[0], count: best[1], of: design === 0 ? s.losses : s.wins } : null;
  };
  return { ...s, rate: (s.wins + s.draws / 2) / Math.max(1, replies.length), reasons: [top(0), top(1)] };
}

/** 画面を止めないよう、別スレッドで試合を進める。stop() で中止できる。 */
export function runBatch(jobs: readonly Job[], onProgress: (done: number) => void): { result: Promise<BatchSummary>; stop: () => void } {
  const size = Math.min(6, jobs.length, Math.max(1, (navigator.hardwareConcurrency || 4) - 2));
  const workers = Array.from({ length: size }, () =>
    new Worker(new URL('./batch.worker.ts', import.meta.url), { type: 'module' }));
  const stop = () => workers.forEach((w) => w.terminate());
  const result = new Promise<BatchSummary>((resolve, reject) => {
    const replies = new Array<BatchReply>(jobs.length);
    let next = 0;
    let done = 0;
    for (const worker of workers) {
      let index = 0;
      const feed = () => {
        if (next >= jobs.length) return;
        index = next++;
        worker.postMessage(jobs[index]);
      };
      worker.onmessage = (e: MessageEvent<BatchReply>) => {
        replies[index] = e.data;
        onProgress(++done);
        if (done < jobs.length) return feed();
        stop();
        resolve(summarize(replies));
      };
      worker.onerror = (e) => {
        stop();
        reject(new Error(e.message || '計算を始められませんでした'));
      };
      feed();
    }
  });
  return { result, stop };
}
