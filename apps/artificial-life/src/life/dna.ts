import { DIR_VEC, largestComponent, rotate, type Dir } from '../sim/geometry.ts';
import { CELLS, FANG, GONAD, GRAZE, indexOfKind, KINDS, MOTOR, PHOTO, ROT, SENSE, type CellKind } from './cells.ts';
import type { LifeParams } from './params.ts';

/** DNA＝設計情報。世界の中の個体（world.ts の Life）が傷ついても、これは変わらない。 */
export interface DnaCell { x: number; y: number; kind: CellKind; dir: Dir }
export interface Dna { name: string; color: string; cells: DnaCell[]; mine?: boolean; /** 自作DNAが、これまでに届いた最高の占有率（%） */ best?: number }

export const DNA_SIZE = 12;

/** 計算用に組み直した設計。 */
export interface Body {
  n: number;
  kind: Uint8Array;
  /** 向きごとの、中心からのずれ */
  rx: readonly Int8Array[];
  ry: readonly Int8Array[];
  near: readonly (readonly number[])[];
  /** 育つ順番。子は先頭の seed 個から始まる */
  order: Uint8Array;
  seed: number;
  dir: Uint8Array;
  /** 運動細胞がないものは地面に根を張る */
  rooted: boolean;
  /** 中心からいちばん遠い細胞までの距離 */
  reach: number;
  /** 外に面した生殖細胞の数。0なら産めない */
  vents: number;
}

export function compile(cells: readonly DnaCell[]): Body {
  const n = cells.length;
  const cx = Math.round(cells.reduce((s, c) => s + c.x, 0) / Math.max(1, n));
  const cy = Math.round(cells.reduce((s, c) => s + c.y, 0) / Math.max(1, n));
  const rx = [0, 1, 2, 3].map(() => new Int8Array(n));
  const ry = [0, 1, 2, 3].map(() => new Int8Array(n));
  const at = new Map(cells.map((c, i) => [`${c.x},${c.y}`, i]));
  cells.forEach((c, i) => {
    for (const r of [0, 1, 2, 3] as const) {
      const v = rotate(c.x - cx, c.y - cy, r);
      rx[r][i] = v.x;
      ry[r][i] = v.y;
    }
  });
  const near = cells.map((c) => DIR_VEC.flatMap((d) => at.get(`${c.x + d.x},${c.y + d.y}`) ?? []));
  const kind = Uint8Array.from(cells, (c) => indexOfKind(c.kind));
  // 生殖細胞から始め、まだ持っていない種類を先に、つながったまま広げる
  const order: number[] = n ? [Math.max(0, kind.indexOf(GONAD))] : [];
  const have = new Set(order.map((i) => kind[i]));
  let complete = 1;
  while (order.length < n) {
    const edge = order.flatMap((i) => near[i]).filter((i) => !order.includes(i));
    if (!edge.length) break;
    const next = edge.find((i) => !have.has(kind[i])) ?? edge[0];
    order.push(next);
    if (!have.has(kind[next])) { have.add(kind[next]); complete = order.length; }
  }
  let reach = 0;
  for (let i = 0; i < n; i++) reach = Math.max(reach, Math.abs(rx[0][i]), Math.abs(ry[0][i]));
  const body: Body = {
    n, kind, rx, ry, near, order: Uint8Array.from(order), seed: Math.min(order.length, Math.max(complete, Math.ceil(n * 0.4))), // 空や、つながっていない設計でも見積もれるように
    dir: Uint8Array.from(cells, (c) => c.dir), rooted: !kind.includes(MOTOR), reach, vents: 0,
  };
  body.vents = openOf(body, GONAD).length;
  return body;
}

/** 外に面した細胞の番号。上下左右のどれか1方向に、体の外までさえぎる自分の細胞がなければ、外に面している。 */
export function openOf(b: Body, kind: number, hp?: Uint8Array): number[] {
  const out: number[] = [], x = b.rx[0], y = b.ry[0];
  for (let i = 0; i < b.n; i++) {
    if (b.kind[i] !== kind || (hp && !hp[i])) continue;
    let up = true, down = true, left = true, right = true;
    for (let j = 0; j < b.n; j++) {
      if (j === i || (hp && !hp[j])) continue;
      if (x[j] === x[i]) { if (y[j] < y[i]) up = false; else down = false; }
      if (y[j] === y[i]) { if (x[j] < x[i]) left = false; else right = false; }
    }
    if (up || down || left || right) out.push(i);
  }
  return out;
}
/** 外が見えている感覚細胞の番号 */
export const eyesOf = (b: Body, hp?: Uint8Array): number[] => openOf(b, SENSE, hp);

const count = (cells: readonly DnaCell[], k: number) => cells.reduce((s, c) => s + (indexOfKind(c.kind) === k ? 1 : 0), 0);

export function thrustOf(cells: readonly DnaCell[]): { power: number; dir: Dir } {
  let x = 0, y = 0;
  for (const c of cells) if (c.kind === 'motor') { x += DIR_VEC[c.dir].x; y += DIR_VEC[c.dir].y; }
  return Math.abs(x) > Math.abs(y) ? { power: Math.abs(x), dir: x > 0 ? 1 : 3 } : { power: Math.abs(y), dir: y > 0 ? 2 : 0 };
}

export interface Traits {
  size: number; speed: number; upkeep: number; income: number; capacity: number; birth: number; sight: number;
  role: string; errors: string[]; warnings: string[];
}

