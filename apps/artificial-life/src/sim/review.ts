import { isEater } from './cells.ts';
import { countType, type Design } from './design.ts';
import { isFinished, populations, winner } from './match.ts';
import type { Params } from './params.ts';
import { moveCostOf, theoreticalSpeed } from './rules/movement.ts';
import { upkeepOf } from './rules/upkeep.ts';
import type { TeamStats } from './stats.ts';
import type { Team, World } from './world.ts';

/**
 * 試合の記録から「負けた側が相手より劣っていた点」を探す。
 * 記録を比べるだけなので、原因の候補であって証明ではない。画面でもそう伝える。
 */
export type ReasonId = 'noMouth' | 'noGraze' | 'noGonad' | 'still' | 'bitten' | 'upkeep' | 'travel' | 'intake' | 'room' | 'costly' | 'close';

export interface Reason {
  id: ReasonId;
  /** 根拠の数字を含む説明 */
  text: string;
  /** 次に試せること */
  hint: string;
}
export const REASON_LABEL: Record<ReasonId, string> = {
  noMouth: '食べる細胞がない', noGraze: '採餌細胞がない', noGonad: '生殖細胞がない', still: '動けない', bitten: 'かじられて押し負けた',
  upkeep: '維持コストが重い', travel: '移動コストが重い', intake: '食べる量が少ない', room: '産む場所がない', costly: '子を産む費用が重い',
  close: 'はっきりした差がない',
};

/**
 * 差がこの大きさ以上なら、理由の候補にする。量は相手との倍率、割合は差を1に足した値で比べる。
 * 割合まで倍率で比べると、1%と10%の差が10倍になり、ほかの理由が埋もれるため。
 */
const GAP = 1.25;
const share = (v: number) => `${Math.round(v * 100)}%`;
const ratio = (a: number, b: number) => a / Math.max(b, 1e-9);

export interface Side {
  design: Design;
  stats: TeamStats;
}

