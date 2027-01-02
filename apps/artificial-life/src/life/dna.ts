import { DIR_VEC, largestComponent, rotate, type Dir } from '../sim/geometry.ts';
import { CELLS, EGG, FANG, GONAD, GRAZE, indexOfKind, KINDS, MOTOR, PHOTO, ROT, SENSE, WOMB, type CellKind } from './cells.ts';
import { FEATURES } from './features.ts';
import type { LifeParams } from './params.ts';

/** DNA＝設計情報。世界の中の個体（world.ts の Life）が傷ついても、これは変わらない。 */
export interface DnaCell { x: number; y: number; kind: CellKind; dir: Dir }
/** いつ動くか。省くと「常時」。第16回からの通常版は常時だけで、ほかは過去の実験用（features.ts） */
export type MoveRule = 'always' | 'hungry' | 'food';
export interface Dna { name: string; color: string; cells: DnaCell[]; move?: MoveRule; mine?: boolean; /** 自作DNAが、これまでに届いた最高のDNA占有率（%）。数え方（D0〜D3）ごと */ bests?: Partial<Record<'D0' | 'D1' | 'D2' | 'D3', number>> }

export const DNA_SIZE = 12;
/** 繁殖のしかた。設計図に卵があれば卵生、胎盤があれば胎生、どちらもなければ直接出生 */
export const DIRECT = 0, LAYS = 1, BEARS = 2;
export type BreedMode = typeof DIRECT | typeof LAYS | typeof BEARS;
export const MODE_NAME = ['直接出生', '卵生', '胎生'] as const;
export const MOVE_NAME: Record<MoveRule, string> = { always: '常時', hungry: '空腹時', food: '食料感知時' };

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
  /** はたらく生殖細胞の数。0なら産めない。外に面していて、卵生・胎生では、となりに卵・胎盤があるもの */
  vents: number;
  mode: BreedMode;
  /** はたらく生殖細胞の番号 */
  ports: number[];
  /** はたらく生殖細胞ととなり合う、卵・胎盤の番号（固定の順） */
  organs: number[];
  /** 卵からかえるときの細胞数 */
  hatch: number;
}

/** 細胞の決まった並び。前（上）の段から、同じ段では左から。置いた順番や、盤のどこに描いたかには左右されない */
export const byPlace = (a: { x: number; y: number }, b: { x: number; y: number }): number => a.y - b.y || a.x - b.x;
/** 設計を、決まった並びに直す。世界に登録するときと読み直すときは、必ずこれを通す（口・目・傷の処理は、この並びの順に行われる） */
export const inOrder = <T extends { x: number; y: number }>(cells: readonly T[]): T[] => [...cells].sort(byPlace);

/** 設計が同じかを見分ける文字列。置いた順と、運動以外の向きは区別しない */
export const designKey = (cells: readonly DnaCell[]): string => inOrder(cells).map((c) => `${c.x},${c.y},${c.kind},${c.kind === 'motor' ? c.dir : 0}`).join('|');

/** 体を組み立てる。返す番号は cells の番号のまま。育つ順は細胞の位置だけで決まり、cells の並びには左右されない */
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
  // いちばん前（同じ段なら左）の生殖細胞から始め、まだ持っていない種類を先に、つながったまま広げる。
  // 同じ条件の候補は、先に育った細胞のとなりから、上・右・下・左の順に選ぶ
  const first = (list: number[]) => list.reduce((a, b) => (byPlace(cells[b], cells[a]) < 0 ? b : a)), all = [...cells.keys()], gonads = all.filter((i) => kind[i] === GONAD);
  const order: number[] = n ? [first(gonads.length ? gonads : all)] : [];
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
    dir: Uint8Array.from(cells, (c) => c.dir), rooted: !kind.includes(MOTOR), reach, vents: 0, mode: modeOf(cells), ports: [], organs: [], hatch: 0,
  };
  const organ = (i: number) => kind[i] === EGG || kind[i] === WOMB;
  body.ports = openOf(body, GONAD).filter((i) => body.mode === DIRECT || near[i].some(organ));
  body.vents = body.ports.length;
  body.organs = near.flatMap((list, i) => (organ(i) && list.some((j) => body.ports.includes(j)) ? [i] : []));
  body.hatch = Math.min(order.length, body.seed * 2 >= n ? body.seed + 1 : Math.max(body.seed, Math.ceil(n / 2)));
  return body;
}

