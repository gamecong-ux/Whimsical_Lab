import { DIR_VEC, type Dir } from '../sim/geometry.ts';
import { Rng } from '../sim/rng.ts';
import { CELLS, FANG, GRAZE, MOTOR, PHOTO, ROT, SENSE, SHELL } from './cells.ts';
import { birthCost, compile, eyesOf, focusOf, sightOf, sizeFactor, type Body, type Dna, type DnaCell } from './dna.ts';
import type { LifeParams } from './params.ts';

const COST = Float64Array.from(CELLS, (c) => c.cost);
const FOOD = Float64Array.from(CELLS, (c) => c.food);
const UPKEEP = Float64Array.from(CELLS, (c) => c.upkeep);
const CAPACITY = Float64Array.from(CELLS, (c) => c.capacity);
const HITS = Uint8Array.from(CELLS, (c) => c.hits);
const DX = DIR_VEC.map((d) => d.x), DY = DIR_VEC.map((d) => d.y);

/** 個体。DNA の実体で、傷ついたり育ったりする。 */
export interface Life {
  slot: number;
  id: number;
  dna: number;
  x: number;
  y: number;
  dir: Dir;
  /** 直前の位置と向き（表示をなめらかにするため） */
  px: number;
  py: number;
  pdir: Dir;
  moved: number;
  /** 細胞ごとの残り耐久。0は、まだ育っていないか失った細胞 */
  hp: Uint8Array;
  ready: Int32Array;
  count: number;
  energy: number;
  born: number;
  dies: number;
  nextBirth: number;
  progress: number;
  /** 感覚細胞で決めた行き先 */
  target: number;
  targetId: number;
  tx: number;
  ty: number;
  until: number;
  flee: boolean;
  /** 以下は体の状態から計算し直す値 */
  kinds: Uint8Array;
  /** 外が見えている感覚細胞の番号 */
  eyes: number[];
  capacity: number;
  upkeep: number;
  light: number;
  /** 稼ぎ方を絞っているほど1に近い。何でもこなす体は、それぞれの効率が落ちる */
  focus: number;
  power: number;
  heading: Dir;
  dead: boolean;
}

export type DeathCause = 'starved' | 'eaten' | 'aged';
export type Source = 'sun' | 'plant' | 'meat' | 'carrion';

export interface Species extends Dna {
  id: number;
  body: Body;
  pop: number;
  /** 今ある細胞の合計 */
  mass: number;
  peak: number;
  births: number;
  placed: number;
  deaths: Record<DeathCause, number>;
  gained: Record<Source, number>;
  /** 食べて死なせた相手と、死なせられた相手。相手の番号ごとの数 */
  prey: Map<number, number>;
  killers: Map<number, number>;
  firstTick: number;
  lastTick: number;
  /** 区画ごとの細胞数。同じDNAの混み合いを見る */
  crowd: Int32Array;
  /** 記録の間隔ごとの個体数と細胞数 */
  history: { from: number; pop: number[]; mass: number[] };
}

/** エネルギーの出入り。in の合計 − out の合計 が、世界に残っている量と一致する。 */
export interface Ledger { sun: number; placed: number; upkeep: number; move: number; waste: number; decay: number }

export interface LifeEvent { tick: number; kind: 'extinct' | 'placed' | 'peak' | 'limit'; dna: number; value: number }

export interface LifeWorld {
  params: LifeParams;
  seed: number;
  width: number;
  height: number;
  tick: number;
  rng: Rng;
  species: Species[];
  list: Life[];
  slots: (Life | null)[];
  free: number[];
  nextId: number;
  /** 根を張る生命の層と、動く生命の層。値は slot+1 */
  ground: Int32Array;
  surface: Int32Array;
  groundCell: Uint8Array;
  surfaceCell: Uint8Array;
  /** 動物の死骸と、枯れた植物。捕食細胞が食べられるのは動物の死骸だけ */
  carrion: Float32Array;
  litter: Float32Array;
  light: Float32Array;
  /** 区画ごとの、根を張った光合成細胞の割合。土の養分の取り合いに使う */
  soil: Float32Array;
  ledger: Ledger;
  events: LifeEvent[];
  /** 個体数の上限で、出産を止めた回数 */
  limited: number;
}

