export interface TeamStats {
  initial: number;
  births: number;
  starved: number;
  eaten: number;
  foodEaten: number;
  cellsEaten: number;
  /** 実際に1マス進んだ回数と、個体が生きて移動段階を迎えた回数。比が平均速度になる。 */
  moves: number;
  lifeSteps: number;
  /** エネルギーは足りたのに、子を置く場所がなくて産めなかった回数 */
  birthsBlocked: number;
  /** 食べて実際に増えたエネルギー。容量からあふれて捨てた分は入らない。 */
  foodGain: number;
  preyGain: number;
  /** 敵の細胞への攻撃の回数（防御細胞に防がれた分を含む） */
  attacks: number;
  /** 自分の防御細胞が受けた攻撃の回数と、そのうち壊れずに防いだ回数 */
  guardStruck: number;
  guardHeld: number;
  /** 攻撃で体が分かれて、食べられずに失った細胞 */
  cellsSevered: number;
  /** 餓死のうち、細胞を失っていた個体の数 */
  starvedHurt: number;
}

export interface MatchStats {
  teams: [TeamStats, TeamStats];
  /** ステップごとの個体数。先頭は開始時点。 */
  history: [number[], number[]];
  /** 最初にどちらかが絶滅した時点の記録。そのあとの一人勝ちの時間を、敗因の比較に混ぜないために使う。 */
  firstExtinction: { tick: number; teams: [TeamStats, TeamStats]; foodCount: number } | null;
}

const emptyTeam = (): TeamStats => ({
  initial: 0, births: 0, starved: 0, eaten: 0, foodEaten: 0, cellsEaten: 0, moves: 0, lifeSteps: 0, birthsBlocked: 0,
  foodGain: 0, preyGain: 0, attacks: 0, guardStruck: 0, guardHeld: 0, cellsSevered: 0, starvedHurt: 0,
});

export const createStats = (): MatchStats => ({
  teams: [emptyTeam(), emptyTeam()],
  history: [[], []],
  firstExtinction: null,
});
