import { Rng } from '../sim/rng.ts';
import { CELLS } from './cells.ts';
import { byPlace, cleanCells, compile, eyesOf, inOrder, isMixed, moveOf, usesBrood } from './dna.ts';
import { FEATURES } from './features.ts';
import { cleanParams } from './params.ts';
import { HISTORY_STEP, newBrood, thin, type LifeWorld, type Species } from './world.ts';

const VERSION = 1;
/** 世界をそのまま写し取る。読み直すと、続きが同じ結果になる。 */
export function takeSnapshot(w: LifeWorld): unknown {
  const { rng, species, slots: _slots, lab: _lab, ...rest } = w;
  void _slots; void _lab;
  return structuredClone({
    version: VERSION, rng: (rng as unknown as { state: number }).state, rest, slotCount: w.slots.length,
    species: species.map(({ body: _body, ...s }) => { void _body; return s; }),
  });
}

/** 卵・胎盤・卵・妊娠を含む、第11回の世界か。絶滅した系統に残っていても、記録ごと第11回のものとして扱う */
export function isBroodWorld(raw: unknown): boolean {
  const s = raw as { rest?: { eggs?: Map<number, unknown>; list?: { wombs?: unknown }[] }; species?: { cells: Parameters<typeof usesBrood>[0] }[] } | null;
  return !!s && ((s.rest?.eggs?.size ?? 0) > 0 || !!s.rest?.list?.some((o) => o.wombs) || !!s.species?.some((x) => usesBrood(x.cells)));
}

/** 開けなければ null。元のデータには手を加えない */
export function openSnapshot(raw: unknown): LifeWorld | null {
  const s = structuredClone(raw) as { version?: number; rng: number; rest: Omit<LifeWorld, 'rng' | 'species' | 'slots'>; slotCount: number; species: Omit<LifeWorld['species'][number], 'body'>[] } | null;
  if (!s || s.version !== VERSION || !s.species.every((x) => cleanCells(x.cells) && !isMixed(x.cells))) return null;
  if (!FEATURES.brood && isBroodWorld(s)) return null;
  const w: LifeWorld = { ...s.rest, params: cleanParams({ ...s.rest.params, /* 妊娠用の値が分かれる前の保存は、そのときの値で続ける */ wombKeep: s.rest.params.wombKeep ?? s.rest.params.broodKeep }), rng: new Rng(s.rng), species: s.species.map((x) => ({ ...x, body: compile(x.cells) })), slots: Array.from({ length: s.slotCount }, () => null) };
  // 第10回までの世界には、卵も、卵と胎盤の細胞の数もない。0で補うだけで、数え直しはしない
  w.rules ??= 10;
  w.eggs ??= new Map();
  w.nextEgg ??= 1;
  const pad = (t: number[]) => { while (t.length < CELLS.length) t.push(0); };
  for (const sp of w.species) { if (sp.move && moveOf(sp) === 'always') delete sp.move; sp.eggs ??= 0; sp.brood ??= newBrood(); if (sp.tally) pad(sp.tally); sp.history.cells?.forEach(pad); }
  tidy(w);
  for (const o of w.list) {
    if (o.kinds.length < CELLS.length) { const k = new Uint8Array(CELLS.length); k.set(o.kinds); o.kinds = k; }
    o.parent ??= 0; // 親の記録がない個体は、外から放したものと同じ扱い
    w.slots[o.slot] = o;
    o.eyes = eyesOf(w.species[o.dna].body, o.hp); // 前に保存した世界には入っていない
  }
  if (!w.record) upgrade(w);
  return w;
}

/**
 * 第14回までに保存した世界では、自作の細胞が置いた順に並んでいる。並びだけを直し、個体の傷・休み・妊娠中の胎盤の番号も一緒に付けかえる。
 * 今ある体、エネルギー、成長の段階は変わらない。
 */
function tidy(w: LifeWorld): void {
  const now = new Map<number, number[]>(); // 前の番号 → 新しい番号
  for (const s of w.species) {
    if (s.cells.every((c, i) => !i || byPlace(s.cells[i - 1], c) < 0)) continue;
    const old = s.cells;
    s.cells = inOrder(old);
    s.body = compile(s.cells);
    now.set(s.id, old.map((c) => s.cells.indexOf(c)));
  }
  for (const o of w.list) {
    const to = now.get(o.dna), b = w.species[o.dna].body;
    if (!to) continue;
    const hp = o.hp.slice(), ready = o.ready.slice(), grid = b.rooted ? w.groundCell : w.surfaceCell;
    to.forEach((n, i) => { o.hp[n] = hp[i]; o.ready[n] = ready[i]; });
    for (let i = 0; i < b.n; i++) if (o.hp[i]) grid[(o.y + b.ry[o.dir][i]) * w.width + o.x + b.rx[o.dir][i]] = i;
    for (const f of o.wombs ?? []) f.organ = to[f.organ];
  }
}

/** 第9回までに保存した世界には、細胞の種類ごとの数がない。今の数は体から数え直し、過去の分は「内訳なし」とする。 */
function upgrade(w: LifeWorld): void {
  const old = w.species.map((s) => (s as Species & { history: { pop: number[] } }).history.pop), n = Math.max(0, ...old.map((p) => p.length));
  const last = Math.floor(w.tick / HISTORY_STEP) * HISTORY_STEP;
  w.record = { step: HISTORY_STEP, ticks: Array.from({ length: n }, (_, i) => last - (n - 1 - i) * HISTORY_STEP), since: n };
  w.species.forEach((s, i) => {
    s.tally = CELLS.map(() => 0);
    s.history = { pop: [...Array<number>(n - old[i].length).fill(0), ...old[i]], cells: Array.from({ length: n }, () => CELLS.map(() => 0)) };
  });
  for (const o of w.list) { const s = w.species[o.dna]; for (let i = 0; i < s.body.n; i++) if (o.hp[i]) s.tally[s.body.kind[i]]++; }
  thin(w);
}