const holds = (cells: readonly DnaCell[], kind: CellKind) => cells.some((c) => c.kind === kind);
export const modeOf = (cells: readonly DnaCell[]): BreedMode => (holds(cells, 'egg') ? LAYS : holds(cells, 'womb') ? BEARS : DIRECT);
export const MIXED = '卵生と胎生は併用できません';
/** 卵と胎盤の両方を含むか。離れていても、1つの設計には入れられない */
export const isMixed = (cells: readonly DnaCell[]): boolean => holds(cells, 'egg') && holds(cells, 'womb');
/** 卵か胎盤を含むか（第11回の設計） */
export const usesBrood = (cells: readonly DnaCell[]): boolean => modeOf(cells) !== DIRECT;
/** 世界に放せない理由。設計・読み込み・試し・本番のすべてで、これを使う */
export function designErrors(cells: readonly DnaCell[]): string[] {
  if (!cells.length) return ['細胞がありません'];
  const out = largestComponent(cells).length !== cells.length ? ['細胞が上下左右でつながっていません'] : [];
  if (!FEATURES.brood && usesBrood(cells)) out.push('卵と胎盤は第11回の細胞で、この版では使えません');
  else if (isMixed(cells)) out.push(`${MIXED}。先に卵か胎盤の、どちらかをすべて外してください`);
  return out;
}
/** 実際に効く「いつ動くか」。動けない設計は常時と同じ。外が見える感覚細胞がなければ「食料感知時」は使えない */
export function moveOf(dna: Pick<Dna, 'cells' | 'move'>): MoveRule {
  if (!FEATURES.moves || !dna.move || dna.move === 'always' || !holds(dna.cells, 'motor')) return 'always';
  return dna.move === 'food' && !eyesOf(compile(dna.cells)).length ? 'always' : dna.move;
}
export const cleanMove = (v: unknown): { move?: MoveRule } => (!FEATURES.moves ? {} : v === 'hungry' || v === 'food' ? { move: v } : {});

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

/** 育つ順で先頭から count 個の体の、1ステップの維持費と容量 */
export function partOf(b: Body, count: number, p: LifeParams): { upkeep: number; capacity: number } {
  let up = 0, capacity = 0;
  for (let j = 0; j < count; j++) { const c = CELLS[b.kind[b.order[j]]]; up += c.upkeep; capacity += c.capacity; }
  return { upkeep: up * sizeFactor(count, p) * p.upkeep, capacity };
}
/** 卵1つの費用。はじめの1細胞・卵黄・卵殻の合計を、産むときに一度だけ払う。卵黄は、かえるまでの成長と維持、子に持たせる分をまかなう */
export function eggCost(b: Body, p: LifeParams): { total: number; yolk: number; shell: number; gift: number; time: number } {
  const gift = partOf(b, b.hatch, p).capacity * p.seedEnergy;
  let yolk = gift;
  for (let c = 1; c <= b.hatch; c++) yolk += partOf(b, c, p).upkeep * p.embryo * p.eggTime + (c > 1 ? CELLS[b.kind[b.order[c - 1]]].cost : 0);
  return { total: (b.n ? CELLS[b.kind[b.order[0]]].cost : 0) + yolk + p.eggShell, yolk, shell: p.eggShell, gift, time: b.hatch * p.eggTime };
}
/** 胎児が子に持っていく分を受け取る速さの上限（1細胞育つ時間あたり） */
export const GIFT_PACE = 3;
/** 胎児1体の費用。親が少しずつ払う。time は、親にずっとゆとりがある場合 */
export function wombCost(b: Body, p: LifeParams): { total: number; gift: number; time: number } {
  const gift = partOf(b, b.order.length, p).capacity * p.seedEnergy, last = Math.ceil(gift / GIFT_PACE * p.wombTime);
  let total = gift + (b.n ? CELLS[b.kind[b.order[0]]].cost : 0);
  for (let c = 1; c <= b.order.length; c++) total += partOf(b, c, p).upkeep * p.embryo * (c < b.order.length ? p.wombTime : last) + (c > 1 ? CELLS[b.kind[b.order[c - 1]]].cost : 0);
  return { total, gift, time: (b.order.length - 1) * p.wombTime + last };
}

