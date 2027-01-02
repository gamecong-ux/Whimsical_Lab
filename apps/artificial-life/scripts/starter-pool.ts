/** 第14回の候補。ヨロイガメは、殻3個以上・左右対称・前に口と目、という見た目の条件を守った形を作る */
import { Rng } from '../src/sim/rng.ts';
import { compile, eyesOf, traitsOf } from '../src/life/dna.ts';
import { LIFE_DEFAULTS } from '../src/life/params.ts';
import { draw } from '../src/life/samples.ts';

const good = (rows: string) => { const c = draw(...rows.split('/')), b = compile(c), t = traitsOf(c, LIFE_DEFAULTS); return !t.errors.length && !t.warnings.length && eyesOf(b).length > 0 && b.vents > 0; };
/** 左右対称の形を、列の半分から作る */
export function tortoises(count: number, seed = 14): string[] {
  const rng = new Rng(seed), out = new Set<string>(), pick = (s: string) => s[rng.int(s.length)];
  for (let t = 0; out.size < count && t < 400000; t++) {
    const wide = rng.chance(0.6) ? 5 : 3, rows: string[] = [], tall = wide === 3 ? 3 + rng.int(2) : 2 + rng.int(3);
    for (let y = 0; y < tall; y++) {
      const mid = y === 0 ? pick('gsgs') : y === tall - 1 ? pick('oo^b.') : pick('gb^hso'), a = y === 0 ? pick('ggsh') : pick('hg^bo'), z = pick(y === 0 ? 'hhg.' : 'hhh^g.b');
      rows.push(wide === 5 ? z + a + mid + a + z : a + mid + a);
    }
    const text = rows.join('/'), n = (c: string) => text.split(c).length - 1, size = text.replace(/[./]/g, '').length;
    if (size < 8 || size > 17 || n('h') < 3 || n('h') > 6 || n('g') < 2 || n('g') > 5 || n('^') < 2 || n('^') > 6 || n('o') < 1 || n('o') > 2 || n('s') < 1 || n('s') > 2 || n('b') > 3) continue;
    if (rows.some((r) => /^\.+$/.test(r)) || !good(text)) continue;
    const b = compile(draw(...rows)); // 子が小さすぎると第13回で不利だった。半分以上で生まれる形に絞る
    if (b.seed < b.n * 0.5 || LIFE_DEFAULTS.thrust * n('^') / b.n < 0.2) continue;
    out.add(text);
  }
  return [...out];
}
/** 小回りの利く肉食。前の列に口を置く。片方は左右対称、もう片方は1か所だけ崩れた形も許す */
export function foxes(count: number, seed = 15): string[] {
  const rng = new Rng(seed), out = new Set<string>(), pick = (s: string) => s[rng.int(s.length)];
  for (let t = 0; out.size < count && t < 400000; t++) {
    const tall = 2 + rng.int(3), rows: string[] = [];
    for (let y = 0; y < tall; y++) { const a = y ? pick('^^^f.bsho') : pick('ffs.'), mid = y ? pick('^^^bof') : pick('fss.'); rows.push(a + mid + (rng.chance(0.75) ? a : y ? pick('^^.bhs') : pick('fs.b'))); }
    const text = rows.join('/'), n = (c: string) => text.split(c).length - 1, size = text.replace(/[./]/g, '').length;
    if (size < 5 || size > 11 || n('f') < 2 || n('f') > 4 || n('s') < 1 || n('s') > 2 || n('^') < 2 || n('^') > 5 || n('o') < 1 || n('o') > 2 || n('b') > 3 || n('h') > 1) continue;
    if (!/f/.test(rows[0]) || rows.some((r) => /^\.+$/.test(r)) || rows.every((r) => r[0] === '.') || rows.every((r) => r[2] === '.') || !good(text)) continue;
    const b = compile(draw(...rows));
    if (b.seed < b.n * 0.7 || LIFE_DEFAULTS.thrust * n('^') / b.n < 0.27) continue;
    out.add(text);
  }
  return [...out];
}
/** ザッショク。採餌・捕食・分解の3つの口をすべて残した形 */
export function bears(count: number, seed = 16): string[] {
  const rng = new Rng(seed), out = new Set<string>(), pick = (s: string) => s[rng.int(s.length)];
  for (let t = 0; out.size < count && t < 400000; t++) {
    const tall = 3 + rng.int(2), rows: string[] = [];
    for (let y = 0; y < tall; y++) rows.push(y ? pick('^^hrgfbo.') + pick('b^ho') + pick('^^hrgfb.') : pick('gfrh') + pick('sgf') + pick('gfrh'));
    const text = rows.join('/'), n = (c: string) => text.split(c).length - 1, size = text.replace(/[./]/g, '').length;
    if (size < 8 || size > 12 || n('g') < 1 || n('g') > 2 || n('f') < 1 || n('f') > 2 || n('r') < 1 || n('r') > 2 || n('s') !== 1 || n('^') < 2 || n('^') > 4 || n('o') !== 1 || n('b') > 2 || n('h') > 3 || !good(text)) continue;
    const b = compile(draw(...rows));
    if (b.seed < b.n * 0.6 || LIFE_DEFAULTS.thrust * n('^') / b.n < 0.2) continue;
    out.add(text);
  }
  return [...out];
}
if (process.argv[1]?.endsWith('starter-pool.ts')) for (const r of tortoises(Number(process.argv[2] ?? 100))) { const b = compile(draw(...r.split('/'))); console.log(r.padEnd(26), b.n, b.seed); }