export const sizeFactor = (n: number, p: LifeParams) => (Math.max(1, n) / 10) ** -p.sizeEconomy;
/** 稼ぎ方（光合成・採餌・捕食・分解）の種類が多いほど、1つ1つの効率が落ちる。 */
export const focusOf = (ways: number, p: LifeParams) => Math.max(1, ways) ** -p.specialize;
export const sightOf = (eyes: number, p: LifeParams) => (eyes ? p.sight * Math.sqrt(eyes) : 0);

/** 子の体を作る費用と、子に持たせるエネルギー。 */
export function birthCost(b: Body, p: LifeParams): { body: number; gift: number } {
  let body = 0, cap = 0;
  for (let i = 0; i < b.seed; i++) { body += CELLS[b.kind[b.order[i]]].cost; cap += CELLS[b.kind[b.order[i]]].capacity; }
  return { body, gift: cap * p.seedEnergy };
}

/** 設計画面に出す見積もり。役割の名前は細胞の構成から付けた呼び名で、計算には使わない。 */
export function traitsOf(cells: readonly DnaCell[], p: LifeParams): Traits {
  const errors: string[] = [], warnings: string[] = [];
  const size = cells.length;
  const has = (k: number) => count(cells, k) > 0;
  if (!size) errors.push('細胞がありません');
  else if (largestComponent(cells).length !== size) errors.push('細胞が上下左右でつながっていません');
  const { power } = thrustOf(cells);
  const speed = size ? p.thrust * power / size : 0;
  const sum = (f: 'upkeep' | 'capacity') => cells.reduce((s, c) => s + CELLS[indexOfKind(c.kind)][f], 0);
  const upkeep = sum('upkeep') * p.upkeep * sizeFactor(size, p) + speed * size * p.moveCost;
  const capacity = sum('capacity');
  const b = compile(cells);
  const cost = birthCost(b, p);
  const birth = cost.body + cost.gift;
  const income = count(cells, PHOTO) * p.sun * focusOf([PHOTO, GRAZE, FANG, ROT].filter(has).length, p);
  if (size && !has(GONAD)) warnings.push('生殖細胞がないため、増えません');
  if (size && !has(PHOTO) && !has(GRAZE) && !has(FANG) && !has(ROT)) warnings.push('エネルギーを得る細胞がありません');
  if (has(MOTOR) && !power) warnings.push('推進力が打ち消し合い、進めません');
  if (has(MOTOR) && !has(SENSE)) warnings.push('感覚細胞がないため、食べものを探さずに歩きます');
  const eyes = eyesOf(b).length, blind = count(cells, SENSE) - eyes;
  if (blind) warnings.push(eyes ? `感覚細胞${blind}個が体に囲まれ、外が見えません` : '感覚細胞が体に囲まれ、外が見えません。外側に置いてください');
  const shut = count(cells, GONAD) - b.vents;
  if (shut) warnings.push(b.vents ? `生殖細胞${shut}個が体に囲まれ、はたらきません` : '生殖細胞が体に囲まれ、子を産めません。外側に置いてください');
  if (has(GONAD) && birth > capacity * 0.82) warnings.push('ためられる量が少なく、子を産めません。貯蔵などを足してください');
  if (has(PHOTO) && !has(GRAZE) && !has(FANG) && !has(ROT) && income < upkeep) warnings.push('光合成だけでは、維持費をまかなえません');
  const eats = [has(GRAZE) && '草食', has(FANG) && '肉食', has(ROT) && '分解'].filter(Boolean) as string[];
  const role = !size ? '—'
    : has(MOTOR) ? (eats.length ? (eats.length > 1 ? '雑食' : eats[0]) : has(PHOTO) ? '泳ぐ植物' : '放浪') + (eats.length && has(PHOTO) ? '＋光合成' : '')
      : has(PHOTO) ? (has(FANG) ? '食虫植物' : '植物') : has(FANG) ? '待ち伏せ' : has(ROT) ? '菌類' : '固着';
  return { size, speed, upkeep, income, capacity, birth, sight: sightOf(eyes, p), role, errors, warnings };
}

export function cleanCells(input: unknown): DnaCell[] | null {
  if (!Array.isArray(input) || input.length > DNA_SIZE ** 2) return null;
  const used = new Set<string>();
  const out: DnaCell[] = [];
  for (const raw of input) {
    const { x, y, kind, dir } = (raw ?? {}) as Record<string, unknown>;
    const ok = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < DNA_SIZE;
    if (!ok(x) || !ok(y) || !KINDS.includes(kind as CellKind) || used.has(`${x},${y}`)) return null;
    used.add(`${x},${y}`);
    out.push({ x, y, kind: kind as CellKind, dir: (dir === 1 || dir === 2 || dir === 3 ? dir : 0) });
  }
  return out;
}

/** 実験室の設計を持ってくる。口は採餌と捕食を交互に、防御は殻に置きかえる。向きは運動だけが使う。 */
export function fromLab(cells: readonly { x: number; y: number; type: string; dir: Dir }[]): DnaCell[] {
  let turn = 0;
  const swap: Record<string, CellKind> = { motor: 'motor', gonad: 'gonad', graze: 'graze', fang: 'fang', guard: 'shell' };
  return cells.map((c) => ({ x: c.x + 2, y: c.y + 2, kind: swap[c.type] ?? (turn++ % 2 ? 'fang' : 'graze'), dir: c.type === 'motor' ? c.dir : 0 }));
}
