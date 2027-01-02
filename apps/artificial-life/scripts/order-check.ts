/**
 * 第15回：細胞を置く順番だけを変えて、設計の予測・実際に生まれる子・世界の進みが変わるかを調べる。
 * node --experimental-strip-types scripts/order-check.ts [出力.json]
 */
import { writeFileSync } from 'node:fs';
import { birthCost, compile, traitsOf, type Dna, type DnaCell } from '../src/life/dna.ts';
import { LIFE_DEFAULTS as P } from '../src/life/params.ts';
import { draw, findSample } from '../src/life/samples.ts';
import { DEFAULT_WEIGHTS, dnaOf, tallyCells } from '../src/life/score.ts';
import { createWorld, place, stepWorld, type Life } from '../src/life/world.ts';
import { Rng } from '../src/sim/rng.ts';

export const DESIGNS: Record<string, DnaCell[]> = {
  'L1（生殖2）': draw('ffsff', 'bb^bh', '^^^^^', '.o.o.'),
  'オオトラ（生殖1・口4）': draw('ffsff', 'bb^bh', '^^^^^', '.o...'),
  'ハネムシ（生殖1・口2）': draw('gsg', '^o^'),
  '生殖3・感覚2の草食': draw('sgs', 'g^g', 'o^o', 'bob'),
};
/** 置く順番の作り方。消して置き直すと、その細胞は最後に回る */
export const ORDERS: Record<string, (c: DnaCell[]) => DnaCell[]> = {
  左の生殖が先: (c) => gonads(c, 1),
  右の生殖が先: (c) => gonads(c, -1),
  逆順: (c) => [...c].reverse(),
  先頭5個を置き直す: (c) => [...c.slice(5), ...c.slice(0, 5)],
  ...Object.fromEntries([1, 2, 3, 4].map((seed) => [`並べ替え${seed}`, (c: DnaCell[]) => shuffled(c, seed)])),
};
const gonads = (c: DnaCell[], way: number) => [...c.filter((v) => v.kind === 'gonad').sort((a, b) => way * (a.x - b.x)), ...c.filter((v) => v.kind !== 'gonad')];
function shuffled(c: DnaCell[], seed: number): DnaCell[] {
  const r = new Rng(seed), out = [...c];
  for (let i = out.length - 1; i > 0; i--) { const j = r.int(i + 1); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}
const at = (c: DnaCell) => `${c.x},${c.y},${c.kind},${c.dir}`;
/** 設計だけから決まるもの。位置で書くので、順番が違っても比べられる */
export function predict(cells: DnaCell[]) {
  const b = compile(cells), t = traitsOf(cells, P), c = birthCost(b, P), order = [...b.order].map((i) => at(cells[i]));
  return { order, seed: b.seed, n: b.n, child: order.slice(0, b.seed).sort(), d2: dnaOf(tallyCells([...b.order.slice(0, b.seed)].map((i) => cells[i])), DEFAULT_WEIGHTS), cost: c.body + c.gift, speed: t.speed, upkeep: t.upkeep };
}
/** 獲物と草のある小さな世界へ放して進める。体は位置で書き出す */
export function play(cells: DnaCell[], steps = 1200, move?: Dna['move']) {
  const w = createWorld({ ...P, width: 120, height: 80 }, 5), log: string[] = [], births: string[][] = [];
  place(w, findSample('moss'), 60, 40, 120, 50);
  for (let i = 0; i < 200; i++) stepWorld(w);
  place(w, findSample('mite'), 60, 40, 40, 40);
  place(w, { name: '試し', color: '#ffffff', cells, ...(move ? { move } : {}) }, 60, 40, 12, 30);
  const me = w.species.length - 1, body = (o: Life) => w.species[o.dna].cells.flatMap((c, i) => (o.hp[i] ? [`${at(c)}:${o.hp[i]}`] : [])).sort();
  w.lab = { onBrood: (kind, d, _p, child) => { if (kind === 'independent' && d === me) births.push(w.species[me].cells.filter((_, i) => (child as Life).hp[i]).map(at).sort()); } };
  for (let i = 0; i < steps; i++) { stepWorld(w); if (i % 20 === 19) log.push(JSON.stringify([w.ledger, w.species.map((s) => [s.pop, s.births, s.deaths, s.gained]), w.list.map((o) => [o.id, o.parent, o.x, o.y, o.dir, o.energy, o.progress, body(o)])])); }
  return { log, births };
}
if (process.argv[1]?.endsWith('order-check.ts')) {
  const out: Record<string, unknown>[] = [];
  for (const [name, cells] of Object.entries(DESIGNS)) {
    const base = play(cells);
    for (const [how, f] of Object.entries(ORDERS)) {
      const c = f(cells), p = predict(c), g = play(c), same = g.log.findIndex((v, i) => v !== base.log[i]);
      out.push({ 設計: name, 置き方: how, 予測: `${p.seed}/${p.n}`, D2: +p.d2.toFixed(2), 出産費用: +p.cost.toFixed(2), 実際の子: [...new Set(g.births.map((b) => b.length))].join('・') || 'なし', 出生数: g.births.length, 世界がずれた時刻: same < 0 ? 'ずれない' : (same + 1) * 20 });
    }
  }
  console.table(out);
  if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(out, null, 1));
}
