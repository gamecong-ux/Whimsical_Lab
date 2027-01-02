import { CELLS } from './cells.ts';
import { traitsOf, type Dna, type DnaCell } from './dna.ts';
import { cleanParams, type LifeParams } from './params.ts';
import { buildWorld, findScenario, starterOf } from './scenarios.ts';
import { dnaOf, PRESETS, totalTally } from './score.ts';
import { createWorld, lives, place, stepWorld, type LifeWorld } from './world.ts';

/** クリアに要る、首位だったステップ数の累計 */
export const GOAL = 1000;
/** 1回の挑戦で放す細胞の合計の目安と、体数の上限 */
export const BUDGET = 120, MOST = 20;
/** 放す体数。大きな体ほど少ない */
export const releaseCount = (cells: readonly DnaCell[]): number => Math.max(1, Math.min(MOST, Math.floor(BUDGET / Math.max(1, cells.length))));
/** 放す範囲の半径。通常の世界と同じ決め方 */
export const radiusOf = (count: number): number => (count === 1 ? 2 : count < 10 ? 9 : 15);

/** ソロで使う数え方。D2標準に固定する */
export const SOLO_WEIGHTS = PRESETS[2].weights;
/** D2の点は0.05きざみ。20倍して整数にし、端数の誤差なしで比べる */
export const UNIT = 20;
const POINTS = CELLS.map((c) => Math.round(SOLO_WEIGHTS[c.kind] * UNIT));
export const pointsOf = (tally: ArrayLike<number>): number => { let sum = 0; for (let k = 0; k < POINTS.length; k++) sum += tally[k] * POINTS[k]; return sum; };

/** 群れの置き方。場所は [横, 縦] で決め打ちし、その周りの散らばりだけを乱数で決める */
export interface Flock { id: string; each: number; radius: number; at: readonly (readonly [number, number])[] }
export interface Stage {
  id: string; no: number; name: string; stars: number;
  /** 紹介文と、選択カードに出す短い特徴（2つまで） */
  lead: string; traits: readonly string[];
  seed: number;
  params: Partial<LifeParams>;
  /** カードに姿を出す生物 */
  faces: readonly string[];
  /** 先に置いて育てておく植物と、そのステップ数。省くと「はじまりの大地」をそのまま使う */
  plants?: readonly Flock[]; grow?: number;
  flocks?: readonly Flock[];
  /** 入口で勧める設計 */
  tryOut?: string;
}
export const SHOW = findScenario('showcase');
/** ステージの生物は「はじまりの大地」と同じ設計。能力の補正はない */
export const wild = starterOf(SHOW);
export const stageParams = (s: Stage): LifeParams => cleanParams({ ...(s.plants ? {} : SHOW.params), ...s.params });

/** ステージの始まりの世界。何度作っても同じになる */
export function buildStage(s: Stage): LifeWorld {
  if (!s.plants) return buildWorld(SHOW, stageParams(s), s.seed);
  const w = createWorld(stageParams(s), s.seed);
  const put = (list: readonly Flock[]) => { for (const f of list) for (const [x, y] of f.at) place(w, wild(f.id), x, y, f.each, f.radius); };
  put(s.plants);
  for (let i = 0; i < (s.grow ?? 0); i++) stepWorld(w);
  put(s.flocks ?? []);
  w.events.length = 0;
  return w;
}

/** 1回の挑戦の進みぐあい。世界の1ステップごとに judge が更新する */
export interface Race {
  /** 放した系統の番号。同じ形の野生とは別の番号になる */
  own: number;
  from: number;
  /** 首位だったステップ数の累計 */
  total: number;
  rank: number; tie: boolean;
  /** はじめて首位になった時点と、いちばん良かった順位・占有率。時点は挑戦開始からのステップ数 */
  first: number | null; bestRank: number; bestShare: number;
  /** run は挑戦中。end は決着した時点 */
  state: 'run' | 'clear' | 'extinct';
  end: number;
}
/** いまの順位。自分より多い系統の数＋1。同じ値なら同じ順位 */
export function standing(w: LifeWorld, own: number): { rank: number; tie: boolean } {
  const me = w.species[own], mine = pointsOf(me.tally);
  let above = 0, same = 0;
  for (const s of w.species) if (s !== me && lives(s)) { const v = pointsOf(s.tally); if (v > mine) above++; else if (v === mine) same++; }
  return { rank: above + 1, tie: same > 0 };
}
export const shareOf = (w: LifeWorld, own: number): number => { const all = pointsOf(totalTally(w)); return all ? pointsOf(w.species[own].tally) / all * 100 : 0; };
export function startRace(w: LifeWorld, own: number): Race {
  const { rank, tie } = standing(w, own);
  return { own, from: w.tick, total: 0, rank, tie, first: null, bestRank: rank, bestShare: shareOf(w, own), state: 'run', end: 0 };
}
/** 1ステップ終わるたびに、1回だけ呼ぶ。終わった挑戦には何もしない。乱数は使わない */
export function judge(w: LifeWorld, r: Race): Race['state'] {
  if (r.state !== 'run') return r.state;
  const me = w.species[r.own], now = w.tick - r.from;
  if (!lives(me)) { r.state = 'extinct'; r.end = now; return r.state; }
  ({ rank: r.rank, tie: r.tie } = standing(w, r.own));
  r.bestRank = Math.min(r.bestRank, r.rank);
  r.bestShare = Math.max(r.bestShare, shareOf(w, r.own));
  if (r.rank === 1 && pointsOf(me.tally) > 0) {
    r.first ??= now;
    if (++r.total >= GOAL) { r.state = 'clear'; r.end = now; }
  }
  return r.state;
}

/** プレイヤーのDNAを放し、挑戦を始める。1体も置けなければ null で、世界は挑戦前のまま */
export function launch(w: LifeWorld, dna: Dna, x: number, y: number): { race: Race; done: number } | null {
  if (traitsOf(dna.cells, w.params).errors.length) return null;
  // 野生に同じ名前と形があると同じ系統に数えられてしまうため、必ず別の名前にする
  if (w.species.some((s) => s.name === dna.name)) throw new Error('野生と同じ名前では放せない');
  const count = releaseCount(dna.cells), before = w.species.length, done = place(w, { ...dna, mine: true }, x, y, count, radiusOf(count));
  return done ? { race: startRace(w, before), done } : null;
}
export const dnaNow = (w: LifeWorld, own: number): number => dnaOf(w.species[own].tally, SOLO_WEIGHTS);