/** loser が foe に負けた理由の候補を、差の大きい順に最大2つ返す。 */
export function reasonsFor(loser: Side, foe: Side, params: Readonly<Params>): Reason[] {
  const eater = params.splitMouth ? '採餌細胞か捕食細胞' : '捕食細胞';
  if (!loser.design.some((c) => isEater(c.type))) {
    return [{ id: 'noMouth', text: `${eater}がなく、何も食べられませんでした。`, hint: params.splitMouth ? '採餌細胞を1個足す' : '捕食細胞を1個足す' }];
  }
  if (params.splitMouth && !countType(loser.design, 'graze')) {
    return [{ id: 'noGraze', text: '採餌細胞がなく、敵の細胞しか食べられませんでした。', hint: '採餌細胞を1個足し、敵がいない間もエネルギーを得る' }];
  }
  if (!countType(loser.design, 'gonad')) {
    return [{ id: 'noGonad', text: '生殖細胞がなく、数を増やせませんでした。', hint: '生殖細胞を1個足す' }];
  }
  if (theoreticalSpeed(loser.design, params) === 0) {
    return [{ id: 'still', text: '動けないため、まわりの餌しか食べられませんでした。', hint: '運動細胞を足す。向きが打ち消し合っていないかも見る' }];
  }

  const found: (Reason & { gap: number })[] = [];
  const add = (id: ReasonId, gap: number, text: string, hint: string) => {
    if (gap >= GAP) found.push({ id, gap, text, hint });
  };

  // かじられた割合：これまでに生まれた全細胞のうち、相手に食べられた細胞
  const bitten = (side: Side, by: Side) =>
    by.stats.cellsEaten / Math.max(1, (side.stats.initial + side.stats.births) * side.design.length);
  const mine = bitten(loser, foe);
  const theirs = bitten(foe, loser);
  if (mine >= 0.15) {
    add('bitten', 1 + 2 * (mine - theirs), `体の細胞の${share(mine)}を相手に食べられました（相手は${share(theirs)}）。`,
      `相手とぶつかる側に${params.guardHits ? '防御細胞か' : ''}捕食細胞を置く。体を小さくして数で補う`);
  }

  // 収支：食べた量と、維持・移動のコストのどちらで差がついたか。収支そのものが相手に劣らなければ、理由にしない
  const intake = ({ stats: s }: Side) =>
    (s.foodEaten * params.foodEnergy + s.cellsEaten * params.preyEnergy) / Math.max(1, s.lifeSteps);
  const [eaten, foeEaten] = [intake(loser), intake(foe)];
  const [cost, foeCost] = [upkeepOf(loser.design, params), upkeepOf(foe.design, params)];
  const travel = ({ design, stats: s }: Side) => (moveCostOf(design, params) * s.moves) / Math.max(1, s.lifeSteps);
  const [moving, foeMoving] = [travel(loser), travel(foe)];
  if (ratio(foeEaten, foeCost + foeMoving) > ratio(eaten, cost + moving) * 1.05) {
    add('upkeep', ratio(cost, foeCost), `1体の維持コストが${cost.toFixed(2)}で、相手は${foeCost.toFixed(2)}です。食べた量は、その差に見合っていません。`,
      '捕食細胞か、なくても困らない細胞を1個減らす');
    // 移動コストは、全体の出費をどれだけ相手より増やしたかで測る（倍率だけだと、わずかな額でも大差に見えるため）
    add('travel', 1 + ratio(moving - foeMoving, foeCost + foeMoving), `1体が1ステップの移動に使ったエネルギーは${moving.toFixed(2)}で、相手は${foeMoving.toFixed(2)}でした。`,
      '運動細胞を減らして遅くするか、体を小さくする');
    add('intake', ratio(foeEaten, eaten), `1体が1ステップに食べたエネルギーは${eaten.toFixed(2)}で、相手は${foeEaten.toFixed(2)}でした。`,
      params.digestSteps ? `${params.splitMouth ? '採餌' : '捕食'}細胞を足して、消化中の口を補う。餌に触れる幅を広げる` : '餌に触れる幅を広げる。運動細胞を足して速くする');
  }

  // 繁殖：エネルギーは足りたのに、置き場所がなかった割合
  const blocked = ({ stats: s }: Side) => s.birthsBlocked / Math.max(1, s.birthsBlocked + s.births);
  if (blocked(loser) >= 0.4) {
    add('room', 1 + blocked(loser) - blocked(foe),
      `産めるエネルギーがあった回のうち、${share(blocked(loser))}は子を置く場所がありませんでした（相手は${share(blocked(foe))}）。`,
      '生殖細胞を外側に出し、まわりを空ける');
  }
  const price = (d: Design) => d.length * (params.childEnergyPerCell + params.birthCostPerCell);
  if (loser.stats.births < foe.stats.births) {
    add('costly', ratio(price(loser.design), price(foe.design)),
      `子を1体産むのに、エネルギーが${+price(loser.design).toFixed(1)}要ります（相手は${+price(foe.design).toFixed(1)}）。`, '細胞の数を減らす');
  }

  if (!found.length) {
    return [{ id: 'close', text: '記録の上では、はっきりした差がありません。始まりの配置や運の差かもしれません。', hint: '「まとめて試す」で、何度も戦わせて確かめる' }];
  }
  return found.sort((a, b) => b.gap - a.gap).slice(0, 2).map(({ id, text, hint }) => ({ id, text, hint }));
}

export interface Review {
  outcome: 'extinct' | 'fewer' | 'bothExtinct' | 'draw';
  /** 理由を探す側。両者絶滅なら先に絶滅した側。差がつかなければ null */
  loser: Team | null;
  /** 比べた記録の時点 */
  at: number;
  reasons: Reason[];
}

/**
 * 片方が絶滅したか試合が終わったら、振り返りを作る。それまでは null。
 * 絶滅した試合では、その時点の記録で比べる。あとの一人勝ちの時間まで含めると、差が大きく見えすぎるため。
 */
export function reviewMatch(w: World, designs: readonly [Design, Design]): Review | null {
  const first = w.stats.firstExtinction;
  if (!first && !isFinished(w)) return null;
  const at = first?.tick ?? w.tick;
  const won: Team | null = first
    ? (w.stats.history[0][at] === w.stats.history[1][at] ? null : w.stats.history[0][at] > 0 ? 0 : 1)
    : winner(w);
  const allGone = populations(w).every((n) => n === 0);
  const outcome = allGone ? 'bothExtinct' : won === null ? 'draw' : first ? 'extinct' : 'fewer';
  if (won === null) return { outcome, loser: null, at, reasons: [] };
  const loser: Team = won === 0 ? 1 : 0;
  const teams = first?.teams ?? w.stats.teams;
  const side = (t: Team): Side => ({ design: designs[t], stats: teams[t] });
  return { outcome, loser, at, reasons: reasonsFor(side(loser), side(won), w.params) };
}