export const HISTORY_STEP = 20;
/** 混み合いを数える区画の一辺 */
const BLOCK = 24;
const blocksAcross = (w: LifeWorld) => Math.ceil(w.width / BLOCK);
const blockOf = (w: LifeWorld, o: Life) => Math.floor(o.y / BLOCK) * blocksAcross(w) + Math.floor(o.x / BLOCK);

export function createWorld(params: LifeParams, seed: number): LifeWorld {
  const { width, height } = params;
  const size = width * height;
  const w: LifeWorld = {
    params: { ...params }, seed, width, height, tick: 0, rng: new Rng(seed), species: [], list: [], slots: [], free: [], nextId: 1,
    ground: new Int32Array(size), surface: new Int32Array(size), groundCell: new Uint8Array(size), surfaceCell: new Uint8Array(size),
    carrion: new Float32Array(size), litter: new Float32Array(size), light: new Float32Array(size), soil: new Float32Array(Math.ceil(width / BLOCK) * Math.ceil(height / BLOCK)),
    ledger: { sun: 0, placed: 0, upkeep: 0, move: 0, waste: 0, decay: 0 }, events: [], limited: 0,
  };
  makeLight(w);
  return w;
}

/** なめらかな明暗を作る。粗い格子の乱数を2段重ね、間を補う。 */
function makeLight(w: LifeWorld): void {
  const layer = (cell: number) => {
    const cols = Math.ceil(w.width / cell) + 2, rows = Math.ceil(w.height / cell) + 2;
    const v = Float32Array.from({ length: cols * rows }, () => w.rng.next());
    const ease = (t: number) => t * t * (3 - 2 * t);
    return (x: number, y: number) => {
      const gx = Math.floor(x / cell), gy = Math.floor(y / cell), fx = ease(x / cell - gx), fy = ease(y / cell - gy);
      const at = (i: number, j: number) => v[(gy + j) * cols + gx + i];
      return (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy;
    };
  };
  const big = layer(72), small = layer(26);
  for (let y = 0; y < w.height; y++) for (let x = 0; x < w.width; x++) {
    const v = Math.min(1, Math.max(0, (big(x, y) * 0.75 + small(x, y) * 0.25 - 0.22) / 0.5));
    w.light[y * w.width + x] = 1 - w.params.contrast * (1 - v);
  }
}

const sameDesign = (a: readonly DnaCell[], b: readonly DnaCell[]) => {
  const key = (cells: readonly DnaCell[]) => cells.map((c) => `${c.x},${c.y},${c.kind},${c.kind === 'motor' ? c.dir : 0}`).sort().join('|');
  return key(a) === key(b);
};

/** 世界に DNA を登録する。同じ名前・同じ設計なら、前と同じものとして数える。 */
export function addSpecies(w: LifeWorld, dna: Dna): number {
  const found = w.species.find((s) => s.name === dna.name && sameDesign(s.cells, dna.cells));
  if (found) return found.id;
  const id = w.species.length;
  w.species.push({
    name: dna.name, color: dna.color, mine: dna.mine, cells: dna.cells.map((c) => ({ ...c })), id, body: compile(dna.cells), pop: 0, mass: 0, peak: 0, births: 0, placed: 0,
    deaths: { starved: 0, eaten: 0, aged: 0 }, gained: { sun: 0, plant: 0, meat: 0, carrion: 0 }, prey: new Map(), killers: new Map(),
    crowd: new Int32Array(blocksAcross(w) * Math.ceil(w.height / BLOCK)),
    firstTick: w.tick, lastTick: w.tick, history: { from: Math.ceil(w.tick / HISTORY_STEP), pop: [], mass: [] },
  });
  return id;
}

export const totalPop = (w: LifeWorld) => w.list.length;

/** 体の状態から決まる値を計算し直す。 */
function refresh(w: LifeWorld, o: Life): void {
  const b = w.species[o.dna].body;
  o.kinds.fill(0);
  let cap = 0, up = 0, px = 0, py = 0;
  for (let i = 0; i < b.n; i++) {
    if (!o.hp[i]) continue;
    const k = b.kind[i];
    o.kinds[k]++;
    cap += CAPACITY[k];
    up += UPKEEP[k];
    if (k === MOTOR) { px += DX[b.dir[i]]; py += DY[b.dir[i]]; }
  }
  o.eyes = o.kinds[SENSE] ? eyesOf(b, o.hp) : [];
  o.capacity = cap;
  o.upkeep = up * sizeFactor(o.count, w.params);
  o.power = Math.max(Math.abs(px), Math.abs(py));
  o.heading = Math.abs(px) > Math.abs(py) ? (px > 0 ? 1 : 3) : (py > 0 ? 2 : 0);
  o.focus = focusOf([PHOTO, GRAZE, FANG, ROT].filter((k) => o.kinds[k]).length, w.params);
  if (o.kinds[PHOTO]) measureLight(w, o);
  else o.light = 0;
}

/** 光合成の量。となりの光合成細胞が多いほど影になる。 */
function measureLight(w: LifeWorld, o: Life): void {
  const b = w.species[o.dna].body, grid = b.rooted ? w.ground : w.surface, cellAt = b.rooted ? w.groundCell : w.surfaceCell;
  let sum = 0;
  for (let i = 0; i < b.n; i++) {
    if (!o.hp[i] || b.kind[i] !== PHOTO) continue;
    const x = o.x + b.rx[o.dir][i], y = o.y + b.ry[o.dir][i];
    let crowd = 0;
    for (let d = 0; d < 4; d++) {
      const nx = x + DX[d], ny = y + DY[d];
      if (nx < 0 || ny < 0 || nx >= w.width || ny >= w.height) continue;
      const at = ny * w.width + nx, s = grid[at];
      if (s && w.species[w.slots[s - 1]!.dna].body.kind[cellAt[at]] === PHOTO) crowd++;
    }
    sum += w.light[y * w.width + x] / (1 + w.params.shade * crowd);
  }
  o.light = sum / (1 + w.params.soil * w.soil[blockOf(w, o)]);
}

/** その位置と向きで体が収まるか。except は無視する個体。parts は調べる細胞の数（育つ順） */
function fits(w: LifeWorld, b: Body, x: number, y: number, dir: Dir, hp: Uint8Array | null, except: number): boolean {
  const grid = b.rooted ? w.ground : w.surface, m = hp ? b.n : b.seed;
  for (let j = 0; j < m; j++) {
    const i = hp ? j : b.order[j];
    if (hp && !hp[i]) continue;
    const cx = x + b.rx[dir][i], cy = y + b.ry[dir][i];
    if (cx < 0 || cy < 0 || cx >= w.width || cy >= w.height) return false;
    const s = grid[cy * w.width + cx];
    if (s && s !== except) return false;
  }
  return true;
}

function stamp(w: LifeWorld, o: Life, on: boolean): void {
  const b = w.species[o.dna].body, grid = b.rooted ? w.ground : w.surface, cells = b.rooted ? w.groundCell : w.surfaceCell;
  const rx = b.rx[o.dir], ry = b.ry[o.dir];
  for (let i = 0; i < b.n; i++) {
    if (!o.hp[i]) continue;
    const at = (o.y + ry[i]) * w.width + o.x + rx[i];
    grid[at] = on ? o.slot + 1 : 0;
    if (on) cells[at] = i;
  }
}

function spawn(w: LifeWorld, dna: number, x: number, y: number, dir: Dir, energy: number, grown: boolean): Life {
  const sp = w.species[dna], b = sp.body, slot = w.free.pop() ?? w.slots.length;
  const hp = new Uint8Array(b.n);
  const count = grown ? b.n : b.seed;
  for (let j = 0; j < count; j++) hp[b.order[j]] = HITS[b.kind[b.order[j]]];
  const life = w.params.lifespan * (b.n / 10) ** 0.25 * (0.75 + w.rng.next() * 0.5);
  const o: Life = {
    slot, id: w.nextId++, dna, x, y, dir, px: x, py: y, pdir: dir, moved: w.tick, hp, ready: new Int32Array(b.n), count, energy,
    born: w.tick, dies: w.tick + Math.round(life), nextBirth: w.tick + 10, progress: 0, target: -1, targetId: 0, tx: 0, ty: 0, until: 0, flee: false,
    kinds: new Uint8Array(CELLS.length), eyes: [], capacity: 0, upkeep: 0, light: 0, focus: 1, power: 0, heading: 0, dead: false,
  };
  w.slots[slot] = o;
  stamp(w, o, true);
  refresh(w, o);
  w.list.push(o);
  sp.pop++;
  sp.mass += count;
  sp.peak = Math.max(sp.peak, sp.pop);
  sp.lastTick = w.tick;
  return o;
}

/** 外から個体を投入する。使ったエネルギーは「投入」として帳簿に載せる。収まる場所が足りなければ、入った数だけ返す。 */
export function place(w: LifeWorld, dna: Dna, x: number, y: number, count: number, radius: number): number {
  const id = addSpecies(w, dna), b = w.species[id].body;
  if (!b.n || b.order.length !== b.n) return 0;
  let done = 0;
  for (let i = 0; i < count && w.list.length < w.params.maxLives; i++) {
    for (let t = 0; t < 40; t++) {
      const r = count === 1 && t === 0 ? 0 : radius * Math.sqrt(w.rng.next()) + t * 0.2, a = w.rng.next() * Math.PI * 2;
      const px = Math.round(x + Math.cos(a) * r), py = Math.round(y + Math.sin(a) * r), dir = w.rng.int(4) as Dir;
      if (!fits(w, b, px, py, dir, FULL(b), 0)) continue;
      const o = spawn(w, id, px, py, dir, 0, true);
      o.energy = o.capacity * 0.7;
      w.ledger.placed += o.energy + bodyCost(b, o.hp);
      done++;
      break;
    }
  }
  w.species[id].placed += done;
  if (done && w.tick) w.events.push({ tick: w.tick, kind: 'placed', dna: id, value: done });
  return done;
}
const fulls = new WeakMap<Body, Uint8Array>();
const FULL = (b: Body): Uint8Array => fulls.get(b) ?? (fulls.set(b, new Uint8Array(b.n).fill(1)), fulls.get(b)!);

export function bodyCost(b: Body, hp: Uint8Array): number {
  let sum = 0;
  for (let i = 0; i < b.n; i++) if (hp[i]) sum += COST[b.kind[i]];
  return sum;
}

function drop(w: LifeWorld, b: Body, at: number, amount: number): void { (b.rooted ? w.litter : w.carrion)[at] += amount; }

/** 1細胞を体から外す。食べられたのでなければ、栄養は死骸としてその場に残る。 */
function loseCell(w: LifeWorld, o: Life, i: number, eaten: boolean): void {
  const b = w.species[o.dna].body, k = b.kind[i];
  const at = (o.y + b.ry[o.dir][i]) * w.width + o.x + b.rx[o.dir][i];
  (b.rooted ? w.ground : w.surface)[at] = 0;
  o.hp[i] = 0;
  o.count--;
  w.species[o.dna].mass--;
  w.ledger.waste += COST[k] - FOOD[k];
  if (!eaten) drop(w, b, at, FOOD[k]);
}

function die(w: LifeWorld, o: Life, cause: DeathCause, killer = -1): void {
  if (o.dead) return;
  const sp = w.species[o.dna], b = sp.body;
  const share = o.count ? Math.max(0, o.energy) / o.count : 0;
  w.ledger.waste += o.count ? Math.min(0, o.energy) : o.energy; // 使いすぎた端数も帳簿に戻す
  for (let i = 0; i < b.n; i++) {
    if (!o.hp[i]) continue;
    drop(w, b, (o.y + b.ry[o.dir][i]) * w.width + o.x + b.rx[o.dir][i], share);
    loseCell(w, o, i, false);
  }
  o.energy = 0;
  o.dead = true;
  w.slots[o.slot] = null;
  w.free.push(o.slot);
  sp.pop--;
  sp.deaths[cause]++;
  sp.lastTick = w.tick;
  if (killer >= 0) {
    sp.killers.set(killer, (sp.killers.get(killer) ?? 0) + 1);
    const p = w.species[killer].prey;
    p.set(o.dna, (p.get(o.dna) ?? 0) + 1);
  }
  if (!sp.pop) w.events.push({ tick: w.tick, kind: 'extinct', dna: o.dna, value: w.tick });
}

const seen = new Uint8Array(256), stack = new Uint8Array(256);
/** 体が分かれたら、いちばん大きいまとまりだけを残す。 */
function keepLargest(w: LifeWorld, o: Life): void {
  const b = w.species[o.dna].body;
  let best = 0, bestMark = 0, mark = 0;
  seen.fill(0, 0, b.n);
  for (let s = 0; s < b.n; s++) {
    if (!o.hp[s] || seen[s]) continue;
    mark++;
    let top = 0, size = 0;
    stack[top++] = s;
    seen[s] = mark;
    while (top) {
      const i = stack[--top];
      size++;
      for (const j of b.near[i]) if (o.hp[j] && !seen[j]) { seen[j] = mark; stack[top++] = j; }
    }
    if (size > best) { best = size; bestMark = mark; }
  }
  if (mark < 2) return;
  const share = o.energy / o.count;
  for (let i = 0; i < b.n; i++) {
    if (!o.hp[i] || seen[i] === bestMark) continue;
    drop(w, b, (o.y + b.ry[o.dir][i]) * w.width + o.x + b.rx[o.dir][i], share);
    o.energy -= share;
    loseCell(w, o, i, false);
  }
}

/** 相手の1細胞をかじる。壊せたら、その細胞の栄養と、相手がためたエネルギーの1細胞分を得る。 */
function bite(w: LifeWorld, o: Life, foe: Life, hit: number, yieldRate: number, source: Source): void {
  const b = w.species[foe.dna].body;
  let i = hit;
  if (b.kind[i] !== SHELL && foe.kinds[SHELL]) for (const j of b.near[i]) if (foe.hp[j] && b.kind[j] === SHELL) { i = j; break; }
  if (--foe.hp[i] > 0) return;
  foe.hp[i] = 1; // loseCell が数え直せるよう、外す直前まで生きている扱いにする
  const share = foe.energy / foe.count, gain = FOOD[b.kind[i]] + share;
  foe.energy -= share;
  loseCell(w, foe, i, true);
  take(w, o, gain, yieldRate, source);
  if (!foe.count) return die(w, foe, 'eaten', o.dna);
  if (foe.count > 1) keepLargest(w, foe);
  refresh(w, foe);
  // 動く・食べる・育つ力をすべて失った体は、もう生きられない
  if (!canLive(foe)) die(w, foe, 'eaten', o.dna);
}
const canLive = (o: Life) => o.kinds[PHOTO] + o.kinds[GRAZE] + o.kinds[FANG] + o.kinds[ROT] > 0;

function take(w: LifeWorld, o: Life, amount: number, rate: number, source: Source): void {
  const got = Math.min(amount * rate * o.focus, Math.max(0, o.capacity - o.energy));
  o.energy += got;
  w.ledger.waste += amount - got;
  w.species[o.dna].gained[source] += got;
}

/** 食事。満腹に近いときは食べない。食べたら true。 */
function eat(w: LifeWorld, o: Life): boolean {
  if (o.energy > o.capacity * w.params.satiety) return false;
  const b = w.species[o.dna].body, p = w.params;
  let ate = false;
  for (let i = 0; i < b.n; i++) {
    const k = b.kind[i];
    if ((k !== GRAZE && k !== FANG && k !== ROT) || !o.hp[i] || o.ready[i] > w.tick) continue;
    const x = o.x + b.rx[o.dir][i], y = o.y + b.ry[o.dir][i], turn = w.rng.int(4);
    let corpse = -1, corpseSize = 0.2, pile = w.carrion;
    for (let t = -1; t < 4; t++) {
      const d = (t + turn) & 3, cx = t < 0 ? x : x + DX[d], cy = t < 0 ? y : y + DY[d];
      if (cx < 0 || cy < 0 || cx >= w.width || cy >= w.height) continue;
      const at = cy * w.width + cx;
      if (k !== GRAZE && w.carrion[at] > corpseSize) { corpse = at; corpseSize = w.carrion[at]; pile = w.carrion; }
      if (k === ROT && w.litter[at] > corpseSize) { corpse = at; corpseSize = w.litter[at]; pile = w.litter; }
      if (k === ROT) continue;
      const s = (k === GRAZE ? w.ground : w.surface)[at];
      if (!s) continue;
      const foe = w.slots[s - 1]!;
      if (foe.dna === o.dna) continue;
      bite(w, o, foe, (k === GRAZE ? w.groundCell : w.surfaceCell)[at], k === GRAZE ? p.plantYield : p.meatYield, k === GRAZE ? 'plant' : 'meat');
      o.ready[i] = w.tick + (k === GRAZE ? p.grazeRest : p.fangRest);
      ate = true;
      corpse = -1;
      break;
    }
    if (corpse >= 0) {
      const amount = Math.min(3, pile[corpse]);
      pile[corpse] -= amount;
      take(w, o, amount, k === ROT ? 0.95 : p.scavenge, 'carrion');
      o.ready[i] = w.tick + (k === ROT ? 3 : p.fangRest);
      ate = true;
    }
  }
  return ate;
}

/** まわりをいくつか見て、逃げる相手か、いちばん見合う食べものを選ぶ。 */
function look(w: LifeWorld, o: Life): void {
  const range = sightOf(o.eyes.length, w.params), b = w.species[o.dna].body, hungry = o.energy < o.capacity * w.params.satiety;
  let best = 0;
  if (o.targetId && o.until > w.tick && !o.flee) best = 0.35;
  for (let t = 0; t < 26; t++) {
    const r = range * Math.sqrt(w.rng.next()), a = w.rng.next() * 6.283185;
    const eye = o.eyes[t % o.eyes.length]; // 見える感覚細胞を順に使い、その細胞の位置から見る
    const x = Math.round(o.x + b.rx[o.dir][eye] + Math.cos(a) * r), y = Math.round(o.y + b.ry[o.dir][eye] + Math.sin(a) * r);
    if (x < 0 || y < 0 || x >= w.width || y >= w.height) continue;
    const at = y * w.width + x, s = w.surface[at];
    if (s) {
      const foe = w.slots[s - 1]!;
      if (foe.dna === o.dna) continue;
      if (foe.kinds[FANG] && foe.count * 2 > o.count && r < range * 0.7 && foe.kinds[FANG] >= o.kinds[FANG]) {
        o.flee = true; o.target = foe.slot; o.targetId = foe.id; o.tx = foe.x; o.ty = foe.y; o.until = w.tick + 14;
        return;
      }
      // 体に見合わない小さな獲物は追わない（となりに来れば食べる）
      if (hungry && o.kinds[FANG] && foe.count * 5 > o.count) {
        const v = (3 + Math.min(foe.count, 12)) / (r + 4);
        if (v > best) { best = v; o.flee = false; o.target = foe.slot; o.targetId = foe.id; o.until = w.tick + 40; o.tx = foe.x; o.ty = foe.y; }
        continue;
      }
    }
    if (!hungry) continue;
    if (o.kinds[GRAZE] && w.ground[at]) {
      const v = 5 / (r + 4);
      if (w.slots[w.ground[at] - 1]!.dna !== o.dna && v > best) { best = v; o.flee = false; o.target = -1; o.targetId = -1; o.tx = x; o.ty = y; o.until = w.tick + 30; }
    }
    const meat = w.carrion[at] + (o.kinds[ROT] ? w.litter[at] : 0);
    if (meat > 0.5 && (o.kinds[ROT] || o.kinds[FANG])) {
      const v = (o.kinds[ROT] ? 3 : 1.2) * (1 + Math.min(meat, 6)) / (r + 4);
      if (v > best) { best = v; o.flee = false; o.target = -1; o.targetId = -1; o.tx = x; o.ty = y; o.until = w.tick + 30; }
    }
  }
}

function tryTurn(w: LifeWorld, o: Life, dir: Dir): boolean {
  const b = w.species[o.dna].body;
  if (dir === o.dir) return true;
  if (!fits(w, b, o.x, o.y, dir, o.hp, o.slot + 1)) return false;
  stamp(w, o, false);
  remember(w, o);
  o.dir = dir;
  stamp(w, o, true);
  return true;
}
const remember = (w: LifeWorld, o: Life) => {
  if (o.moved !== w.tick) { o.px = o.x; o.py = o.y; o.pdir = o.dir; o.moved = w.tick; }
};

const blockers: Life[] = [];
/** 進む先をふさぐ個体が、合わせても自分よりずっと軽ければ、押しのけて進む。 */
function push(w: LifeWorld, o: Life, d: number): boolean {
  const b = w.species[o.dna].body;
  blockers.length = 0;
  let weight = 0;
  for (let i = 0; i < b.n; i++) {
    if (!o.hp[i]) continue;
    const x = o.x + b.rx[o.dir][i] + DX[d], y = o.y + b.ry[o.dir][i] + DY[d];
    if (x < 0 || y < 0 || x >= w.width || y >= w.height) return false;
    const s = w.surface[y * w.width + x];
    if (!s || s === o.slot + 1) continue;
    const foe = w.slots[s - 1]!;
    if (blockers.includes(foe)) continue;
    weight += foe.count;
    if (weight * 2.5 > o.count) return false;
    blockers.push(foe);
  }
  for (const foe of blockers) {
    // 前へ押せなければ、横へどける
    const way = [d, (d + 1) & 3, (d + 3) & 3].find((q) => fits(w, w.species[foe.dna].body, foe.x + DX[q], foe.y + DY[q], foe.dir, foe.hp, foe.slot + 1));
    if (way === undefined) return false;
    shift(w, foe, way);
  }
  // 横へどけただけでは、まだ道に残っていることがある
  return fits(w, b, o.x + DX[d], o.y + DY[d], o.dir, o.hp, o.slot + 1);
}
function shift(w: LifeWorld, o: Life, d: number): void {
  stamp(w, o, false);
  remember(w, o);
  o.x += DX[d];
  o.y += DY[d];
  stamp(w, o, true);
}

function move(w: LifeWorld, o: Life): void {
  const b = w.species[o.dna].body, p = w.params;
  if (!o.power) return;
  if (o.eyes.length && (w.tick + o.slot) % 3 === 0) look(w, o);
  let want = -1;
  if (o.until > w.tick) {
    if (o.targetId > 0) {
      const foe = w.slots[o.target];
      if (foe && foe.id === o.targetId) { o.tx = foe.x; o.ty = foe.y; } else o.until = 0;
    }
    const sign = o.flee ? -1 : 1, dx = (o.tx - o.x) * sign, dy = (o.ty - o.y) * sign;
    const now = (o.heading + o.dir) & 3, along = dx * DX[now] + dy * DY[now];
    if (!o.flee && Math.abs(dx) + Math.abs(dy) < 2) o.until = 0;
    else if (along <= 0) want = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0);
  } else if (w.rng.chance(0.03)) want = w.rng.int(4);
  if (want >= 0) tryTurn(w, o, ((want - o.heading + 4) & 3) as Dir);
  // 急いでいるのは、逃げるときと追うときだけ。ほかは8割の力で歩く
  o.progress += p.thrust * o.power / o.count * (o.until > w.tick ? 1 : 0.8);
  while (o.progress >= 1) {
    o.progress--;
    const cost = o.count * p.moveCost;
    if (o.energy <= cost) { o.progress = 0; return; }
    const d = (o.heading + o.dir) & 3;
    if (!fits(w, b, o.x + DX[d], o.y + DY[d], o.dir, o.hp, o.slot + 1) && !push(w, o, d)) {
      if (w.rng.chance(0.4)) tryTurn(w, o, ((o.dir + (w.rng.chance(0.5) ? 1 : 3)) & 3) as Dir);
      o.progress = 0;
      return;
    }
    shift(w, o, d);
    o.energy -= cost;
    w.ledger.move += cost;
  }
}

