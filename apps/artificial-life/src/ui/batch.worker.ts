import { playOut, type Job } from '../sim/play.ts';
import { reviewMatch, type ReasonId } from '../sim/review.ts';

export interface BatchReply {
  populations: [number, number];
  /** ふり返りで負けとした側と、差がいちばん大きかった理由 */
  loser: 0 | 1 | null;
  reason: ReasonId | null;
}

self.onmessage = (e: MessageEvent<Job>) => {
  const { world, result } = playOut(e.data);
  const review = reviewMatch(world, e.data.designs);
  const reply: BatchReply = {
    populations: result.populations, loser: review?.loser ?? null, reason: review?.reasons[0]?.id ?? null,
  };
  self.postMessage(reply);
};
