/**
 * 生命圏の細胞。機能は world.ts にあり、ここは1細胞ごとの費用と表示だけを持つ。
 * 生物の種類や名前による補正はない。役割は、どの細胞をどう並べたかだけで決まる。
 */
import { FEATURES } from './features.ts';

export type CellKind = 'photo' | 'graze' | 'fang' | 'rot' | 'motor' | 'sense' | 'gonad' | 'store' | 'shell' | 'egg' | 'womb';

export interface CellSpec {
  kind: CellKind;
  label: string;
  about: string;
  color: string;
  mark: string;
  /** 作るのに使うエネルギー。体の中にそのまま蓄えられる */
  cost: number;
  /** 食べられたり死骸になったりしたとき、次の生物に渡る量。cost との差は失われる */
  food: number;
  /** 毎ステップの維持費 */
  upkeep: number;
  /** ためられるエネルギー */
  capacity: number;
  /** 何回目の攻撃で壊れるか */
  hits: number;
}

export const CELLS: readonly CellSpec[] = [
  { kind: 'photo', label: '光合成', about: '光からエネルギーを作る。明るい場所ほど多く、となりが混み合うと減る', color: '#4fbf6b', mark: '', cost: 2, food: 1.6, upkeep: 0.05, capacity: 6, hits: 1 },
  { kind: 'graze', label: '採餌', about: '動かない生命（植物など）を、となりか足もとから1口かじる', color: '#b9d64a', mark: '+', cost: 3, food: 2.4, upkeep: 0.025, capacity: 8, hits: 1 },
  { kind: 'fang', label: '捕食', about: 'となりの動く生命をかじり、相手がためたエネルギーも奪う。動物の死骸も少し食べられる', color: '#f0605f', mark: 'x', cost: 4, food: 3, upkeep: 0.03, capacity: 9, hits: 1 },
  { kind: 'rot', label: '分解', about: '動物の死骸と枯れた植物を、むだなくエネルギーに変える', color: '#b07be0', mark: '~', cost: 2.5, food: 2, upkeep: 0.015, capacity: 8, hits: 1 },
  { kind: 'motor', label: '運動', about: '矢印の方向へ体を押す。1つもなければ、地面に根を張る生命になる', color: '#4a93f0', mark: '^', cost: 3, food: 2.4, upkeep: 0.02, capacity: 8, hits: 1 },
  { kind: 'sense', label: '感覚', about: '体の外側に置くと、その場所からまわりを見て、食べものへ向かい、天敵から逃げる。体に囲まれると見えない。増やすと遠くまで見える', color: '#f4f1e4', mark: 'o', cost: 3, food: 2.4, upkeep: 0.03, capacity: 6, hits: 1 },
  { kind: 'gonad', label: '生殖', about: '体の外側に置くと、同じDNAの子を産む。体に囲まれると産めない。増やすと、続けて産む間隔が短くなる', color: '#f2a93b', mark: '*', cost: 3, food: 2.4, upkeep: 0.015, capacity: 8, hits: 1 },
  { kind: 'store', label: '貯蔵', about: 'エネルギーを多くためる。食べられない期間を長く耐えられる', color: '#e58fb1', mark: '=', cost: 2, food: 1.8, upkeep: 0.004, capacity: 26, hits: 1 },
  { kind: 'shell', label: '殻', about: '4回目の攻撃まで壊れず、となりの細胞への攻撃も引き受ける。栄養はほとんどない', color: '#8b97a8', mark: '#', cost: 3, food: 0.4, upkeep: 0.002, capacity: 0, hits: 4 },
  { kind: 'egg', label: '卵', about: '外に面した生殖細胞のとなりに置くと、子を卵で産む。卵は動けないが、中である程度育ってからかえる。胎盤とは併用できない', color: '#6fd3cf', mark: '0', cost: 3, food: 2.4, upkeep: 0.015, capacity: 8, hits: 1 },
  { kind: 'womb', label: '胎盤', about: '外に面した生殖細胞のとなりに置くと、子を体の中で育て、大人の体で産む。1個につき1体。卵とは併用できない', color: '#c9509f', mark: '@', cost: 3, food: 2.4, upkeep: 0.015, capacity: 8, hits: 1 },
];

/** 画面に出す細胞。卵と胎盤は、使える版だけ。並びと番号は CELLS のまま変えない */
export const shownCells = (): readonly CellSpec[] => (FEATURES.brood ? CELLS : CELLS.filter((c) => c.kind !== 'egg' && c.kind !== 'womb'));

export const KINDS = CELLS.map((c) => c.kind);
export const indexOfKind = (kind: CellKind): number => KINDS.indexOf(kind);
export const PHOTO = 0, GRAZE = 1, FANG = 2, ROT = 3, MOTOR = 4, SENSE = 5, GONAD = 6, STORE = 7, SHELL = 8, EGG = 9, WOMB = 10;
