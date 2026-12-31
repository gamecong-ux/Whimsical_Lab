import { describe, expect, it } from 'vitest';
import type { Design } from '../src/sim/design.ts';
import { createMatch, isFinished, step } from '../src/sim/match.ts';
import { findPreset } from '../src/sim/presets.ts';
import { playOut } from '../src/sim/play.ts';
import { reasonsFor, reviewMatch } from '../src/sim/review.ts';
import { FOUND_SAMPLES, SAMPLES } from '../src/sim/samples.ts';
import { createStats, type TeamStats } from '../src/sim/stats.ts';
import { batchJobs, summarize } from '../src/ui/batch.ts';
import type { BatchReply } from '../src/ui/batch.worker.ts';
import { d } from './helpers.ts';

const params = { ...findPreset('v2')!.params };
const stats = (s: Partial<TeamStats>): TeamStats => ({
  ...createStats().teams[0], initial: 6, births: 40, starved: 0, eaten: 0, foodEaten: 100, cellsEaten: 0, moves: 0, lifeSteps: 1000, birthsBlocked: 0, ...s,
});
const small = d('m^', 'v^', 'gv');
const ids = (a: Design, sa: Partial<TeamStats>, b: Design, sb: Partial<TeamStats>) =>
  reasonsFor({ design: a, stats: stats(sa) }, { design: b, stats: stats(sb) }, params).map((r) => r.id);

describe('負けた理由の候補', () => {
  it('足りない細胞があれば、それを挙げる', () => {
    expect(ids(d('v^', 'gv'), {}, small, {})).toEqual(['noMouth']);
    expect(ids(d('m^', 'v^'), {}, small, {})).toEqual(['noGonad']);
    expect(ids(d('m^', 'gv'), {}, small, {})).toEqual(['still']);
  });

  it('差のある記録から、対応する理由を選ぶ', () => {
    expect(ids(small, {}, small, { cellsEaten: 80 })).toContain('bitten');
    expect(ids(small, { foodEaten: 50 }, small, {})).toEqual(['intake']);
    expect(ids(small, { birthsBlocked: 100 }, small, {})).toEqual(['room']);
    expect(ids(d('m^ m^ m^', '.. v^ ..', '.. gv ..'), { births: 10 }, small, {})).toEqual(['upkeep', 'costly']);
  });

  it('維持コストが重くても、食べた量が見合っていれば理由にしない', () => {
    expect(ids(d('m^ m^ m^', '.. v^ ..', '.. gv ..'), { foodEaten: 300 }, small, {})).not.toContain('upkeep');
  });

  it('差がなければ、ないと伝える', () => {
    expect(ids(small, {}, small, {})).toEqual(['close']);
  });
});

describe('試合のふり返り', () => {
  it('勝負がつくまでは出ない。絶滅した時点の記録で比べ、その後に試合が進んでも変わらない', () => {
    const designs = [SAMPLES[5].cells, FOUND_SAMPLES[0].cells] as [Design, Design];
    const w = createMatch({ designs, params, seed: 2 });
    expect(reviewMatch(w, designs)).toBeNull();
    while (!w.stats.firstExtinction) step(w);
    const review = reviewMatch(w, designs)!;
    expect(review).toMatchObject({ loser: 0, outcome: 'extinct', at: w.tick });
    expect(review.reasons[0].id).toBe('still');
    for (let i = 0; i < 50 && !isFinished(w); i++) step(w);
    expect(reviewMatch(w, designs)).toEqual(review);
  });

  it('どの版・どの組み合わせでも、負けた側と理由が結果と食い違わない', () => {
    for (const id of ['v1', 'v2', 'v3']) for (let i = 0; i < 6; i++) {
      const designs = [SAMPLES[i].cells, FOUND_SAMPLES[i].cells] as [Design, Design];
      const { world, result } = playOut({ designs, params: { ...findPreset(id)!.params, maxSteps: 400 }, seed: i });
      const review = reviewMatch(world, designs)!;
      const [a, b] = result.populations;
      if (a !== b) expect(review.loser).toBe(a < b ? 0 : 1);
      expect(review.reasons.length).toBe(review.loser === null ? 0 : Math.max(1, review.reasons.length));
    }
  }, 30000);
});

describe('まとめて試す', () => {
  it('20シードを側を入れ替えて2試合ずつ。シードの上限を超えても0に戻る', () => {
    const jobs = batchJobs([small, SAMPLES[0].cells], params, 4294967290);
    expect(jobs).toHaveLength(40);
    expect(jobs[1].designs).toEqual([SAMPLES[0].cells, small]);
    expect(jobs[0].seed).toBe(jobs[1].seed);
    expect(jobs.at(-1)!.seed).toBe(13);
  });

  it('入れ替えた試合も、設計に合わせて勝ち負けと理由を数える', () => {
    const reply = (a: number, b: number, loser: 0 | 1 | null, reason: BatchReply['reason']): BatchReply => ({ populations: [a, b], loser, reason });
    const s = summarize([
      reply(5, 0, 1, 'intake'), reply(0, 5, 0, 'intake'), // どちらもAの設計の勝ち
      reply(0, 5, 0, 'bitten'), reply(0, 0, 1, 'room'), // Aの設計の負けと、共倒れ
    ]);
    expect(s).toMatchObject({ wins: 2, losses: 1, draws: 1, bothExtinct: 1, rate: 0.625 });
    expect(s.reasons).toEqual([{ id: 'bitten', count: 1, of: 1 }, { id: 'intake', count: 2, of: 2 }]);
  });
});