/** 体を育てるとき、費用のほかに手元へ残しておく量（ためられる量に対する割合） */
export const GROW_KEEP = 0.3;
/** 子を産んだあと、親に残しておく量（同上） */
export const BIRTH_KEEP = 0.1;
/** 足りない細胞を1つ作る。生まれたあとの成長も、傷の治りも同じしくみ。 */
function grow(w: LifeWorld, o: Life): void {
  const b = w.species[o.dna].body, grid = b.rooted ? w.ground : w.surface;
  for (let j = 0; j < b.n; j++) {
    const i = b.order[j], k = b.kind[i];
    if (o.hp[i]) continue;
    if (o.energy < COST[k] + o.capacity * GROW_KEEP) return;
    const x = o.x + b.rx[o.dir][i], y = o.y + b.ry[o.dir][i], at = y * w.width + x;
    if (x < 0 || y < 0 || x >= w.width || y >= w.height || grid[at] || !b.near[i].some((n) => o.hp[n])) continue;
    o.hp[i] = HITS[k];
    o.count++;
    o.energy -= COST[k];
    grid[at] = o.slot + 1;
    (b.rooted ? w.groundCell : w.surfaceCell)[at] = i;
    w.species[o.dna].mass++;
    return refresh(w, o);
  }
}

function breed(w: LifeWorld, o: Life): void {
  const b = w.species[o.dna].body;
  const { body, gift } = birthCost(b, w.params);
  if (o.energy < body + gift + o.capacity * BIRTH_KEEP) return;
  if (w.list.length >= w.params.maxLives) {
    if (!w.limited++) w.events.push({ tick: w.tick, kind: 'limit', dna: o.dna, value: w.params.maxLives });
    return;
  }
  // 根を張る生命は種を遠くへ飛ばし、動く生命はすぐそばに産む
  for (let t = 0; t < 4; t++) {
    const a = w.rng.next() * 6.283185, r = b.reach * 2 + 1 + w.rng.next() * (b.rooted ? 9 : 3);
    const x = Math.round(o.x + Math.cos(a) * r), y = Math.round(o.y + Math.sin(a) * r), dir = w.rng.int(4) as Dir;
    if (!fits(w, b, x, y, dir, null, 0)) continue;
    o.energy -= body + gift;
    spawn(w, o.dna, x, y, dir, gift, false);
    w.species[o.dna].births++;
    // 同じDNAが密集していると、次に産むまでが長くなる（どの生命にも同じ）
    const dense = w.species[o.dna].crowd[blockOf(w, o)] / (BLOCK * BLOCK);
    o.nextBirth = w.tick + Math.max(1, Math.round(w.params.birthRest * (b.n / 10) ** 0.7 / b.vents * (1 + w.params.kin * dense)));
    return;
  }
  o.nextBirth = w.tick + 6;
}

