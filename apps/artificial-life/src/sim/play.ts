import type { Design } from './design.ts';
import { createMatch, isFinished, populations, step } from './match.ts';
import type { Params } from './params.ts';
import type { TeamStats } from './stats.ts';
import type { Team, World } from './world.ts';

/** 1試合の依頼。画面の「まとめて試す」と計測コマンドの両方で使う。 */
export interface Job {
  designs: readonly [Design, Design];
  params: Params;
  seed: number;
  /** 片方が絶滅したら打ち切る（勝敗だけ知りたいとき） */
  quick?: boolean;
}
export interface Result {
  populations: [number, number];
  /** 最初にどちらかが絶滅したステップ。なければ0 */
  extinctAt: number;
  /** 先に絶滅したチーム。同時か、絶滅がなければ null */
  firstOut: Team | null;
  capped: boolean;
  teams: [TeamStats, TeamStats];
  /** 最初の絶滅までの記録（絶滅がなければ最後まで）。勝ち残ったあとの時間を、強さの比較に混ぜないために使う。 */
  contest: [TeamStats, TeamStats];
}

export function playOut({ designs, params, seed, quick }: Job): { world: World; result: Result } {
  const w = createMatch({ designs, params, seed });
  let extinctAt = 0;
  let firstOut: Team | null = null;
  let capped = false;
  while (!isFinished(w)) {
    step(w);
    const [a, b] = populations(w);
    if (!extinctAt && (a === 0 || b === 0)) {
      extinctAt = w.tick;
      firstOut = a === b ? null : a === 0 ? 0 : 1;
    }
    capped ||= w.organisms.size >= params.maxPopulation;
    if (quick && extinctAt) break;
  }
  return { world: w, result: { populations: populations(w), extinctAt, firstOut, capped, teams: w.stats.teams, contest: w.stats.firstExtinction?.teams ?? w.stats.teams } };
}

/** チームAから見た点数。勝ち1、引き分け0.5、負け0。 */
export const scoreA = ({ populations: [a, b] }: Pick<Result, 'populations'>) => (a === b ? 0.5 : a > b ? 1 : 0);