/** 設計画面に出す見積もり。役割の名前は細胞の構成から付けた呼び名で、計算には使わない。 */
export function traitsOf(design: readonly DnaCell[], p: LifeParams): Traits {
  const cells = inOrder(design); // 小数の足し算の順番もそろえる
  const errors = designErrors(cells), warnings: string[] = [];
  const size = cells.length;
  const has = (k: number) => count(cells, k) > 0;
  const { power } = thrustOf(cells);
  const speed = size ? p.thrust * power / size : 0;
  const sum = (f: 'upkeep' | 'capacity') => cells.reduce((s, c) => s + CELLS[indexOfKind(c.kind)][f], 0);
  const upkeep = sum('upkeep') * p.upkeep * sizeFactor(size, p) + speed * size * p.moveCost;
  const capacity = sum('capacity');
  const b = compile(cells);
  const cost = birthCost(b, p);
  const birth = b.mode === LAYS ? eggCost(b, p).total : b.mode === BEARS ? wombCost(b, p).total : cost.body + cost.gift;
  const income = count(cells, PHOTO) * p.sun * focusOf([PHOTO, GRAZE, FANG, ROT].filter(has).length, p);
  if (size && !has(GONAD)) warnings.push('生殖細胞がないため、増えません');
  if (size && !has(PHOTO) && !has(GRAZE) && !has(FANG) && !has(ROT)) warnings.push('エネルギーを得る細胞がありません');
  if (has(MOTOR) && !power) warnings.push('推進力が打ち消し合い、進めません');
  if (has(MOTOR) && !has(SENSE)) warnings.push('感覚細胞がないため、食べものを探さずに歩きます');
  const eyes = eyesOf(b).length, blind = count(cells, SENSE) - eyes;
  if (blind) warnings.push(eyes ? `感覚細胞${blind}個が体に囲まれ、外が見えません` : '感覚細胞が体に囲まれ、外が見えません。外側に置いてください');
  const open = openOf(b, GONAD).length, shut = count(cells, GONAD) - open;
  if (shut) warnings.push(open ? `生殖細胞${shut}個が体に囲まれ、はたらきません` : '生殖細胞が体に囲まれ、子を産めません。外側に置いてください');
  if (b.mode !== DIRECT && !isMixed(cells) && has(GONAD)) {
    const name = b.mode === LAYS ? '卵' : '胎盤', idle = count(cells, b.mode === LAYS ? EGG : WOMB) - b.organs.length;
    if (open && !b.vents) warnings.push(`子を産めません。${name}を、外に面した生殖細胞のとなり（上下左右）に置いてください`);
    else if (open > b.vents) warnings.push(`生殖細胞${open - b.vents}個は、となりに${name}がないため休みます`);
    if (b.vents && idle) warnings.push(`${name}${idle}個は、はたらく生殖細胞のとなりにないため休みます`);
    const short = birth + capacity * p.broodKeep - capacity;
    if (b.mode === LAYS && b.vents && short > 0) warnings.push(`ためられる量が、産卵にあと${Math.ceil(short / (1 - p.broodKeep))}必要です。貯蔵などを足してください`);
  }
  if (b.mode === DIRECT && has(GONAD) && birth > capacity * 0.82) warnings.push('ためられる量が少なく、子を産めません。貯蔵などを足してください');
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
