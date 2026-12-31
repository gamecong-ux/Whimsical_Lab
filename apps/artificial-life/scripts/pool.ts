/** 試合をCPUの空きに割り振ってまとめて実行する。結果は渡した順に返り、並列数によらず同じになる。 */
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { playOut, scoreA, type Job, type Result } from '../src/sim/play.ts';

export { scoreA, type Job, type Result };

if (!isMainThread) {
  parentPort!.on('message', ({ from, jobs }: { from: number; jobs: Job[] }) =>
    parentPort!.postMessage({ from, results: jobs.map((job) => playOut(job).result) }));
}

let workers: Worker[] | null = null;
export async function playAll(jobs: Job[]): Promise<Result[]> {
  // 画面操作が重くならないよう、CPUを2つ空けておく
  workers ??= Array.from({ length: Math.max(1, availableParallelism() - 2) }, () => new Worker(new URL(import.meta.url)));
  const results = new Array<Result>(jobs.length);
  const chunk = 4;
  let next = 0;
  await Promise.all(workers.map((worker) => new Promise<void>((resolve, reject) => {
    const feed = () => {
      if (next >= jobs.length) {
        worker.off('message', onMessage);
        worker.off('error', reject);
        return resolve();
      }
      const from = next;
      next += chunk;
      worker.postMessage({ from, jobs: jobs.slice(from, from + chunk) });
    };
    const onMessage = (m: { from: number; results: Result[] }) => {
      m.results.forEach((r, i) => { results[m.from + i] = r; });
      feed();
    };
    worker.on('message', onMessage);
    worker.on('error', reject);
    feed();
  })));
  return results;
}
export async function closePool(): Promise<void> {
  await Promise.all((workers ?? []).map((w) => w.terminate()));
  workers = null;
}