function live(w: LifeWorld, o: Life): void {
  const p = w.params, b = w.species[o.dna].body;
  if (w.tick >= o.dies) return die(w, o, 'aged');
  const cost = o.upkeep * p.upkeep;
  o.energy -= cost;
  w.ledger.upkeep += cost;
  if (o.light) {
    if ((w.tick + o.slot) % 8 === 0) measureLight(w, o);
    const got = Math.min(o.light * p.sun * o.focus, Math.max(0, o.capacity - o.energy));
    o.energy += got;
    w.ledger.sun += got;
    w.species[o.dna].gained.sun += got;
  }
  if (o.energy <= 0) return die(w, o, 'starved');
  const busy = o.kinds[GRAZE] + o.kinds[FANG] + o.kinds[ROT] > 0 && eat(w, o);
  if (!b.rooted && !busy) move(w, o); // 食べている間は立ち止まる
  if ((w.tick + o.slot) % 4 === 0) {
    if (o.count < b.n) grow(w, o);
    else if (b.vents && w.tick >= o.nextBirth) breed(w, o);
  }
}

export function stepWorld(w: LifeWorld): void {
  w.tick++;
  const n = w.list.length, start = n ? w.rng.int(n) : 0, back = w.rng.chance(0.5);
  for (let i = 0; i < n; i++) {
    const o = w.list[back ? (start - i + n) % n : (start + i) % n];
    if (!o.dead) live(w, o);
  }
  let keep = 0;
  for (const o of w.list) if (!o.dead) w.list[keep++] = o;
  w.list.length = keep;
  if (w.tick % 16 === 0) {
    rotAway(w);
    for (const s of w.species) s.crowd.fill(0);
    w.soil.fill(0);
    for (const o of w.list) {
      const at = blockOf(w, o), sp = w.species[o.dna];
      sp.crowd[at] += o.count;
      if (sp.body.rooted) w.soil[at] += o.kinds[PHOTO] / (BLOCK * BLOCK);
    }
  }
  if (w.tick % HISTORY_STEP === 0) for (const s of w.species) {
    s.history.pop.push(s.pop);
    s.history.mass.push(s.mass);
  }
}

function rotAway(w: LifeWorld): void {
  const rate = 1 - (1 - w.params.decay) ** 16;
  for (const pile of [w.carrion, w.litter]) for (let i = 0; i < pile.length; i++) {
    const v = pile[i];
    if (!v) continue;
    const next = v < 0.05 ? 0 : Math.fround(v * (1 - rate));
    w.ledger.decay += v - next;
    pile[i] = next;
  }
}

/** 世界に残っているエネルギー（体・ためた分・死骸）の合計。 */
export function storedEnergy(w: LifeWorld): number {
  let sum = 0;
  for (const o of w.list) sum += o.energy + bodyCost(w.species[o.dna].body, o.hp);
  for (const pile of [w.carrion, w.litter]) for (const v of pile) sum += v;
  return sum;
}
