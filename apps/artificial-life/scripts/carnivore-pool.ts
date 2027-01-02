/** 第13回の候補の体。文字は draw と同じ（f捕食 s感覚 ^運動 o生殖 b貯蔵 h殻）。上が前。候補用の乱数は、世界の乱数と別。 */
import { Rng } from '../src/sim/rng.ts';
import { birthCost, compile, designErrors, openOf, thrustOf, traitsOf, DNA_SIZE } from '../src/life/dna.ts';
import { GONAD } from '../src/life/cells.ts';
import { LIFE_DEFAULTS as P } from '../src/life/params.ts';
import { draw } from '../src/life/samples.ts';

export interface Shape { rows: string; from: string; band: '小' | '中' | '大'; n: number }
export const FOX = 'fsf/^^^/.o.', TIGER = 'f.s.f/ffbff/^^b^^/.^o^.';
const trim = (g: string[]): string[] => { let r = g.filter((v) => /[^.]/.test(v)); const a = Math.min(...r.map((v) => v.search(/[^.]/))), b = Math.max(...r.map((v) => v.replace(/\.+$/, '').length)); r = r.map((v) => v.padEnd(b, '.').slice(a, b)); return r; };
export const tidy = (rows: string) => trim(rows.split('/').map((r, _, all) => r.padEnd(Math.max(...all.map((v) => v.length)), '.'))).join('/');
const mirror = (rows: string) => rows.split('/').map((r) => [...r].reverse().join('').replace(/[<>]/g, (c) => (c === '<' ? '>' : '<'))).join('/');
export const size = (rows: string) => rows.replace(/[./]/g, '').length;
export const bandOf = (n: number): Shape['band'] => (n <= 6 ? '小' : n <= 12 ? '中' : '大');
/** 使えない理由。空なら、編集画面で組めて、動けて、構造上は子を産める純肉食 */
export function problem(rows: string): string {
  const cells = draw(...rows.split('/')), kinds = new Set(cells.map((c) => c.kind)), b = compile(cells), c = birthCost(b, P), cap = traitsOf(cells, P).capacity;
  if (cells.length < 3 || cells.length > 20 || rows.split('/').some((r) => r.length > DNA_SIZE) || rows.split('/').length > DNA_SIZE) return '大きさ';
  if (designErrors(cells).length) return 'つながっていない';
  if (!kinds.has('fang') || !kinds.has('motor') || !kinds.has('gonad') || [...kinds].some((k) => k === 'photo' || k === 'graze' || k === 'rot')) return '純肉食でない';
  if (!openOf(b, GONAD).length) return '生殖が囲まれている';
  if (!thrustOf(cells).power) return '進めない';
  return c.body + c.gift + cap * 0.1 > cap ? '貯蔵上限が出産の費用に届かない' : '';
}
const HAND: [string, string[]][] = [
  ['既存', [FOX, TIGER]],
  ['最小構成', ['f/^/o', 'f^o', '^f/o.', 'f^/o.', 'f/o/^', '^/f/o', 'of/.^']],
  ['感覚つきの最小', ['fs/^o', 'f/s/^/o', '.f./s^o', 'f./s^/o.', 's/f/^/o', '^f/os', 'fso/.^.']],
  ['感覚なし', ['f.f/^^^/.o.', 'f/^/^/o', 'ff/^^/o.', 'ff/^o', 'fff/^o^', 'ffff/^^^^/.oo.', 'ff/^^/^^/oo']],
  ['口を前に集める', ['ff/s^/^o', 'fsf/^o^', 'ffs/^^^/.o.', 'fff/^s^/.o.', '.f./fsf/^^^/.o.', 'ffff/^s^^/.oo.']],
  ['口を側面に', ['.s./f^f/^o^', '.s./f^f/.^./.o.', '.s./f^f/f^f/.o.', 'f^f/fsf/^o^', '.s./^^^/fof']],
  ['運動を多く', ['fs/^^/^o', 'fsf/^^^/^o^', '.f./^s^/^o^', 'fsf/^^^/^^^/.o.', 'fs/^^/^^/.o', '.fsf./^^^^^/.^o^.']],
  ['貯蔵あり', ['fs/^b/o.', 'fsf/^b^/.o.', 'fsf/^^^/bob', 'fsf/b^b/^o^', 'fsf/^b^/^o^', 'fsbf/^^^^/.oo.', 'fsf/bbb/^^^/.o.']],
  ['ハエトリ対策の殻', ['fsf/h^h/^o^', 'fsf/^^^/hoh', '.h./fsf/^^^/.o.', 'hsh/f^f/^o^', 'fs/^h/o.', 'hfsfh/.^^^./..o..', 'fsf/^h^/^o^']],
  ['生殖の近くを変える', ['sof/^^f', 'fof/^s^', 'fo/s^', 'fos/^^^/f..', 'sfo/^^^/..f', 'f^o/sf^']],
  ['生殖を増やす', ['fs/o^/.o', 'fsf/^^^/o.o', 'osf/^^o', 'fsf/o^o', 'fsf/^^^/ooo', 'f/^/oo', 'ofo/.^.']],
  ['大型の手作り', ['ffsff/^^^^^/bobob', 'ffsff/^^^^^/^^o^^', 'fsfsf/^^^^^/.^o^.', 'ffsff/hb^bh/^^^^^/.o.o.', '.fsf./f^^^f/.^^^./.ooo.', 'hfsfh/h^^^h/.^^^./..o..', 'ffsff/^^f^^/.^^^./..o..', 'fssf/f^^f/^^^^/^oo^']],
];
const KINDS = [...'ffff^^^^^^sobh'];
const at = (rows: string) => { const m = new Map<string, string>(); rows.split('/').forEach((r, y) => [...r].forEach((c, x) => { if (c !== '.') m.set(`${x},${y}`, c); })); return m; };
const text = (m: Map<string, string>) => { const p = [...m.keys()].map((k) => k.split(',').map(Number)), x0 = Math.min(...p.map((v) => v[0])), y0 = Math.min(...p.map((v) => v[1])), W = Math.max(...p.map((v) => v[0])) - x0 + 1, H = Math.max(...p.map((v) => v[1])) - y0 + 1; return Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => m.get(`${x + x0},${y + y0}`) ?? '.').join('')).join('/'); };
const spots = (m: Map<string, string>) => [...new Set([...m.keys()].flatMap((k) => { const [x, y] = k.split(',').map(Number); return [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].map((v) => v.join(',')); }))].filter((k) => !m.has(k));
/** 1か所だけ変える（入れかえ・変える・足す・外す） */
export function change(rows: string, rng: Rng): string {
  const m = at(rows), keys = [...m.keys()], way = rng.int(4), a = keys[rng.int(keys.length)];
  if (way === 0) { const b = keys[rng.int(keys.length)], t = m.get(a)!; m.set(a, m.get(b)!); m.set(b, t); }
  else if (way === 1) m.set(a, KINDS[rng.int(KINDS.length)]);
  else if (way === 2) { const s = spots(m); m.set(s[rng.int(s.length)], KINDS[rng.int(KINDS.length)]); }
  else m.delete(a);
  return text(m);
}
/** オオトラの細胞構成と輪郭を保ち、置き場所だけを左右対称に入れかえる */
function shuffle(rng: Rng): string {
  const g = TIGER.split('/').map((r) => [...r]), pairs = g.flatMap((r, y) => r.flatMap((c, x) => (c !== '.' && x < 2 ? [[y, x]] : []))), mid = g.flatMap((r, y) => (r[2] !== '.' ? [y] : [])), two = rng.shuffle(pairs.map(([y, x]) => g[y][x])), one = rng.shuffle(mid.map((y) => g[y][2]));
  pairs.forEach(([y, x], i) => { g[y][x] = g[y][4 - x] = two[i]; });
  mid.forEach((y, i) => { g[y][2] = one[i]; });
  return g.map((r) => r.join('')).join('/');
}
function random(n: number, rng: Rng): string {
  const even = rng.chance(0.5), m = new Map<string, string>([['0,0', KINDS[rng.int(KINDS.length)]]]);
  for (let i = 0; m.size < n && i < 200; i++) { const s = spots(m).sort(), k = s[rng.int(s.length)], c = KINDS[rng.int(KINDS.length)], [x, y] = k.split(',').map(Number); m.set(k, c); if (even && x) m.set(`${-x},${y}`, c); }
  return text(m);
}
/** 重なりを除いた一覧を、大きさごとに quota 個まで。左右を返した形と、置き場所だけが違う形は、同じ体とみなす */
export function pool(quota = 60): Shape[] {
  const out: Shape[] = [], seen = new Set<string>(), rng = new Rng(1_313_131), room = (b: string) => out.filter((s) => s.band === b).length < quota;
  const add = (rows: string, from: string, must = false) => { const r = tidy(rows), n = size(r); if (problem(r) || seen.has(r) || seen.has(mirror(r)) || (!must && !room(bandOf(n)))) return false; seen.add(r); out.push({ rows: r, from, band: bandOf(n), n }); return true; };
  for (const [from, list] of HAND) for (const r of list) if (!add(r, from, true)) console.error(`除外（${problem(tidy(r)) || '重なり'}）：${r}`);
  for (const [base, name] of [[FOX, 'カケギツネの1か所違い'], [TIGER, 'オオトラの1か所違い']]) for (let i = 0, k = 0; k < 12 && i < 500; i++) if (add(change(base, rng), name)) k++;
  for (let i = 0, k = 0; k < 10 && i < 2000; i++) if (add(shuffle(rng), 'オオトラと同じ細胞で位置だけ')) k++;
  for (const [band, lo, hi] of [['小', 3, 6], ['中', 7, 12], ['大', 13, 20]] as const) for (let i = 0; room(band) && i < 20000; i++) { const r = random(lo + rng.int(hi - lo + 1), rng); if (bandOf(size(r)) === band) add(r, '自動生成'); }
  return out;
}
/** 途中の上位の、1か所違いを足す */
export function neighbours(top: string[], known: string[], each: number): Shape[] {
  const rng = new Rng(7_070_707), seen = new Set([...known, ...known.map(mirror)]), out: Shape[] = [];
  for (const t of top) for (let k = 0, i = 0; k < each && i < 3000; i++) { const r = tidy(change(t, rng)); if (bandOf(size(r)) !== bandOf(size(t)) || seen.has(r) || seen.has(mirror(r)) || problem(r)) continue; seen.add(r); out.push({ rows: r, from: `${t} の1か所違い`, band: bandOf(size(r)), n: size(r) }); k++; }
  return out;
}
